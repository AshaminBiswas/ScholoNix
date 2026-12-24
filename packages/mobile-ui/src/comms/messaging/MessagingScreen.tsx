import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { io } from "socket.io-client";
import {
  Archive,
  Bell,
  BellOff,
  ChevronRight,
  MailOpen,
  Mic,
  MicOff,
  Palette,
  Phone,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  Reply,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react-native";
import {
  createCommsWsClient,
  isCloudflareWsHint,
  type ChatKeyboardLangCode,
  type CommsCallIncomingPayload,
  type CommsConversationDTO,
  type CommsMessageDTO,
  type CommsRealtimeClient,
  type CommsRealtimeTransport,
  type TenantCommsSettingsDTO,
} from "@scholonix/comms-contracts";
import { useHardwareBack } from "../../use-hardware-back";
import {
  pickAndUploadCommsMedia,
  resolveCommsAssetUrl,
  uploadCommsAudioNote,
  type CommsMediaPickKind,
} from "../media-picker";
import {
  playMessageChime,
  showSystemMessageNotification,
  startIncomingRingtone,
  startOutgoingCallertune,
} from "../call-ringtone";
import {
  boostRemoteAudioTracks,
  resetCallAudioMode,
  setCallSpeakerMode,
  startNativeCallAudioSession,
} from "../call-audio";
import {
  resolveMobileRtcAdapter,
  type RtcIceServer,
  type RtcMediaStreamLike,
  type RtcPeerConnectionLike,
} from "../rtc-adapter";
import {
  checkCallMediaPermissions,
  requestCallMediaPermissions,
} from "../media-permissions";
import { setMessagingScreenMounted } from "./active-mount";
import { CallConsentModal } from "./CallConsentModal";
import {
  CHAT_CACHE_WINDOW_MS,
  deleteCachedRoom,
  getCachedInbox,
  getCachedRoom,
  getSavedChatLanguage,
  setCachedInbox,
  setCachedRoom,
  setSavedChatLanguage,
} from "./cache";
import { ChatScreen } from "./ChatScreen";
import { ChatThemeSelector } from "./ChatThemeSelector";
import { ContactSelectionScreen } from "./ContactSelectionScreen";
import { ConversationList } from "./ConversationList";
import { ConversationSearch } from "./ConversationSearch";
import {
  MessageNotificationBanner,
  type IncomingMessagePopup,
} from "./MessageNotificationBanner";
import { MessagingHeader } from "./MessagingHeader";
import { useChatTheme } from "./hooks/useChatTheme";
import { getMessagingPalette } from "./theme";
import {
  getConversationDisplayName,
  getInitials,
  type ActiveCallState,
  type CommsContactItem,
  type MessagingScreenProps,
  type PendingAttachment,
  type UiMessage,
} from "./types";

const QUICK_REACTIONS = ["❤️", "👍", "😂", "🙏", "✅"];

interface NativeAudioRecorderLike {
  prepareToRecordAsync: () => Promise<void>;
  record: () => void;
  stop: () => Promise<void>;
  uri: string | null;
}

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

function mergeMessages(existing: UiMessage[], incoming: UiMessage[]): UiMessage[] {
  const byId = new Map<string, UiMessage>();
  const byTemp = new Map<string, string>();
  for (const m of existing) {
    byId.set(m.id, m);
    if (m.clientTempId) byTemp.set(m.clientTempId, m.id);
  }
  for (const m of incoming) {
    if (m.clientTempId && byTemp.has(m.clientTempId)) {
      const oldId = byTemp.get(m.clientTempId)!;
      if (oldId !== m.id) byId.delete(oldId);
    }
    byId.set(m.id, { ...m, _localState: undefined });
  }
  return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function formatCallDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function WebStreamVideo({
  stream,
  muted,
}: {
  stream: RtcMediaStreamLike | null;
  muted?: boolean;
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
    style: { width: "100%", height: "100%", objectFit: "cover" },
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
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !stream) return;
    for (const t of stream.getAudioTracks()) {
      t.enabled = true;
    }
    if (el.srcObject !== (stream as unknown as MediaStream)) {
      el.srcObject = stream as unknown as MediaStream;
    }
    el.volume = 0.9;
    el.muted = Boolean(muted);
    const tryPlay = () => {
      void el
        .play()
        .then(() => setBlocked(false))
        .catch((err: unknown) => {
          const name = err instanceof Error ? err.name : "";
          if (name !== "AbortError" && !muted) setBlocked(true);
        });
    };
    tryPlay();
    el.oncanplay = tryPlay;
    return () => {
      el.oncanplay = null;
    };
  }, [stream, muted]);
  if (Platform.OS !== "web" || !stream) return null;
  return React.createElement(
    React.Fragment,
    null,
    React.createElement("audio", {
      ref,
      autoPlay: true,
      playsInline: true,
      muted: Boolean(muted),
      style: {
        position: "absolute",
        width: 1,
        height: 1,
        opacity: 0,
        pointerEvents: "none",
      },
    }),
    blocked
      ? React.createElement(
          "button",
          {
            type: "button",
            onClick: () => {
              const el = ref.current;
              if (el) {
                el.muted = false;
                el.volume = 0.9;
                void el
                  .play()
                  .then(() => setBlocked(false))
                  .catch(() => {});
              }
            },
            style: {
              position: "absolute",
              top: 16,
              zIndex: 30,
              backgroundColor: "#FBBF24",
              color: "#0F172A",
              border: "none",
              borderRadius: 999,
              padding: "8px 16px",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            },
          },
          "Tap to enable call audio",
        )
      : null,
  );
}

/**
 * Unified, production-ready Instagram Direct / Messenger-style full-screen Messaging module.
 * Shared verbatim by the ScholoNix Teacher App (`apps/driver`) and Student App (`apps/campus`).
 */
export function MessagingScreen({
  mode,
  baseUrl,
  authToken,
  currentUserId,
  currentUserName = "You",
  currentUserRole,
  activeTripId,
  initialRoomId,
  onExit,
  isFocused = true,
}: MessagingScreenProps) {
  const insets = useSafeAreaInsets();
  const palette = useMemo(() => getMessagingPalette(mode), [mode]);
  const rtcAdapter = useMemo(() => resolveMobileRtcAdapter(), []);
  const cleanBaseUrl = useMemo(() => baseUrl.replace(/\/+$/, ""), [baseUrl]);
  const cacheKey = `${cleanBaseUrl}:${currentUserId}`;

  const isDriver = currentUserRole === "DRIVER";

  const [view, setView] = useState<"inbox" | "chat" | "new">("inbox");
  const [conversations, setConversations] = useState<CommsConversationDTO[]>(
    () => getCachedInbox(cacheKey),
  );
  const [settings, setSettings] = useState<TenantCommsSettingsDTO | null>(null);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxRefreshing, setInboxRefreshing] = useState(false);
  const [search, setSearch] = useState("");

  const [contacts, setContacts] = useState<CommsContactItem[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [creatingContactId, setCreatingContactId] = useState<string | null>(null);

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
  const [themeSheetOpen, setThemeSheetOpen] = useState(false);
  const [firstUnreadMessageId, setFirstUnreadMessageId] = useState<string | null>(null);
  const {
    themeId: roomThemeId,
    theme: activeChatTheme,
    palette: chatPalette,
    applyTheme: applyRoomTheme,
  } = useChatTheme(cacheKey, selectedRoomId);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<UiMessage | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [recording, setRecording] = useState(false);
  const [typingName, setTypingName] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [msgPopup, setMsgPopup] = useState<IncomingMessagePopup | null>(null);

  const [convMenuTarget, setConvMenuTarget] = useState<CommsConversationDTO | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<CommsConversationDTO | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [msgMenuTarget, setMsgMenuTarget] = useState<UiMessage | null>(null);
  const [keyboardLang, setKeyboardLang] = useState<ChatKeyboardLangCode>(() =>
    getSavedChatLanguage(cacheKey),
  );

  const [incomingCall, setIncomingCall] = useState<CommsCallIncomingPayload | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [consentPrompt, setConsentPrompt] = useState<{
    callType: "AUDIO" | "VIDEO";
    blocked: boolean;
    busy: boolean;
    pending:
      | { kind: "OUTGOING"; callType: "AUDIO" | "VIDEO" }
      | { kind: "INCOMING"; payload: CommsCallIncomingPayload };
  } | null>(null);
  const [localStream, setLocalStream] = useState<RtcMediaStreamLike | null>(null);
  const [remoteStream, setRemoteStream] = useState<RtcMediaStreamLike | null>(null);
  const [callElapsedSec, setCallElapsedSec] = useState(0);

  const socketRef = useRef<CommsRealtimeClient | null>(null);
  const selectedRoomIdRef = useRef<string | null>(null);
  selectedRoomIdRef.current = selectedRoomId;
  const activeCallRef = useRef<ActiveCallState | null>(null);
  activeCallRef.current = activeCall;
  const incomingCallRef = useRef<CommsCallIncomingPayload | null>(null);
  incomingCallRef.current = incomingCall;
  const pcRef = useRef<RtcPeerConnectionLike | null>(null);
  const localStreamRef = useRef<RtcMediaStreamLike | null>(null);
  const pendingIceRef = useRef<Record<string, unknown>[]>([]);
  const hasRemoteDescRef = useRef(false);
  const pendingOfferRef = useRef<{
    callId: string;
    roomId: string;
    fromUserId: string;
    sdp: { type: "offer" | "answer" | "pranswer" | "rollback"; sdp?: string };
  } | null>(null);
  const pendingAcceptPeerRef = useRef<{ callId: string; roomId: string; peerUserId: string } | null>(null);
  const applyRemoteOfferRef = useRef<
    | ((offer: {
        callId: string;
        roomId: string;
        fromUserId: string;
        sdp: { type: "offer" | "answer" | "pranswer" | "rollback"; sdp?: string };
      }) => Promise<void>)
    | null
  >(null);
  const lastConnectErrorRef = useRef<string | null>(null);
  const presenceMapRef = useRef<Map<string, { status: "online" | "away" | "offline"; lastSeenAt: string }>>(new Map());
  const typingExpireTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef(0);
  const webRecorderRef = useRef<MediaRecorder | null>(null);
  const nativeRecorderRef = useRef<NativeAudioRecorderLike | null>(null);
  const activeFetchAbortRef = useRef<AbortController | null>(null);
  const prefetchedRoomsRef = useRef<Set<string>>(new Set());
  const ensureSocketConnectedRef = useRef<
    ((timeoutMs?: number) => Promise<CommsRealtimeClient | null>) | null
  >(null);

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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const cleanupCall = useCallback(() => {
    try {
      pcRef.current?.close();
    } catch {
      // Ignore close error
    }
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // Ignore stop error
      }
    });
    localStreamRef.current = null;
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
    setMessagingScreenMounted(true);
    return () => {
      setMessagingScreenMounted(false);
      cleanupCall();
    };
  }, [cleanupCall]);

  // Play energetic incoming call ringtone until answered/declined/missed
  useEffect(() => {
    if (!incomingCall || activeCall) return;
    const stopRingtone = startIncomingRingtone();
    return () => {
      stopRingtone();
    };
  }, [incomingCall, activeCall]);

  // Play ringing callertune (ringback) for the caller while waiting for an answer
  useEffect(() => {
    if (!activeCall || activeCall.phase !== "RINGING") return;
    const stopCallertune = startOutgoingCallertune();
    return () => {
      stopCallertune();
    };
  }, [activeCall]);

  // Android hardware back button handling
  useHardwareBack(() => {
    if (themeSheetOpen) {
      setThemeSheetOpen(false);
      return true;
    }
    if (chatSettingsOpen) {
      setChatSettingsOpen(false);
      return true;
    }
    if (deleteConfirmTarget) {
      setDeleteConfirmTarget(null);
      return true;
    }
    if (convMenuTarget) {
      setConvMenuTarget(null);
      return true;
    }
    if (msgMenuTarget) {
      setMsgMenuTarget(null);
      return true;
    }
    if (activeCall) {
      socketRef.current?.emit("call:end", {
        callId: activeCall.callId,
        roomId: activeCall.roomId,
      });
      cleanupCall();
      return true;
    }
    if (incomingCall) {
      socketRef.current?.emit("call:decline", {
        callId: incomingCall.callId,
        roomId: incomingCall.roomId,
      });
      setIncomingCall(null);
      return true;
    }
    if (view === "new") {
      setView("inbox");
      return true;
    }
    if (view === "chat") {
      setSelectedRoomId(null);
      setView("inbox");
      return true;
    }
    onExit();
    return true;
  }, isFocused);

  const bumpConversation = useCallback(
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
        setCachedInbox(cacheKey, next);
        return next;
      });
    },
    [cacheKey],
  );

  const prefetchRecentRooms = useCallback(
    (list: CommsConversationDTO[]) => {
      const cutoff = Date.now() - CHAT_CACHE_WINDOW_MS;
      const targets = list
        .filter((c) => {
          if (prefetchedRoomsRef.current.has(`${cacheKey}:${c.id}`)) return false;
          if (getCachedRoom(cacheKey, c.id)?.messages.length) return false;
          const ts = c.lastMessageAt ? Date.parse(c.lastMessageAt) : 0;
          return ts >= cutoff;
        })
        .slice(0, 6);
      if (targets.length === 0) return;

      void (async () => {
        for (let i = 0; i < targets.length; i += 2) {
          const chunk = targets.slice(i, i + 2);
          await Promise.all(
            chunk.map(async (conv) => {
              const markKey = `${cacheKey}:${conv.id}`;
              prefetchedRoomsRef.current.add(markKey);
              try {
                const res = await fetch(
                  `${cleanBaseUrl}/api/school/comms/conversations/${conv.id}/messages?limit=60`,
                  { headers },
                );
                if (!res.ok) return;
                const data = (await res.json()) as {
                  messages?: CommsMessageDTO[];
                  nextCursor?: string | null;
                };
                const merged = mergeMessages([], data.messages ?? []);
                setCachedRoom(cacheKey, conv.id, merged, {
                  hasMoreOlder: Boolean(data.nextCursor),
                  oldestCursor: data.nextCursor ?? merged[0]?.createdAt ?? null,
                });
              } catch {
                // Silent best-effort prefetch
              }
            }),
          );
        }
      })();
    },
    [cacheKey, cleanBaseUrl, headers],
  );

  const openRoomInstant = useCallback(
    (roomId: string) => {
      activeFetchAbortRef.current?.abort();
      const cached = getCachedRoom(cacheKey, roomId);
      setChatSettingsOpen(false);
      setThemeSheetOpen(false);
      setFirstUnreadMessageId(null);
      setPendingAttachments([]);
      setReplyTo(null);
      setDraft("");
      if (cached && cached.messages.length > 0) {
        setMessages(cached.messages);
        setMessagesLoading(false);
        setHasMoreOlder(cached.hasMoreOlder ?? true);
      } else {
        setMessages([]);
        setMessagesLoading(true);
        setHasMoreOlder(false);
      }
      setSelectedRoomId(roomId);
      setView("chat");
    },
    [cacheKey],
  );

  const loadConversations = useCallback(
    async (isRefresh = false) => {
      if (!authToken || !cleanBaseUrl) return;
      if (isRefresh) setInboxRefreshing(true);
      else if (conversations.length === 0) setInboxLoading(true);
      try {
        const res = await fetch(`${cleanBaseUrl}/api/school/comms/conversations?filter=all`, {
          headers,
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          conversations?: CommsConversationDTO[];
          settings?: TenantCommsSettingsDTO;
        };
        const list = (data.conversations ?? [])
          .map((c) => {
            const peerId = c.otherParticipant?.userId;
            const live = peerId ? presenceMapRef.current.get(peerId) : undefined;
            if (!live || !c.otherParticipant) return c;
            return {
              ...c,
              otherParticipant: {
                ...c.otherParticipant,
                presence: live.status,
                lastSeenAt: live.lastSeenAt,
              },
            };
          })
          .sort((a, b) =>
            (b.lastMessageAt || b.updatedAt).localeCompare(a.lastMessageAt || a.updatedAt),
          );
        setConversations(list);
        setCachedInbox(cacheKey, list);
        if (data.settings) setSettings(data.settings);
        prefetchRecentRooms(list);
      } catch {
        if (getCachedInbox(cacheKey).length === 0) {
          showToast("Unable to connect. Check your network.");
        }
      } finally {
        setInboxLoading(false);
        setInboxRefreshing(false);
      }
    },
    [authToken, cacheKey, cleanBaseUrl, conversations.length, headers, prefetchRecentRooms, showToast],
  );

  const loadContacts = useCallback(
    async (queryText = "") => {
      if (!authToken || !cleanBaseUrl) return;
      setContactsLoading(true);
      try {
        const qs = queryText.trim() ? `?search=${encodeURIComponent(queryText.trim())}` : "";
        const res = await fetch(`${cleanBaseUrl}/api/school/comms/contacts${qs}`, { headers });
        if (!res.ok) return;
        const data = (await res.json()) as { contacts?: CommsContactItem[] };
        setContacts(data.contacts ?? []);
      } catch {
        showToast("Could not load contacts.");
      } finally {
        setContactsLoading(false);
      }
    },
    [authToken, cleanBaseUrl, headers, showToast],
  );

  const syncRoomMessages = useCallback(
    async (roomId: string) => {
      activeFetchAbortRef.current?.abort();
      const controller = new AbortController();
      activeFetchAbortRef.current = controller;

      const cached = getCachedRoom(cacheKey, roomId);
      const cachedMsgs = cached?.messages ?? [];
      if (cachedMsgs.length > 0 && selectedRoomIdRef.current === roomId) {
        setMessages(cachedMsgs);
        setMessagesLoading(false);
        setHasMoreOlder(cached?.hasMoreOlder ?? true);
      } else if (selectedRoomIdRef.current === roomId) {
        setMessages([]);
        setMessagesLoading(true);
      }

      const lastConfirmed = [...cachedMsgs].reverse().find((m) => !m._localState);
      const qs = lastConfirmed
        ? `limit=100&after=${encodeURIComponent(lastConfirmed.createdAt)}`
        : "limit=60";

      try {
        const res = await fetch(
          `${cleanBaseUrl}/api/school/comms/conversations/${roomId}/messages?${qs}`,
          { headers, signal: controller.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          messages?: CommsMessageDTO[];
          nextCursor?: string | null;
        };
        const incoming = data.messages ?? [];
        const latestCached = getCachedRoom(cacheKey, roomId)?.messages ?? [];
        const merged = lastConfirmed
          ? mergeMessages(latestCached, incoming)
          : mergeMessages([], incoming);

        const nextHasMoreOlder = lastConfirmed
          ? Boolean(cached?.hasMoreOlder ?? true)
          : Boolean(data.nextCursor);

        setCachedRoom(cacheKey, roomId, merged, {
          hasMoreOlder: nextHasMoreOlder,
          oldestCursor: merged[0]?.createdAt ?? data.nextCursor ?? null,
        });

        if (selectedRoomIdRef.current === roomId) {
          setMessages((prev) => {
            // Preserve any older history already loaded above the 48h cache window
            if (prev.length > merged.length && prev[0] && merged[0] && prev[0].createdAt < merged[0].createdAt) {
              return mergeMessages(prev, incoming);
            }
            return merged;
          });
          if (!lastConfirmed) {
            setHasMoreOlder(Boolean(data.nextCursor));
          }
          const unreadIncoming = merged.filter(
            (m) => m.senderId !== currentUserId && m.receiptStatus !== "READ",
          );
          if (unreadIncoming.length > 0) {
            setFirstUnreadMessageId((prev) => prev ?? unreadIncoming[0]!.id);
            const ids = unreadIncoming.map((m) => m.id);
            if (socketRef.current?.connected) {
              socketRef.current.emit("receipt:read", { roomId, messageIds: ids });
            } else {
              void fetch(`${cleanBaseUrl}/api/school/comms/conversations/${roomId}/receipts`, {
                method: "POST",
                headers,
                body: JSON.stringify({ status: "READ", messageIds: ids }),
              }).catch(() => {});
            }
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        // Keep cached 48h messages visible offline
      } finally {
        if (selectedRoomIdRef.current === roomId && activeFetchAbortRef.current === controller) {
          setMessagesLoading(false);
        }
      }
    },
    [cacheKey, cleanBaseUrl, currentUserId, headers],
  );

  const handleLoadOlderMessages = useCallback(async () => {
    const roomId = selectedRoomIdRef.current;
    if (!roomId || loadingOlder) return;
    const oldest = messages.find((m) => !m._localState)?.createdAt;
    if (!oldest) {
      setHasMoreOlder(false);
      return;
    }
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `${cleanBaseUrl}/api/school/comms/conversations/${roomId}/messages?limit=40&before=${encodeURIComponent(oldest)}`,
        { headers },
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        messages?: CommsMessageDTO[];
        nextCursor?: string | null;
      };
      const older = data.messages ?? [];
      if (selectedRoomIdRef.current !== roomId) return;
      if (older.length === 0) {
        setHasMoreOlder(false);
        return;
      }
      setMessages((prev) => mergeMessages(older, prev));
      setHasMoreOlder(Boolean(data.nextCursor));
    } catch {
      showToast("Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  }, [cleanBaseUrl, headers, loadingOlder, messages, showToast]);

  useEffect(() => {
    void loadConversations();
    void loadContacts("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, cleanBaseUrl]);

  useEffect(() => {
    if (view === "new") {
      void loadContacts(contactSearch);
    }
  }, [view, contactSearch, loadContacts]);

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
      // Wait briefly for Android AudioManager.MODE_IN_COMMUNICATION to settle BEFORE AudioRecord opens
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
                // Universal native Android WebRTC DSP keys (WebRTCModule.constraintsForOptions -> JavaAudioDeviceModule)
                googEchoCancellation: true,
                googNoiseSuppression: true,
                googAutoGainControl: true,
                googHighpassFilter: true,
              },
        video:
          callType === "VIDEO"
            ? {
                facingMode: "user",
                width: { ideal: 640 },
                height: { ideal: 480 },
                frameRate: { ideal: 24, max: 30 },
              }
            : false,
      });
      for (const audioTrack of stream.getAudioTracks()) {
        audioTrack.enabled = true;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = rtcAdapter.createPeerConnection(iceServers);
      if (!pc) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error("WebRTC unavailable.");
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
              t.enabled = true;
              collectedWebTracks.set(t.id, t);
            }
          }
          const directTrack = (ev as unknown as { track?: MediaStreamTrack }).track;
          if (directTrack) {
            directTrack.enabled = true;
            collectedWebTracks.set(directTrack.id, directTrack);
          }
          // Always emit a fresh MediaStream so React re-renders & calls audio.play()
          setRemoteStream(
            new MediaStream(Array.from(collectedWebTracks.values())) as unknown as RtcMediaStreamLike,
          );
          return;
        }
        const incoming = ev.streams?.[0];
        if (incoming) {
          // 0.95 unity margin prevents DAC clipping distortion on mobile speakers
          boostRemoteAudioTracks(incoming, 0.95);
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
        // Do NOT re-toggle speaker route here; changing communication device mid-call tears AudioTrack & causes crackling
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, phase: "CONNECTED" } : prev,
        );
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          markConnected();
        } else if (pc.connectionState === "failed") {
          showToast("Call connection lost. Check network and retry.");
          socketRef.current?.emit("call:end", { callId, roomId, reason: "ICE_FAILED" });
          cleanupCall();
        }
      };

      // Android react-native-webrtc reliably fires oniceconnectionstatechange across Wi-Fi & 4G/5G CGNAT
      pc.oniceconnectionstatechange = () => {
        const iceState = pc.iceConnectionState;
        if (iceState === "connected" || iceState === "completed") {
          markConnected();
        } else if (iceState === "failed") {
          showToast("Call connection failed. Check mobile data/Wi-Fi and retry.");
          socketRef.current?.emit("call:end", { callId, roomId, reason: "ICE_FAILED" });
          cleanupCall();
        }
      };

      if (pendingAcceptPeerRef.current?.callId === callId) {
        const p = pendingAcceptPeerRef.current;
        pendingAcceptPeerRef.current = null;
        await sendOfferToPeer(p.callId, p.roomId, p.peerUserId);
      }
      if (pendingOfferRef.current?.callId === callId && applyRemoteOfferRef.current) {
        const queued = pendingOfferRef.current;
        pendingOfferRef.current = null;
        await applyRemoteOfferRef.current(queued);
      }
      return pc;
    },
    [cleanupCall, rtcAdapter, sendOfferToPeer, showToast],
  );

  // Persistent dual-transport real-time connection with fresh ticket refresh & foreground wake
  useEffect(() => {
    if (!authToken || !cleanBaseUrl) return;
    let active = true;
    let sock: CommsRealtimeClient | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;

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
        if (!res.ok) {
          lastConnectErrorRef.current = `Auth/ticket error (HTTP ${res.status})`;
          return null;
        }
        const json = (await res.json()) as {
          ticket?: string;
          realtimeUrl?: string;
          transport?: CommsRealtimeTransport;
        };
        if (!json.ticket || !json.realtimeUrl) {
          lastConnectErrorRef.current = "Realtime URL not configured";
          return null;
        }
        return {
          ticket: json.ticket,
          realtimeUrl: resolveRealtimeUrlForDevice(json.realtimeUrl, cleanBaseUrl),
          transport: json.transport,
        };
      } catch {
        lastConnectErrorRef.current = "Network error reaching server";
        return null;
      }
    };

    const scheduleInitialRetry = () => {
      if (!active || retryTimer) return;
      const delay = Math.min(10_000, 1500 * Math.pow(2, retryAttempt));
      retryAttempt += 1;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (active && !sock) void connect();
      }, delay);
    };

    const connect = async () => {
      if (!active || sock) return;
      try {
        const json = await fetchFreshTicket();
        if (!active) return;
        if (!json) {
          scheduleInitialRetry();
          return;
        }
        retryAttempt = 0;

        const targetUrl = json.realtimeUrl;
        sock = isCloudflareWsHint(targetUrl, json.transport)
          ? createCommsWsClient(targetUrl, json.ticket, {
              refreshTicket: async () => {
                const next = await fetchFreshTicket();
                return next ? { ticket: next.ticket, realtimeUrl: next.realtimeUrl } : null;
              },
            })
          : (io(targetUrl, {
              auth: (cb) => {
                void fetchFreshTicket().then((next) =>
                  cb({ token: next?.ticket ?? json.ticket }),
                );
              },
              transports: ["websocket"],
              reconnection: true,
              reconnectionDelay: 500,
              reconnectionDelayMax: 5000,
            }) as unknown as CommsRealtimeClient);
        socketRef.current = sock;

        sock.on("connect", () => {
          if (!active) return;
          lastConnectErrorRef.current = null;
          if (selectedRoomIdRef.current) {
            sock?.emit("conversation:join", { roomId: selectedRoomIdRef.current });
            void syncRoomMessages(selectedRoomIdRef.current);
          }
        });

        sock.on("connect_error", (err) => {
          lastConnectErrorRef.current = err?.message || "WebSocket rejected";
        });

        sock.on("message:new", ({ roomId, message }) => {
          const existing = getCachedRoom(cacheKey, roomId)?.messages ?? [];
          const merged = mergeMessages(existing, [message]);
          setCachedRoom(cacheKey, roomId, merged);
          const viewing = roomId === selectedRoomIdRef.current;
          const previewText =
            message.messageType === "AUDIO"
              ? "Voice message"
              : message.messageType === "IMAGE"
                ? "Photo"
                : message.messageType === "PDF"
                  ? "PDF document"
                  : message.body.slice(0, 120);
          if (viewing) {
            setMessages((prev) => mergeMessages(prev, [message]));
            if (message.senderId !== currentUserId) {
              setTypingName(null);
              if (typingExpireTimerRef.current) {
                clearTimeout(typingExpireTimerRef.current);
                typingExpireTimerRef.current = null;
              }
              sock?.emit("receipt:read", { roomId, messageIds: [message.id] });
            }
          } else if (message.senderId !== currentUserId && message.messageType !== "CALL_EVENT") {
            // Confirm delivery immediately so sender's tick turns double (✓✓) while we are online
            sock?.emit("receipt:delivered", { roomId, messageIds: [message.id] });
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
          bumpConversation(
            roomId,
            previewText,
            message.createdAt,
            !viewing && message.senderId !== currentUserId,
          );
        });

        sock.on("message:updated", ({ roomId, message }) => {
          const prev = getCachedRoom(cacheKey, roomId)?.messages;
          if (prev) {
            const next = prev.map((m) =>
              m.id === message.id
                ? { ...m, body: message.body, editedAt: message.editedAt, updatedAt: message.updatedAt }
                : m,
            );
            setCachedRoom(cacheKey, roomId, next);
          }
          if (roomId === selectedRoomIdRef.current) {
            setMessages((cur) =>
              cur.map((m) =>
                m.id === message.id
                  ? { ...m, body: message.body, editedAt: message.editedAt, updatedAt: message.updatedAt }
                  : m,
              ),
            );
          }
        });

        sock.on("message:deleted", ({ roomId, messageId }) => {
          const prev = getCachedRoom(cacheKey, roomId)?.messages;
          if (prev) {
            const next = prev.map((m) =>
              m.id === messageId
                ? { ...m, body: "This message was deleted.", deletedAt: new Date().toISOString() }
                : m,
            );
            setCachedRoom(cacheKey, roomId, next);
          }
          if (roomId === selectedRoomIdRef.current) {
            setMessages((cur) =>
              cur.map((m) =>
                m.id === messageId
                  ? { ...m, body: "This message was deleted.", deletedAt: new Date().toISOString() }
                  : m,
              ),
            );
          }
        });

        sock.on("message:reaction", ({ roomId, messageId, userId, emoji, added }) => {
          const applyReaction = (listInput: UiMessage[]) =>
            listInput.map((m) => {
              if (m.id !== messageId) return m;
              const list = [...m.reactions];
              const idx = list.findIndex((r) => r.emoji === emoji);
              if (added) {
                if (idx >= 0) {
                  const cur = list[idx]!;
                  if (!cur.userIds.includes(userId)) {
                    list[idx] = {
                      ...cur,
                      count: cur.count + 1,
                      userIds: [...cur.userIds, userId],
                      reactedByMe: cur.reactedByMe || userId === currentUserId,
                    };
                  }
                } else {
                  list.push({
                    emoji,
                    count: 1,
                    userIds: [userId],
                    reactedByMe: userId === currentUserId,
                  });
                }
              } else if (idx >= 0) {
                const ids = list[idx]!.userIds.filter((id) => id !== userId);
                if (ids.length === 0) list.splice(idx, 1);
                else {
                  list[idx] = {
                    ...list[idx]!,
                    count: ids.length,
                    userIds: ids,
                    reactedByMe: ids.includes(currentUserId),
                  };
                }
              }
              return { ...m, reactions: list };
            });
          const prev = getCachedRoom(cacheKey, roomId)?.messages;
          if (prev) setCachedRoom(cacheKey, roomId, applyReaction(prev));
          if (roomId === selectedRoomIdRef.current) setMessages((cur) => applyReaction(cur));
        });

        sock.on("presence:update", ({ userId, status, lastSeenAt }) => {
          presenceMapRef.current.set(userId, { status, lastSeenAt });
          setConversations((prev) => {
            let changed = false;
            const next = prev.map((c) => {
              if (c.otherParticipant?.userId !== userId) return c;
              changed = true;
              return {
                ...c,
                otherParticipant: {
                  ...c.otherParticipant,
                  presence: status,
                  lastSeenAt,
                },
              };
            });
            return changed ? next : prev;
          });
        });

        sock.on("receipt:update", ({ roomId, userId, messageIds, status }) => {
          const rank = (s: string) => (s === "READ" ? 3 : s === "DELIVERED" ? 2 : 1);
          const upgrade = (cur: UiMessage["receiptStatus"]): UiMessage["receiptStatus"] =>
            rank(status) >= rank(cur) ? status : cur;
          if (status === "READ" && userId === currentUserId) {
            setConversations((prev) => {
              const next = prev.map((c) => (c.id === roomId ? { ...c, unreadCount: 0 } : c));
              setCachedInbox(cacheKey, next);
              return next;
            });
          }
          const prev = getCachedRoom(cacheKey, roomId)?.messages;
          if (prev) {
            const next = prev.map((m) =>
              messageIds.includes(m.id) ? { ...m, receiptStatus: upgrade(m.receiptStatus) } : m,
            );
            setCachedRoom(cacheKey, roomId, next);
          }
          if (roomId === selectedRoomIdRef.current) {
            setMessages((cur) =>
              cur.map((m) =>
                messageIds.includes(m.id) ? { ...m, receiptStatus: upgrade(m.receiptStatus) } : m,
              ),
            );
          }
        });

        sock.on("typing:update", ({ roomId, userId, userName, isTyping }) => {
          if (roomId !== selectedRoomIdRef.current || userId === currentUserId) return;
          if (typingExpireTimerRef.current) {
            clearTimeout(typingExpireTimerRef.current);
            typingExpireTimerRef.current = null;
          }
          if (isTyping) {
            setTypingName(userName);
            typingExpireTimerRef.current = setTimeout(() => {
              setTypingName(null);
              typingExpireTimerRef.current = null;
            }, 5000);
          } else {
            setTypingName(null);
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

        const applyRemoteOffer = async (offer: {
          callId: string;
          roomId: string;
          fromUserId: string;
          sdp: { type: "offer" | "answer" | "pranswer" | "rollback"; sdp?: string };
        }) => {
          if (activeCallRef.current && activeCallRef.current.callId !== offer.callId) return;
          const pc = pcRef.current;
          if (!pc) {
            pendingOfferRef.current = offer;
            return;
          }
          try {
            // Pass unmodified SDP to respect RFC 8829 JSEP across Web/Android/iOS
            await pc.setRemoteDescription(rtcAdapter.createSessionDescription(offer.sdp));
            hasRemoteDescRef.current = true;
            while (pendingIceRef.current.length > 0) {
              await pc
                .addIceCandidate(rtcAdapter.createIceCandidate(pendingIceRef.current.shift()!))
                .catch(() => {});
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sock?.emit("call:answer", {
              callId: offer.callId,
              roomId: offer.roomId,
              toUserId: offer.fromUserId,
              sdp: { type: answer.type, sdp: answer.sdp },
            });
            setActiveCall((prev) =>
              prev && prev.callId === offer.callId && prev.phase === "RINGING"
                ? { ...prev, phase: "CONNECTING" }
                : prev,
            );
          } catch {
            showToast("Could not connect call audio/video.");
            sock?.emit("call:end", { callId: offer.callId, roomId: offer.roomId, reason: "OFFER_FAILED" });
            cleanupCall();
          }
        };
        applyRemoteOfferRef.current = applyRemoteOffer;

        sock.on("call:offer", (offer) => {
          void applyRemoteOffer(offer);
        });

        sock.on("call:answer", async ({ callId, sdp }) => {
          if (activeCallRef.current?.callId !== callId) return;
          const pc = pcRef.current;
          if (!pc) return;
          try {
            await pc.setRemoteDescription(rtcAdapter.createSessionDescription(sdp));
            hasRemoteDescRef.current = true;
            while (pendingIceRef.current.length > 0) {
              await pc
                .addIceCandidate(rtcAdapter.createIceCandidate(pendingIceRef.current.shift()!))
                .catch(() => {});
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
            showToast("Call declined.");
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
          bumpConversation(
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
        scheduleInitialRetry();
      }
    };

    ensureSocketConnectedRef.current = async (timeoutMs = 3500) => {
      if (socketRef.current?.connected) return socketRef.current;
      if (socketRef.current) {
        socketRef.current.reconnect?.();
      } else {
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        await connect();
      }
      if (socketRef.current?.connected) return socketRef.current;
      const start = Date.now();
      while (active && Date.now() - start < timeoutMs) {
        if (socketRef.current?.connected) return socketRef.current;
        await new Promise((r) => setTimeout(r, 150));
      }
      return socketRef.current?.connected ? socketRef.current : null;
    };

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && active) {
        if (sock && !sock.connected) {
          sock.reconnect?.();
        } else if (!sock) {
          if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
          }
          retryAttempt = 0;
          void connect();
        }
        if (selectedRoomIdRef.current) {
          void syncRoomMessages(selectedRoomIdRef.current);
        }
      }
    });

    void connect();
    return () => {
      active = false;
      ensureSocketConnectedRef.current = null;
      applyRemoteOfferRef.current = null;
      appStateSub.remove();
      if (retryTimer) clearTimeout(retryTimer);
      activeFetchAbortRef.current?.abort();
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (typingExpireTimerRef.current) clearTimeout(typingExpireTimerRef.current);
      sock?.disconnect();
      socketRef.current = null;
    };
  }, [
    authToken,
    bumpConversation,
    cacheKey,
    cleanBaseUrl,
    cleanupCall,
    currentUserId,
    headers,
    rtcAdapter,
    sendOfferToPeer,
    showToast,
    syncRoomMessages,
  ]);

  useEffect(() => {
    if (!selectedRoomId) return;
    setChatSettingsOpen(false);
    setThemeSheetOpen(false);
    setFirstUnreadMessageId(null);
    setPendingAttachments([]);
    setReplyTo(null);
    setDraft("");
    socketRef.current?.emit("conversation:join", { roomId: selectedRoomId });
    const existingConv = conversations.find((c) => c.id === selectedRoomId);
    if (existingConv && existingConv.unreadCount > 0) {
      bumpConversation(
        selectedRoomId,
        existingConv.lastMessagePreview || "",
        existingConv.lastMessageAt || new Date().toISOString(),
        false,
      );
    }
    void syncRoomMessages(selectedRoomId);
    return () => {
      activeFetchAbortRef.current?.abort();
      socketRef.current?.emit("conversation:leave", { roomId: selectedRoomId });
      setTypingName(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRoomId]);

  useEffect(() => {
    if (!initialRoomId) return;
    openRoomInstant(initialRoomId);
  }, [initialRoomId, openRoomInstant]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const name = getConversationDisplayName(c).toLowerCase();
      return name.includes(q) || (c.lastMessagePreview || "").toLowerCase().includes(q);
    });
  }, [conversations, search]);

  const matchingContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const existingDmPeers = new Set(
      conversations
        .filter((c) => c.type === "DM" && c.otherParticipant)
        .map((c) => c.otherParticipant!.userId),
    );
    return contacts.filter(
      (c) =>
        !existingDmPeers.has(c.userId) &&
        (c.name.toLowerCase().includes(q) || c.role.toLowerCase().includes(q)),
    );
  }, [contacts, conversations, search]);

  const openOrCreateDm = async (contact: CommsContactItem) => {
    const existing = conversations.find(
      (c) => c.type === "DM" && c.otherParticipant?.userId === contact.userId,
    );
    if (existing) {
      openRoomInstant(existing.id);
      return;
    }

    setCreatingContactId(contact.userId);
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
        showToast(data.error?.message || "Unable to open conversation.");
        return;
      }
      await loadConversations();
      openRoomInstant(data.roomId);
    } catch {
      showToast("Network error. Could not open conversation.");
    } finally {
      setCreatingContactId(null);
    }
  };

  const dispatchSingleMessage = useCallback(
    async (opts: {
      body: string;
      messageType?: CommsMessageDTO["messageType"];
      attachmentId?: string | null;
      attachmentSummary?: CommsMessageDTO["attachment"];
      retryMsg?: UiMessage;
    }) => {
      const roomId = selectedRoomIdRef.current;
      if (!roomId) return;
      const body = opts.body.trim();
      const msgType = opts.retryMsg?.messageType ?? opts.messageType ?? "TEXT";
      const attId = opts.retryMsg?.attachmentId ?? opts.attachmentId ?? null;
      if (!body && !attId) return;

      const clientTempId =
        opts.retryMsg?.clientTempId ||
        `ig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();

      const optimistic: UiMessage = opts.retryMsg
        ? { ...opts.retryMsg, _localState: "SENDING" }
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
            replyToSnippet: replyTo?.body.slice(0, 120) ?? null,
            attachmentId: attId,
            attachment: opts.attachmentSummary ?? null,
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

      const cachedBase = getCachedRoom(cacheKey, roomId)?.messages ?? [];
      const nextCacheList = mergeMessages(cachedBase, [optimistic]).map((m) =>
        m.clientTempId === clientTempId ? { ...m, _localState: "SENDING" as const } : m,
      );
      setCachedRoom(cacheKey, roomId, nextCacheList);
      setMessages((prev) =>
        mergeMessages(prev, [optimistic]).map((m) =>
          m.clientTempId === clientTempId ? { ...m, _localState: "SENDING" as const } : m,
        ),
      );
      bumpConversation(
        roomId,
        msgType === "AUDIO"
          ? "Voice message"
          : msgType === "IMAGE"
            ? "Photo"
            : body.slice(0, 120),
        nowIso,
        false,
      );

      const confirm = (serverMsg: CommsMessageDTO) => {
        const merged = mergeMessages(getCachedRoom(cacheKey, roomId)?.messages ?? [], [serverMsg]);
        setCachedRoom(cacheKey, roomId, merged);
        if (selectedRoomIdRef.current === roomId) {
          setMessages((prev) => mergeMessages(prev, [serverMsg]));
        }
      };
      const fail = () => {
        const failed = (getCachedRoom(cacheKey, roomId)?.messages ?? []).map((m) =>
          m.clientTempId === clientTempId ? { ...m, _localState: "FAILED" as const } : m,
        );
        setCachedRoom(cacheKey, roomId, failed);
        if (selectedRoomIdRef.current === roomId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.clientTempId === clientTempId ? { ...m, _localState: "FAILED" as const } : m,
            ),
          );
        }
      };

      const sendViaRest = async () => {
        try {
          const res = await fetch(
            `${cleanBaseUrl}/api/school/comms/conversations/${roomId}/messages`,
            {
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
            },
          );
          if (res.ok) {
            const data = (await res.json()) as { message: CommsMessageDTO };
            confirm(data.message);
          } else {
            fail();
          }
        } catch {
          fail();
        }
      };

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
              confirm(res.data.message);
            } else if (res?.code === "DISCONNECTED" || res?.code === "TIMEOUT") {
              // Seamless REST fallback with identical clientTempId so messages never stall on 4G/5G handoff
              void sendViaRest();
            } else {
              fail();
              showToast(res?.error || "Failed to send. Tap message to retry.");
            }
          },
        );
        return;
      }

      await sendViaRest();
    },
    [
      bumpConversation,
      cacheKey,
      cleanBaseUrl,
      currentUserId,
      currentUserName,
      currentUserRole,
      headers,
      replyTo,
      showToast,
    ],
  );

  const handleSendComposer = async () => {
    const ready = pendingAttachments.filter((a) => !a.uploading && !a.error && a.attachmentId);
    const text = draft.trim();
    if (!text && ready.length === 0) return;

    setDraft("");
    setReplyTo(null);
    setPendingAttachments((prev) => prev.filter((a) => a.uploading || Boolean(a.error)));

    if (ready.length > 0) {
      for (let i = 0; i < ready.length; i += 1) {
        const att = ready[i]!;
        await dispatchSingleMessage({
          body: i === 0 && text ? text : att.fileName,
          messageType: att.messageType,
          attachmentId: att.attachmentId!,
          attachmentSummary: {
            id: att.attachmentId!,
            fileName: att.fileName,
            mimeType: "application/octet-stream",
            fileSizeBytes: 0,
            storageProvider: "upload",
            downloadUrl: att.downloadUrl ?? "",
          },
        });
      }
    } else if (text) {
      await dispatchSingleMessage({ body: text, messageType: "TEXT" });
    }
  };

  const handlePickMedia = async (kind: CommsMediaPickKind) => {
    const placeholderId = `pend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const placeholderName =
      kind === "DOCUMENT" ? "Document" : kind === "CAMERA" ? "Photo" : "Image";
    setPendingAttachments((prev) => [
      ...prev,
      {
        id: placeholderId,
        fileName: placeholderName,
        messageType: kind === "DOCUMENT" ? "PDF" : "IMAGE",
        uploading: true,
      },
    ]);

    const res = await pickAndUploadCommsMedia({
      kind,
      baseUrl: cleanBaseUrl,
      authToken,
    });

    if (res.cancelled) {
      setPendingAttachments((prev) => prev.filter((p) => p.id !== placeholderId));
      return;
    }
    if (!res.ok || !res.attachmentId || !res.fileName) {
      setPendingAttachments((prev) =>
        prev.map((p) =>
          p.id === placeholderId
            ? { ...p, uploading: false, error: res.error || "Upload failed" }
            : p,
        ),
      );
      return;
    }
    setPendingAttachments((prev) =>
      prev.map((p) =>
        p.id === placeholderId
          ? {
              ...p,
              attachmentId: res.attachmentId,
              fileName: res.fileName!,
              messageType: res.messageType ?? "DOC",
              downloadUrl: res.downloadUrl,
              uploading: false,
            }
          : p,
      ),
    );
  };

  const handleToggleVoice = async () => {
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
        try {
          await rec.stop();
          if (rec.uri) {
            const uploaded = await uploadCommsAudioNote({
              baseUrl: cleanBaseUrl,
              authToken,
              nativeUri: rec.uri,
            });
            if (uploaded.ok && uploaded.attachmentId && uploaded.fileName) {
              await dispatchSingleMessage({
                body: uploaded.fileName,
                messageType: "AUDIO",
                attachmentId: uploaded.attachmentId,
                attachmentSummary: {
                  id: uploaded.attachmentId,
                  fileName: uploaded.fileName,
                  mimeType: "audio/mp4",
                  fileSizeBytes: 0,
                  storageProvider: "upload",
                  downloadUrl: uploaded.downloadUrl ?? "",
                },
              });
            } else {
              showToast(uploaded.error || "Could not upload voice message.");
            }
          }
        } catch {
          showToast("Could not save voice message.");
        }
      }
      return;
    }

    if (Platform.OS === "web") {
      try {
        if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          showToast("Voice messages are unavailable in this browser.");
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/ogg";
        const rec = new MediaRecorder(stream, { mimeType });
        const chunks: BlobPart[] = [];
        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: mimeType });
          void uploadCommsAudioNote({
            baseUrl: cleanBaseUrl,
            authToken,
            webBlob: blob,
            mimeType,
          }).then(async (uploaded) => {
            if (uploaded.ok && uploaded.attachmentId && uploaded.fileName) {
              await dispatchSingleMessage({
                body: uploaded.fileName,
                messageType: "AUDIO",
                attachmentId: uploaded.attachmentId,
                attachmentSummary: {
                  id: uploaded.attachmentId,
                  fileName: uploaded.fileName,
                  mimeType,
                  fileSizeBytes: blob.size,
                  storageProvider: "upload",
                  downloadUrl: uploaded.downloadUrl ?? "",
                },
              });
            } else {
              showToast(uploaded.error || "Voice upload failed.");
            }
          });
        };
        webRecorderRef.current = rec;
        rec.start();
        setRecording(true);
      } catch {
        showToast("Microphone permission is required.");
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
        showToast("Microphone permission is required.");
        return;
      }
      await expoAudio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      const rec = new expoAudio.AudioModule.AudioRecorder(expoAudio.RecordingPresets.HIGH_QUALITY);
      await rec.prepareToRecordAsync();
      rec.record();
      nativeRecorderRef.current = rec;
      setRecording(true);
    } catch {
      showToast("Voice notes require a native build with microphone access.");
    }
  };

  const handleTyping = (text: string) => {
    setDraft(text);
    const roomId = selectedRoomIdRef.current;
    if (!roomId || !socketRef.current?.connected) return;
    if (text.length > 0) {
      const now = Date.now();
      if (now - lastTypingEmitRef.current > 1200) {
        socketRef.current.emit("typing:start", { roomId });
        lastTypingEmitRef.current = now;
      }
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        if (selectedRoomIdRef.current) {
          socketRef.current?.emit("typing:stop", { roomId: selectedRoomIdRef.current });
          lastTypingEmitRef.current = 0;
        }
      }, 2400);
    } else {
      lastTypingEmitRef.current = 0;
      socketRef.current.emit("typing:stop", { roomId });
    }
  };

  const handleOpenAttachment = async (url: string, fileName: string) => {
    const absUrl = resolveCommsAssetUrl(cleanBaseUrl, url);
    if (Platform.OS === "web") {
      try {
        const res = await fetch(absUrl, { headers: { Authorization: `Bearer ${authToken}` } });
        if (!res.ok) {
          showToast(`Unable to open file (HTTP ${res.status}).`);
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
        showToast("Could not download attachment.");
      }
      return;
    }
    void Linking.openURL(absUrl).catch(() => showToast("Cannot open file on this device."));
  };

  const handleToggleReaction = (msg: UiMessage, emoji: string) => {
    const roomId = selectedRoomIdRef.current;
    if (!roomId) return;
    if (socketRef.current?.connected) {
      socketRef.current.emit("message:react", { roomId, messageId: msg.id, emoji });
    } else {
      void fetch(`${cleanBaseUrl}/api/school/comms/messages/${msg.id}/reactions`, {
        method: "POST",
        headers,
        body: JSON.stringify({ emoji }),
      }).catch(() => {});
    }
  };

  const handleDeleteMessage = (msg: UiMessage) => {
    const roomId = selectedRoomIdRef.current;
    if (!roomId) return;
    setMsgMenuTarget(null);
    if (socketRef.current?.connected) {
      socketRef.current.emit("message:delete", { roomId, messageId: msg.id });
    } else {
      void fetch(`${cleanBaseUrl}/api/school/comms/messages/${msg.id}`, {
        method: "DELETE",
        headers,
      }).catch(() => {});
    }
  };

  const executeDeleteConversation = async (
    conv: CommsConversationDTO,
    mode: "me" | "clear" | "everyone",
  ) => {
    setDeleteBusy(true);
    try {
      const res = await fetch(
        `${cleanBaseUrl}/api/school/comms/conversations/${conv.id}?mode=${mode}`,
        { method: "DELETE", headers },
      );
      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        showToast(errData?.error?.message || "Action not permitted.");
        return;
      }

      deleteCachedRoom(cacheKey, conv.id);
      if (mode === "clear") {
        if (selectedRoomIdRef.current === conv.id) {
          setMessages([]);
          setHasMoreOlder(false);
        }
        setConversations((prev) => {
          const next = prev.map((c) =>
            c.id === conv.id ? { ...c, lastMessagePreview: "Chat cleared", unreadCount: 0 } : c,
          );
          setCachedInbox(cacheKey, next);
          return next;
        });
        showToast("Chat messages cleared.");
      } else {
        setConversations((prev) => {
          const next = prev.filter((c) => c.id !== conv.id);
          setCachedInbox(cacheKey, next);
          return next;
        });
        if (selectedRoomIdRef.current === conv.id) {
          activeFetchAbortRef.current?.abort();
          setSelectedRoomId(null);
          setMessages([]);
          setView("inbox");
        }
        showToast(
          mode === "everyone" ? "Conversation deleted." : "Removed from your inbox.",
        );
      }
      setDeleteConfirmTarget(null);
    } catch {
      showToast("Network error. Please try again.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const patchConversationAction = async (
    conv: CommsConversationDTO,
    patch: { markUnread?: boolean; notificationsMuted?: boolean; archived?: boolean },
  ) => {
    setConvMenuTarget(null);
    if (patch.markUnread) {
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id === conv.id ? { ...c, unreadCount: Math.max(1, c.unreadCount) } : c,
        );
        setCachedInbox(cacheKey, next);
        return next;
      });
    }
    if (patch.notificationsMuted !== undefined) {
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id === conv.id ? { ...c, isMutedByMe: patch.notificationsMuted! } : c,
        );
        setCachedInbox(cacheKey, next);
        return next;
      });
    }
    if (patch.archived) {
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== conv.id);
        setCachedInbox(cacheKey, next);
        return next;
      });
    }

    try {
      const res = await fetch(`${cleanBaseUrl}/api/school/comms/conversations/${conv.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        showToast("Action not permitted.");
        void loadConversations();
      }
    } catch {
      showToast("Network error.");
      void loadConversations();
    }
  };

  const startOutgoingCallWithPermission = async (callType: "AUDIO" | "VIDEO") => {
    if (!selectedRoom || !selectedRoom.otherParticipant) return;
    const liveSocket = socketRef.current?.connected
      ? socketRef.current
      : await ensureSocketConnectedRef.current?.(3500);
    if (!liveSocket?.connected) {
      const reason = lastConnectErrorRef.current;
      showToast(
        reason
          ? `Realtime unreachable: ${reason}`
          : "Realtime server unreachable. Check internet and try again.",
      );
      return;
    }
    const peerUserId = selectedRoom.otherParticipant.userId;
    const peerName = getConversationDisplayName(selectedRoom);
    const roomId = selectedRoom.id;
    liveSocket.emit(
      "call:initiate",
      {
        roomId,
        callType,
        targetUserIds: [peerUserId],
        tripId: activeTripId ?? selectedRoom.tripId ?? undefined,
      },
      async (res) => {
        if (!res.ok || !res.data) {
          showToast(res.error || "Unable to place call.");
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
          showToast("Microphone/camera permission required.");
          socketRef.current?.emit("call:end", { callId: res.data.callId, roomId });
          cleanupCall();
        }
      },
    );
  };

  const triggerCall = async (callType: "AUDIO" | "VIDEO") => {
    if (!selectedRoom) return;
    if (isDriver && callType === "VIDEO") return;

    // Group / Class calls (10–60 participants) route through LiveKit SFU instead of P2P mesh
    if (!selectedRoom.otherParticipant && (selectedRoom.type === "GROUP" || selectedRoom.type === "CLASS")) {
      void (async () => {
        try {
          const res = await fetch(`${cleanBaseUrl}/api/school/comms/calls/sfu-token`, {
            method: "POST",
            headers,
            body: JSON.stringify({ roomId: selectedRoom.id, callType }),
          });
          const data = (await res.json()) as {
            configured?: boolean;
            sfuUrl?: string;
            sfuToken?: string;
            message?: string;
            error?: { message?: string };
          };
          if (!res.ok || !data.configured || !data.sfuUrl || !data.sfuToken) {
            showToast(
              data.message ||
                data.error?.message ||
                "Group/class calls require LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.",
            );
            return;
          }
          const meetUrl = `https://meet.livekit.io/custom?liveKitUrl=${encodeURIComponent(data.sfuUrl)}&token=${encodeURIComponent(data.sfuToken)}`;
          void Linking.openURL(meetUrl).catch(() =>
            showToast("Unable to open class call link on this device."),
          );
        } catch {
          showToast("Could not connect to group call server.");
        }
      })();
      return;
    }

    if (!selectedRoom.otherParticipant) return;
    if (!rtcAdapter.isSupported) {
      showToast("Native calling requires an EAS APK/IPA build (not Expo Go).");
      return;
    }
    const perm = await checkCallMediaPermissions(callType);
    if (!perm.granted) {
      setConsentPrompt({
        callType,
        blocked: perm.blocked,
        busy: false,
        pending: { kind: "OUTGOING", callType },
      });
      return;
    }
    await startOutgoingCallWithPermission(callType);
  };

  const acceptIncomingCallWithPermission = async (payload: CommsCallIncomingPayload) => {
    setIncomingCall(null);
    if (!rtcAdapter.isSupported) {
      showToast("Calling requires a native app build.");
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
            showToast(res.error || "Call ended.");
            cleanupCall();
          }
        },
      );
    } catch {
      showToast("Microphone/camera permission required.");
      socketRef.current?.emit("call:decline", { callId: payload.callId, roomId: payload.roomId });
      cleanupCall();
    }
  };

  const acceptIncomingCall = async () => {
    const payload = incomingCall;
    if (!payload) return;
    if (!rtcAdapter.isSupported) {
      setIncomingCall(null);
      showToast("Calling requires a native app build.");
      socketRef.current?.emit("call:decline", { callId: payload.callId, roomId: payload.roomId });
      return;
    }
    const perm = await checkCallMediaPermissions(payload.callType);
    if (!perm.granted) {
      setConsentPrompt({
        callType: payload.callType,
        blocked: perm.blocked,
        busy: false,
        pending: { kind: "INCOMING", payload },
      });
      return;
    }
    await acceptIncomingCallWithPermission(payload);
  };

  const handleConfirmCallConsent = async () => {
    if (!consentPrompt) return;
    const { pending, callType } = consentPrompt;
    setConsentPrompt((cur) => (cur ? { ...cur, busy: true } : null));
    const res = await requestCallMediaPermissions(callType);
    if (!res.granted) {
      setConsentPrompt((cur) =>
        cur ? { ...cur, busy: false, blocked: res.blocked } : null,
      );
      if (res.blocked) return;
      showToast(
        callType === "VIDEO"
          ? "Microphone & camera access is required for video calls."
          : "Microphone access is required for voice calls.",
      );
      return;
    }
    setConsentPrompt(null);
    if (pending.kind === "OUTGOING") {
      await startOutgoingCallWithPermission(pending.callType);
    } else {
      await acceptIncomingCallWithPermission(pending.payload);
    }
  };

  const canVoiceNote = settings ? settings.voiceNotesEnabled : true;
  const isGroupRoom =
    selectedRoom?.type === "GROUP" || selectedRoom?.type === "CLASS";
  const showAudioCall = Boolean(
    selectedRoom &&
      selectedRoom.canAudioCall &&
      ((selectedRoom.otherParticipant && rtcAdapter.isSupported) || isGroupRoom),
  );
  const showVideoCall = Boolean(
    selectedRoom &&
      selectedRoom.canVideoCall &&
      !isDriver &&
      ((selectedRoom.otherParticipant && rtcAdapter.isSupported) || isGroupRoom),
  );

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      {view === "new" ? (
        <ContactSelectionScreen
          contacts={contacts}
          search={contactSearch}
          onSearchChange={setContactSearch}
          loading={contactsLoading}
          creatingUserId={creatingContactId}
          topInset={insets.top}
          bottomInset={insets.bottom}
          palette={palette}
          onBack={() => setView("inbox")}
          onSelectContact={(c) => void openOrCreateDm(c)}
        />
      ) : view === "chat" && selectedRoom ? (
        <ChatScreen
          conversation={selectedRoom}
          messages={messages}
          loadingMessages={messagesLoading}
          loadingOlderMessages={loadingOlder}
          hasMoreOlder={hasMoreOlder}
          currentUserId={currentUserId}
          firstUnreadMessageId={firstUnreadMessageId}
          typingName={typingName}
          baseUrl={cleanBaseUrl}
          draft={draft}
          replyTo={replyTo}
          pendingAttachments={pendingAttachments}
          recording={recording}
          showAudioCall={showAudioCall}
          showVideoCall={showVideoCall}
          canAttach
          canVoiceNote={canVoiceNote}
          topInset={insets.top}
          bottomInset={insets.bottom}
          appPalette={palette}
          palette={chatPalette}
          themeId={roomThemeId}
          keyboardLang={keyboardLang}
          onChangeKeyboardLang={(nextLang) => {
            setKeyboardLang(nextLang);
            setSavedChatLanguage(cacheKey, nextLang);
          }}
          onBack={() => {
            activeFetchAbortRef.current?.abort();
            setChatSettingsOpen(false);
            setThemeSheetOpen(false);
            setSelectedRoomId(null);
            setView("inbox");
          }}
          onOpenChatSettings={() => setChatSettingsOpen(true)}
          onOpenThemes={() => setThemeSheetOpen(true)}
          onLoadOlder={() => void handleLoadOlderMessages()}
          onReply={(m) => setReplyTo(m)}
          onAudioCall={() => triggerCall("AUDIO")}
          onVideoCall={() => triggerCall("VIDEO")}
          onChangeDraft={handleTyping}
          onSend={() => void handleSendComposer()}
          onClearReply={() => setReplyTo(null)}
          onPickMedia={(k) => void handlePickMedia(k)}
          onRemoveAttachment={(id) =>
            setPendingAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          onToggleVoiceRecording={() => void handleToggleVoice()}
          onPressFailedMessage={(m) =>
            void dispatchSingleMessage({ body: m.body, retryMsg: m })
          }
          onLongPressMessage={(m) => setMsgMenuTarget(m)}
          onOpenAttachment={(url, fileName) => void handleOpenAttachment(url, fileName)}
          onToggleReaction={handleToggleReaction}
        />
      ) : (
        <View style={[styles.root, { backgroundColor: palette.bg }]}>
          <MessagingHeader
            title="Messages"
            palette={palette}
            topInset={insets.top}
            onBack={onExit}
            onNewMessage={() => {
              setContactSearch("");
              setView("new");
            }}
          />
          <ConversationSearch
            value={search}
            onChangeText={setSearch}
            placeholder="Search"
            palette={palette}
          />
          <ConversationList
            conversations={filteredConversations}
            matchingContacts={matchingContacts}
            searchQuery={search}
            loading={inboxLoading}
            refreshing={inboxRefreshing}
            bottomInset={insets.bottom}
            palette={palette}
            onRefresh={() => void loadConversations(true)}
            onSelectConversation={(conv) => {
              openRoomInstant(conv.id);
            }}
            onLongPressConversation={(conv) => setConvMenuTarget(conv)}
            onSelectContact={(c) => void openOrCreateDm(c)}
            onNewMessage={() => {
              setContactSearch("");
              setView("new");
            }}
          />
        </View>
      )}

      <MessageNotificationBanner
        popup={msgPopup}
        topInset={insets.top}
        palette={palette}
        onPress={(roomId) => {
          openRoomInstant(roomId);
        }}
        onDismiss={() => setMsgPopup(null)}
      />

      <CallConsentModal
        visible={Boolean(consentPrompt)}
        callType={consentPrompt?.callType ?? "AUDIO"}
        blocked={Boolean(consentPrompt?.blocked)}
        busy={Boolean(consentPrompt?.busy)}
        palette={palette}
        onAllow={() => void handleConfirmCallConsent()}
        onCancel={() => {
          if (consentPrompt?.pending.kind === "INCOMING") {
            const inc = consentPrompt.pending.payload;
            socketRef.current?.emit("call:decline", {
              callId: inc.callId,
              roomId: inc.roomId,
            });
            setIncomingCall(null);
          }
          setConsentPrompt(null);
        }}
      />

      {toast ? (
        <Pressable
          onPress={() => setToast(null)}
          style={[
            styles.toast,
            {
              bottom: Math.max(insets.bottom, 14) + 66,
              backgroundColor: palette.isDark ? "#1E293B" : "#0F172A",
            },
          ]}
        >
          <Text style={styles.toastText}>{toast}</Text>
        </Pressable>
      ) : null}

      {/* Individual Chat Settings Bottom Sheet (keeps theme selection clean inside chat settings) */}
      <Modal visible={chatSettingsOpen && Boolean(selectedRoom)} transparent animationType="fade">
        <Pressable
          onPress={() => setChatSettingsOpen(false)}
          style={[styles.sheetOverlay, { backgroundColor: palette.overlay }]}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheetCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                paddingBottom: Math.max(insets.bottom, 18),
              },
            ]}
          >
            {selectedRoom ? (
              <>
                <View style={styles.sheetHeader}>
                  <Text
                    numberOfLines={1}
                    style={[styles.sheetTitle, { color: palette.text }]}
                  >
                    {getConversationDisplayName(selectedRoom)}
                  </Text>
                  <Pressable onPress={() => setChatSettingsOpen(false)} hitSlop={8}>
                    <X size={18} color={palette.textMuted} />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => {
                    setChatSettingsOpen(false);
                    setThemeSheetOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Chat Theme settings"
                  style={styles.sheetRow}
                >
                  <Palette size={19} color={palette.accent} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.sheetLabel, { color: palette.text }]}>
                      Chat Theme
                    </Text>
                    <Text style={{ fontSize: 12, color: palette.textMuted }}>
                      {activeChatTheme.name}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      backgroundColor: activeChatTheme.outgoingBubble,
                      borderWidth: 2,
                      borderColor: palette.border,
                    }}
                  />
                  <ChevronRight size={17} color={palette.textMuted} />
                </Pressable>

                <Pressable
                  onPress={() => {
                    setChatSettingsOpen(false);
                    void patchConversationAction(selectedRoom, {
                      notificationsMuted: !selectedRoom.isMutedByMe,
                    });
                  }}
                  style={styles.sheetRow}
                >
                  {selectedRoom.isMutedByMe ? (
                    <Bell size={19} color={palette.iconColor} />
                  ) : (
                    <BellOff size={19} color={palette.iconColor} />
                  )}
                  <Text style={[styles.sheetLabel, { color: palette.text }]}>
                    {selectedRoom.isMutedByMe ? "Unmute notifications" : "Mute notifications"}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setChatSettingsOpen(false);
                    void patchConversationAction(selectedRoom, { markUnread: true });
                  }}
                  style={styles.sheetRow}
                >
                  <MailOpen size={19} color={palette.iconColor} />
                  <Text style={[styles.sheetLabel, { color: palette.text }]}>
                    Mark as unread
                  </Text>
                </Pressable>

                {selectedRoom.canModerate ? (
                  <Pressable
                    onPress={() => {
                      setChatSettingsOpen(false);
                      void patchConversationAction(selectedRoom, { archived: true });
                    }}
                    style={styles.sheetRow}
                  >
                    <Archive size={19} color={palette.iconColor} />
                    <Text style={[styles.sheetLabel, { color: palette.text }]}>
                      Archive conversation
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => {
                    const target = selectedRoom;
                    setChatSettingsOpen(false);
                    setDeleteConfirmTarget(target);
                  }}
                  style={styles.sheetRow}
                >
                  <Trash2 size={19} color={palette.danger} />
                  <Text style={[styles.sheetLabel, { color: palette.danger }]}>
                    Delete or clear chat
                  </Text>
                </Pressable>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Dedicated Full-Screen Chat Theme Selector (Live Preview + 5 Canonical Themes) */}
      <Modal
        visible={themeSheetOpen}
        animationType="slide"
        onRequestClose={() => setThemeSheetOpen(false)}
      >
        <ChatThemeSelector
          currentThemeId={roomThemeId}
          appPalette={palette}
          topInset={insets.top}
          bottomInset={insets.bottom}
          onBack={() => setThemeSheetOpen(false)}
          onApply={(nextId) => {
            applyRoomTheme(nextId);
            setThemeSheetOpen(false);
            const labels: Record<typeof nextId, string> = {
              "classic-light": "Classic Light",
              "purple-dream": "Purple Dream",
              "ocean-blue": "Ocean Blue",
              "nature-green": "Nature Green",
              "dark-mode": "Dark Mode",
            };
            showToast(`Chat theme updated to ${labels[nextId]}`);
          }}
        />
      </Modal>

      {/* Conversation Long-Press Context Menu */}
      <Modal visible={Boolean(convMenuTarget)} transparent animationType="fade">
        <Pressable
          onPress={() => setConvMenuTarget(null)}
          style={[styles.sheetOverlay, { backgroundColor: palette.overlay }]}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheetCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}
          >
            {convMenuTarget ? (
              <>
                <View style={styles.sheetHeader}>
                  <Text numberOfLines={1} style={[styles.sheetTitle, { color: palette.text }]}>
                    {getConversationDisplayName(convMenuTarget)}
                  </Text>
                  <Pressable onPress={() => setConvMenuTarget(null)} hitSlop={8}>
                    <X size={18} color={palette.textMuted} />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => void patchConversationAction(convMenuTarget, { markUnread: true })}
                  style={styles.sheetRow}
                >
                  <MailOpen size={19} color={palette.text} />
                  <Text style={[styles.sheetLabel, { color: palette.text }]}>Mark as unread</Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    void patchConversationAction(convMenuTarget, {
                      notificationsMuted: !convMenuTarget.isMutedByMe,
                    })
                  }
                  style={styles.sheetRow}
                >
                  {convMenuTarget.isMutedByMe ? (
                    <Bell size={19} color={palette.text} />
                  ) : (
                    <BellOff size={19} color={palette.text} />
                  )}
                  <Text style={[styles.sheetLabel, { color: palette.text }]}>
                    {convMenuTarget.isMutedByMe ? "Unmute notifications" : "Mute notifications"}
                  </Text>
                </Pressable>

                {convMenuTarget.canModerate ? (
                  <Pressable
                    onPress={() =>
                      void patchConversationAction(convMenuTarget, { archived: true })
                    }
                    style={styles.sheetRow}
                  >
                    <Archive size={19} color={palette.text} />
                    <Text style={[styles.sheetLabel, { color: palette.text }]}>
                      Archive conversation
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => {
                    const target = convMenuTarget;
                    setConvMenuTarget(null);
                    setDeleteConfirmTarget(target);
                  }}
                  style={styles.sheetRow}
                >
                  <Trash2 size={19} color={palette.danger} />
                  <Text style={[styles.sheetLabel, { color: palette.danger }]}>
                    Delete or clear chat
                  </Text>
                </Pressable>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete Conversation / Clear Chat Confirmation Modal */}
      <Modal
        visible={Boolean(deleteConfirmTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteConfirmTarget(null)}
      >
        <Pressable
          onPress={() => {
            if (!deleteBusy) setDeleteConfirmTarget(null);
          }}
          style={[styles.sheetOverlay, { backgroundColor: palette.overlay }]}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheetCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                paddingBottom: Math.max(insets.bottom, 18),
              },
            ]}
          >
            {deleteConfirmTarget ? (
              <>
                <View style={styles.sheetHeader}>
                  <Text
                    numberOfLines={1}
                    style={[styles.sheetTitle, { color: palette.text }]}
                  >
                    Delete &ldquo;{getConversationDisplayName(deleteConfirmTarget)}&rdquo;?
                  </Text>
                  <Pressable
                    disabled={deleteBusy}
                    onPress={() => setDeleteConfirmTarget(null)}
                    hitSlop={8}
                  >
                    <X size={18} color={palette.textMuted} />
                  </Pressable>
                </View>

                <Text
                  style={{
                    fontSize: 12.5,
                    color: palette.textMuted,
                    marginBottom: 8,
                  }}
                >
                  Choose whether to remove this person from your inbox, clear chat messages, or delete for everyone.
                </Text>

                <Pressable
                  disabled={deleteBusy}
                  onPress={() => void executeDeleteConversation(deleteConfirmTarget, "me")}
                  style={[styles.sheetRow, { opacity: deleteBusy ? 0.55 : 1 }]}
                >
                  <Trash2 size={18} color={palette.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sheetLabel, { color: palette.text }]}>
                      Remove person from my inbox
                    </Text>
                    <Text style={{ fontSize: 11.5, color: palette.textMuted }}>
                      Hides this chat from your list. Message them again anytime.
                    </Text>
                  </View>
                </Pressable>

                {deleteConfirmTarget.type === "DM" || deleteConfirmTarget.canModerate ? (
                  <>
                    <Pressable
                      disabled={deleteBusy}
                      onPress={() => void executeDeleteConversation(deleteConfirmTarget, "clear")}
                      style={[styles.sheetRow, { opacity: deleteBusy ? 0.55 : 1 }]}
                    >
                      <Trash2 size={18} color={palette.danger} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.sheetLabel, { color: palette.danger }]}>
                          Clear all messages
                        </Text>
                        <Text style={{ fontSize: 11.5, color: palette.textMuted }}>
                          Removes chat messages while keeping this contact.
                        </Text>
                      </View>
                    </Pressable>

                    <Pressable
                      disabled={deleteBusy}
                      onPress={() => void executeDeleteConversation(deleteConfirmTarget, "everyone")}
                      style={[styles.sheetRow, { opacity: deleteBusy ? 0.55 : 1 }]}
                    >
                      <Trash2 size={18} color={palette.danger} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.sheetLabel, { color: palette.danger, fontWeight: "700" }]}>
                          Delete chat &amp; messages for everyone
                        </Text>
                        <Text style={{ fontSize: 11.5, color: palette.textMuted }}>
                          Archives this chat and clears messages for all members.
                        </Text>
                      </View>
                    </Pressable>
                  </>
                ) : null}

                <Pressable
                  disabled={deleteBusy}
                  onPress={() => setDeleteConfirmTarget(null)}
                  style={{
                    marginTop: 8,
                    borderRadius: 12,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: palette.border,
                    backgroundColor: palette.inputBg,
                    paddingVertical: 11,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: "600", color: palette.text }}>
                    Cancel
                  </Text>
                </Pressable>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Message Long-Press Action Menu */}
      <Modal visible={Boolean(msgMenuTarget)} transparent animationType="fade">
        <Pressable
          onPress={() => setMsgMenuTarget(null)}
          style={[styles.sheetOverlay, { backgroundColor: palette.overlay }]}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheetCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}
          >
            {msgMenuTarget ? (
              <>
                <View style={styles.reactionPicker}>
                  {QUICK_REACTIONS.map((emoji) => (
                    <Pressable
                      key={emoji}
                      onPress={() => {
                        handleToggleReaction(msgMenuTarget, emoji);
                        setMsgMenuTarget(null);
                      }}
                      style={[styles.reactionCircle, { backgroundColor: palette.inputBg }]}
                    >
                      <Text style={{ fontSize: 22 }}>{emoji}</Text>
                    </Pressable>
                  ))}
                </View>

                <Pressable
                  onPress={() => {
                    setReplyTo(msgMenuTarget);
                    setMsgMenuTarget(null);
                  }}
                  style={styles.sheetRow}
                >
                  <Reply size={19} color={palette.text} />
                  <Text style={[styles.sheetLabel, { color: palette.text }]}>Reply</Text>
                </Pressable>

                {msgMenuTarget.senderId === currentUserId || selectedRoom?.canModerate ? (
                  <Pressable
                    onPress={() => handleDeleteMessage(msgMenuTarget)}
                    style={styles.sheetRow}
                  >
                    <Trash2 size={19} color={palette.danger} />
                    <Text style={[styles.sheetLabel, { color: palette.danger }]}>Delete</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Incoming Call Modal */}
      <Modal visible={Boolean(incomingCall && !activeCall)} transparent animationType="fade">
        <View style={styles.callBackdrop}>
          <View style={styles.callSurface}>
            <PhoneIncoming size={32} color="#10B981" />
            <Text style={styles.callPeerName}>{incomingCall?.caller.name}</Text>
            <Text style={styles.callSubText}>
              Incoming {incomingCall?.callType === "VIDEO" ? "video" : "audio"} call
            </Text>
            <View style={styles.callBtnRow}>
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
                style={[styles.callActionPill, { backgroundColor: "#EF4444" }]}
              >
                <PhoneOff size={20} color="#FFFFFF" />
                <Text style={styles.callActionLabel}>Decline</Text>
              </Pressable>
              <Pressable
                onPress={() => void acceptIncomingCall()}
                style={[styles.callActionPill, { backgroundColor: "#10B981" }]}
              >
                <Phone size={20} color="#FFFFFF" />
                <Text style={styles.callActionLabel}>Accept</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Active Call Overlay */}
      <Modal visible={Boolean(activeCall)} transparent animationType="fade">
        <View style={styles.callBackdrop}>
          <View
            style={[
              styles.activeCallFull,
              { paddingTop: insets.top + 20, paddingBottom: Math.max(insets.bottom, 24) },
            ]}
          >
            <View style={{ alignItems: "center" }}>
              <Text style={styles.callPeerName}>{activeCall?.peerName}</Text>
              <Text style={styles.callSubText}>
                {activeCall?.phase === "CONNECTED"
                  ? formatCallDuration(callElapsedSec)
                  : activeCall?.phase === "RINGING"
                    ? "Ringing..."
                    : "Connecting..."}
              </Text>
            </View>

            <View style={styles.callStage}>
              {/* Dedicated Web <audio> guarantees remote voice plays loudly with zero echo */}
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
                <View style={styles.callAvatarLarge}>
                  <Text style={styles.callAvatarInitials}>
                    {getInitials(activeCall?.peerName || "?")}
                  </Text>
                </View>
              )}

              {activeCall?.callType === "VIDEO" && localStream ? (
                <View style={styles.callPip}>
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

            <View style={styles.callControls}>
              <Pressable
                onPress={() =>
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
                  })
                }
                style={[
                  styles.callCircleBtn,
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
                    onPress={() =>
                      setActiveCall((p) => {
                        if (!p) return null;
                        const next = !p.videoEnabled;
                        localStreamRef.current?.getVideoTracks().forEach((t) => {
                          t.enabled = next;
                        });
                        return { ...p, videoEnabled: next };
                      })
                    }
                    style={[
                      styles.callCircleBtn,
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
                      track?._switchCamera?.();
                    }}
                    style={[styles.callCircleBtn, { backgroundColor: "rgba(255,255,255,0.18)" }]}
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
                    // On native, toggles loudspeaker ON <-> earpiece; on web, toggles remote audio unmuted <-> muted
                    void setCallSpeakerMode(!nextSpeakerMuted);
                    return { ...p, speakerMuted: nextSpeakerMuted };
                  })
                }
                accessibilityLabel={activeCall?.speakerMuted ? "Turn speaker on" : "Turn speaker off"}
                style={[
                  styles.callCircleBtn,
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
                style={[styles.callCircleBtn, { backgroundColor: "#EF4444" }]}
              >
                <PhoneOff size={22} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  toast: {
    position: "absolute",
    left: 20,
    right: 20,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
  },
  toastText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
  },
  sheetTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    flex: 1,
    marginRight: 10,
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 13,
  },
  sheetLabel: {
    fontSize: 15,
    fontWeight: "500",
  },
  reactionPicker: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 8,
    marginBottom: 4,
  },
  reactionCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  callBackdrop: {
    flex: 1,
    backgroundColor: "#0B0F24",
    justifyContent: "center",
    alignItems: "center",
  },
  callSurface: {
    alignItems: "center",
    paddingHorizontal: 28,
    gap: 10,
  },
  activeCallFull: {
    flex: 1,
    width: "100%",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  callPeerName: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
    marginTop: 6,
  },
  callSubText: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 13.5,
  },
  callBtnRow: {
    flexDirection: "row",
    gap: 18,
    marginTop: 22,
  },
  callActionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 13,
  },
  callActionLabel: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  callStage: {
    flex: 1,
    width: "100%",
    maxWidth: 480,
    marginVertical: 20,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "#141830",
    alignItems: "center",
    justifyContent: "center",
  },
  callAvatarLarge: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: "#6D28D9",
    alignItems: "center",
    justifyContent: "center",
  },
  callAvatarInitials: {
    color: "#FFFFFF",
    fontSize: 36,
    fontWeight: "700",
  },
  callPip: {
    position: "absolute",
    right: 12,
    bottom: 12,
    width: 96,
    height: 132,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
    backgroundColor: "#0F172A",
  },
  callControls: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 14,
  },
  callCircleBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  themeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingTop: 4,
    paddingBottom: 8,
  },
  themeCard: {
    width: "48%",
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 8,
  },
  themePreviewBubbles: {
    gap: 4,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  themeMiniBubbleIn: {
    width: "52%",
    height: 10,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  themeMiniBubbleOut: {
    width: "58%",
    height: 10,
    borderRadius: 6,
    alignSelf: "flex-end",
  },
  themeFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  themeSwatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  themeLabel: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "700",
  },
});
