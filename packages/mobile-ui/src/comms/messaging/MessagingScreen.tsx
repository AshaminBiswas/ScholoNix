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
  Maximize2,
  Palette,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Reply,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import {
  assignUniqueUsernames,
  createCommsWsClient,
  extractActiveMentionQuery,
  extractMentionedUsernames,
  insertMentionAtQuery,
  isCloudflareWsHint,
  type ChatKeyboardLangCode,
  type CommsCallIncomingPayload,
  type CommsConversationDTO,
  type CommsMessageDTO,
  type CommsParticipantDTO,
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
import { startVoiceNoteRecording, type VoiceRecorderSession } from "../voice-recorder";
import {
  playMessageChime,
  showSystemMessageNotification,
  startIncomingRingtone,
  startOutgoingCallertune,
} from "../call-ringtone";
import {
  CallElapsedTimer,
  isRealtimeKitCallSupported,
  preloadRealtimeKitSdk,
  RealtimeKitCallView,
  unlockWebAudioGesture,
} from "../RealtimeKitCallView";
import { subscribeNativePipMode } from "../call-audio";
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
import { GroupMembersSheet } from "./GroupMembersSheet";
import {
  clearPendingIncomingCall,
  consumePendingIncomingCall,
  subscribePendingIncomingCall,
} from "./pending-call";
import {
  MessageNotificationBanner,
  type IncomingMessagePopup,
} from "./MessageNotificationBanner";
import { MessagingHeader } from "./MessagingHeader";
import { useChatTheme } from "./hooks/useChatTheme";
import { getMessagingPalette } from "./theme";
import {
  getConversationDisplayName,
  type ActiveCallState,
  type CommsContactItem,
  type MessagingScreenProps,
  type PendingAttachment,
  type UiMessage,
} from "./types";

const QUICK_REACTIONS = ["❤️", "👍", "😂", "🙏", "✅"];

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

function receiptStatusRank(status: CommsMessageDTO["receiptStatus"] | undefined): number {
  if (status === "READ") return 3;
  if (status === "DELIVERED") return 2;
  return 1;
}

function mergeMessages(existing: UiMessage[], incoming: UiMessage[]): UiMessage[] {
  const byId = new Map<string, UiMessage>();
  const byTemp = new Map<string, string>();
  for (const m of existing) {
    byId.set(m.id, m);
    if (m.clientTempId) byTemp.set(m.clientTempId, m.id);
  }
  for (const m of incoming) {
    let prev: UiMessage | undefined = byId.get(m.id);
    if (m.clientTempId && byTemp.has(m.clientTempId)) {
      const oldId = byTemp.get(m.clientTempId)!;
      if (!prev) prev = byId.get(oldId);
      if (oldId !== m.id) byId.delete(oldId);
    }
    const preservedAttachment =
      m.attachment && m.attachment.downloadUrl?.trim()
        ? m.attachment
        : prev?.attachment &&
            prev.attachment.downloadUrl?.trim() &&
            (!m.attachmentId ||
              m.attachmentId === prev.attachmentId ||
              m.attachmentId === prev.attachment.id)
          ? prev.attachment
          : m.attachment ?? null;
    const bestReceipt =
      prev && receiptStatusRank(prev.receiptStatus) > receiptStatusRank(m.receiptStatus)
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
  onRoomChange,
  onExit,
  isFocused = true,
}: MessagingScreenProps) {
  const insets = useSafeAreaInsets();
  const palette = useMemo(() => getMessagingPalette(mode), [mode]);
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
  const [groupMembersOpen, setGroupMembersOpen] = useState(false);
  const [groupParticipants, setGroupParticipants] = useState<CommsParticipantDTO[]>([]);
  const [groupMembersLoading, setGroupMembersLoading] = useState(false);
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
  const [callMinimized, setCallMinimized] = useState(false);
  const [inPipMode, setInPipMode] = useState(false);
  const [consentPrompt, setConsentPrompt] = useState<{
    callType: "AUDIO" | "VIDEO";
    blocked: boolean;
    busy: boolean;
    pending:
      | { kind: "OUTGOING"; callType: "AUDIO" | "VIDEO" }
      | { kind: "INCOMING"; payload: CommsCallIncomingPayload };
  } | null>(null);

  const socketRef = useRef<CommsRealtimeClient | null>(null);
  const selectedRoomIdRef = useRef<string | null>(null);
  selectedRoomIdRef.current = selectedRoomId;
  const activeCallRef = useRef<ActiveCallState | null>(null);
  activeCallRef.current = activeCall;
  const incomingCallRef = useRef<CommsCallIncomingPayload | null>(null);
  incomingCallRef.current = incomingCall;
  const lastConnectErrorRef = useRef<string | null>(null);
  const presenceMapRef = useRef<Map<string, { status: "online" | "away" | "offline"; lastSeenAt: string }>>(new Map());
  const typingExpireTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef(0);
  const voiceSessionRef = useRef<VoiceRecorderSession | null>(null);
  const acceptingCallIdRef = useRef<string | null>(null);
  const cancelledCallIdsRef = useRef<Set<string>>(new Set());
  const earlyAcceptedCallIdsRef = useRef<Set<string>>(new Set());
  const onRoomChangeRef = useRef(onRoomChange);
  onRoomChangeRef.current = onRoomChange;
  const markCancelledCall = useCallback((callId: string) => {
    const set = cancelledCallIdsRef.current;
    if (set.size >= 60) {
      const oldest = set.values().next().value;
      if (oldest) set.delete(oldest);
    }
    set.add(callId);
  }, []);
  const pendingAutoAcceptRef = useRef<CommsCallIncomingPayload | null>(null);
  const acceptIncomingCallRef = useRef<((override?: CommsCallIncomingPayload) => Promise<void>) | null>(null);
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
    acceptingCallIdRef.current = null;
    activeCallRef.current = null;
    setActiveCall(null);
    setCallMinimized(false);
    setInPipMode(false);
  }, []);

  useEffect(() => {
    return subscribeNativePipMode((active) => {
      setInPipMode(active);
      if (active) {
        setCallMinimized(false);
      }
    });
  }, []);

  const activeCallId = activeCall?.callId ?? null;
  const activeCallPhase = activeCall?.phase ?? null;

  const hasActiveCall = Boolean(activeCall);
  const ownsRealtimeSocket = Boolean(isFocused || hasActiveCall);

  useEffect(() => {
    if (!ownsRealtimeSocket) return;
    setMessagingScreenMounted(true);
    return () => {
      setMessagingScreenMounted(false);
    };
  }, [ownsRealtimeSocket]);

  useEffect(() => {
    preloadRealtimeKitSdk(cleanBaseUrl);
  }, [cleanBaseUrl]);

  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, [cleanupCall]);

  // Play energetic incoming call ringtone until answered/declined/missed
  useEffect(() => {
    if (!incomingCall || hasActiveCall) return;
    const stopRingtone = startIncomingRingtone();
    return () => {
      stopRingtone();
    };
  }, [incomingCall, hasActiveCall]);

  // Play ringing callertune (ringback) for the caller while waiting for an answer
  useEffect(() => {
    if (!activeCallId || activeCallPhase !== "RINGING") return;
    const stopCallertune = startOutgoingCallertune();
    return () => {
      stopCallertune();
    };
  }, [activeCallId, activeCallPhase]);

  // Android hardware back button handling
  useHardwareBack(() => {
    if (groupMembersOpen) {
      setGroupMembersOpen(false);
      return true;
    }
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
      if (!callMinimized) {
        // WhatsApp-style: Android Back minimizes the active call instead of hanging up!
        setCallMinimized(true);
        return true;
      }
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
      onRoomChangeRef.current?.(null);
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
      onRoomChangeRef.current?.(roomId);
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
      const hasPendingReceipts = cachedMsgs
        .slice(-25)
        .some(
          (m) =>
            !m._localState &&
            m.senderId === currentUserId &&
            m.messageType !== "CALL_EVENT" &&
            m.receiptStatus !== "READ",
        );
      const qs =
        lastConfirmed && !hasPendingReceipts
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

  const loadRoomParticipants = useCallback(
    async (roomId: string) => {
      if (!authToken || !cleanBaseUrl) return;
      setGroupMembersLoading(true);
      try {
        const res = await fetch(`${cleanBaseUrl}/api/school/comms/conversations/${roomId}`, {
          headers,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { participants?: CommsParticipantDTO[] };
        if (selectedRoomIdRef.current !== roomId) return;
        const enriched = assignUniqueUsernames(data.participants ?? []);
        setGroupParticipants(enriched);
      } catch {
        // Keep existing cached participants if offline
      } finally {
        if (selectedRoomIdRef.current === roomId) {
          setGroupMembersLoading(false);
        }
      }
    },
    [authToken, cleanBaseUrl, headers],
  );

  // Persistent dual-transport real-time connection with fresh ticket refresh & foreground wake
  useEffect(() => {
    if (!authToken || !cleanBaseUrl || !ownsRealtimeSocket) return;
    let active = true;
    let sock: CommsRealtimeClient | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;
    let authRejected = false;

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
          lastConnectErrorRef.current = `Session expired or unauthorized (HTTP ${res.status})`;
          return null;
        }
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
      if (!active || retryTimer || authRejected) return;
      const delay = Math.min(10_000, 1500 * Math.pow(2, retryAttempt));
      retryAttempt += 1;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (active && !sock && !authRejected) void connect();
      }, delay);
    };

    const connect = async () => {
      if (!active || sock || authRejected) return;
      try {
        const json = await fetchFreshTicket();
        if (!active) return;
        if (!json) {
          if (!authRejected) scheduleInitialRetry();
          return;
        }
        retryAttempt = 0;

        const targetUrl = json.realtimeUrl;
        let initialTicketUsed = false;
        sock = isCloudflareWsHint(targetUrl, json.transport)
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
          lastConnectErrorRef.current = null;
          if (selectedRoomIdRef.current) {
            sock?.emit("conversation:join", { roomId: selectedRoomIdRef.current });
            void syncRoomMessages(selectedRoomIdRef.current);
          }
          // Replay any live RINGING call so screen handoffs or brief drops never turn into Missed Call
          sock?.emit("call:sync", {}, (res) => {
            if (!active || !res?.ok || !res.data?.calls?.length) return;
            const liveIncoming = res.data.calls[0];
            if (liveIncoming && !activeCallRef.current && !incomingCallRef.current) {
              setIncomingCall(liveIncoming);
              sock?.emit("call:ringing", {
                callId: liveIncoming.callId,
                roomId: liveIncoming.roomId,
              });
            }
          });
          if (pendingAutoAcceptRef.current && !activeCallRef.current) {
            const target = pendingAutoAcceptRef.current;
            pendingAutoAcceptRef.current = null;
            void acceptIncomingCallRef.current?.(target);
          }
        });

        sock.on("connect_error", (err) => {
          let targetHost = targetUrl;
          try {
            targetHost = new URL(targetUrl).host;
          } catch {
            // Keep the configured endpoint visible when it is not a valid absolute URL.
          }
          lastConnectErrorRef.current = `${err?.message || "WebSocket rejected"} (${targetHost})`;
        });

        sock.on("message:new", ({ roomId, message }) => {
          const existing = getCachedRoom(cacheKey, roomId)?.messages ?? [];
          const merged = mergeMessages(existing, [message]);
          setCachedRoom(cacheKey, roomId, merged);
          if (message.attachmentId && !message.attachment?.downloadUrl?.trim()) {
            const retryKey = `${message.id}:${message.attachmentId}`;
            if (!earlyAcceptedCallIdsRef.current.has(`att:${retryKey}`)) {
              earlyAcceptedCallIdsRef.current.add(`att:${retryKey}`);
              setTimeout(() => {
                earlyAcceptedCallIdsRef.current.delete(`att:${retryKey}`);
              }, 15_000);
              if (roomId === selectedRoomIdRef.current) {
                setTimeout(() => {
                  if (selectedRoomIdRef.current === roomId) {
                    void syncRoomMessages(roomId);
                  }
                }, 350);
              }
            }
          }
          const viewing = roomId === selectedRoomIdRef.current;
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
                setCachedInbox(cacheKey, next);
                return next;
              });
            } else if (metaStatus === "ENDED") {
              setConversations((prev) => {
                const next = prev.map((c) => (c.id === roomId ? { ...c, activeCall: null } : c));
                setCachedInbox(cacheKey, next);
                return next;
              });
              if (activeCallRef.current?.isGroup && activeCallRef.current.roomId === roomId) {
                showToast("Group call ended by the teacher.");
                cleanupCall();
              }
            }
          }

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
              const isTabVisible =
                Platform.OS !== "web" ||
                typeof document === "undefined" ||
                document.visibilityState === "visible";
              sock?.emit(isTabVisible ? "receipt:read" : "receipt:delivered", {
                roomId,
                messageIds: [message.id],
              });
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
          if (cancelledCallIdsRef.current.has(payload.callId)) return;
          setIncomingCall(payload);
          sock?.emit("call:ringing", { callId: payload.callId, roomId: payload.roomId });
        });

        sock.on("call:accepted", ({ callId }) => {
          if (cancelledCallIdsRef.current.has(callId)) return;
          if (activeCallRef.current?.callId !== callId) {
            earlyAcceptedCallIdsRef.current.add(callId);
            setTimeout(() => earlyAcceptedCallIdsRef.current.delete(callId), 30_000);
            return;
          }
          setActiveCall((prev) =>
            prev && prev.callId === callId ? { ...prev, phase: "CONNECTED" } : prev,
          );
        });

        sock.on("call:declined", ({ callId }) => {
          if (activeCallRef.current?.callId === callId) {
            showToast("Call declined.");
            cleanupCall();
          }
        });

        sock.on("call:missed", ({ callId, roomId, callerUserId }) => {
          markCancelledCall(callId);
          clearPendingIncomingCall(callId);
          if (acceptingCallIdRef.current === callId) acceptingCallIdRef.current = null;
          if (pendingAutoAcceptRef.current?.callId === callId) {
            pendingAutoAcceptRef.current = null;
          }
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

        sock.on("call:ended", ({ callId, roomId }) => {
          markCancelledCall(callId);
          clearPendingIncomingCall(callId);
          if (acceptingCallIdRef.current === callId) acceptingCallIdRef.current = null;
          if (pendingAutoAcceptRef.current?.callId === callId) {
            pendingAutoAcceptRef.current = null;
          }
          if (incomingCallRef.current?.callId === callId) setIncomingCall(null);
          setConversations((prev) =>
            prev.map((c) =>
              c.id === roomId && c.activeCall?.callId === callId ? { ...c, activeCall: null } : c,
            ),
          );
          if (activeCallRef.current?.callId === callId) cleanupCall();
        });
      } catch {
        scheduleInitialRetry();
      }
    };

    ensureSocketConnectedRef.current = async (timeoutMs = 3500) => {
      if (socketRef.current?.connected) return socketRef.current;
      if (authRejected) return null;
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
      while (active && !authRejected && Date.now() - start < timeoutMs) {
        if (socketRef.current?.connected) return socketRef.current;
        await new Promise((r) => setTimeout(r, 150));
      }
      return socketRef.current?.connected ? socketRef.current : null;
    };

    let appStateResumeTimer: ReturnType<typeof setTimeout> | null = null;
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && active && !authRejected) {
        if (appStateResumeTimer) clearTimeout(appStateResumeTimer);
        appStateResumeTimer = setTimeout(() => {
          appStateResumeTimer = null;
          if (!active || authRejected) return;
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
        }, 0);
      }
    });

    void connect();
    return () => {
      active = false;
      ensureSocketConnectedRef.current = null;
      appStateSub.remove();
      if (appStateResumeTimer) clearTimeout(appStateResumeTimer);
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
    markCancelledCall,
    ownsRealtimeSocket,
    showToast,
    syncRoomMessages,
  ]);

  useEffect(() => {
    if (!selectedRoomId) return;
    setChatSettingsOpen(false);
    setGroupMembersOpen(false);
    setThemeSheetOpen(false);
    setFirstUnreadMessageId(null);
    setPendingAttachments([]);
    setReplyTo(null);
    setDraft("");
    setGroupParticipants([]);
    socketRef.current?.emit("conversation:join", { roomId: selectedRoomId });
    const existingConv = conversations.find((c) => c.id === selectedRoomId);
    if (existingConv && (existingConv.type === "GROUP" || existingConv.type === "CLASS")) {
      void loadRoomParticipants(selectedRoomId);
    }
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
    if (!initialRoomId || selectedRoomIdRef.current === initialRoomId) return;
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

      const mentions =
        msgType === "TEXT" && groupParticipants.length > 0
          ? extractMentionedUsernames(
              body,
              new Set(
                groupParticipants
                  .map((p) => (p.username || "").toLowerCase())
                  .filter(Boolean),
              ),
            )
          : [];
      const msgMetadata =
        opts.retryMsg?.metadata ?? (mentions.length > 0 ? { mentions } : null);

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
            metadata: msgMetadata,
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
                metadata: msgMetadata,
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
            metadata: msgMetadata,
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
      groupParticipants,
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
            mimeType: att.mimeType || "application/octet-stream",
            fileSizeBytes: att.fileSizeBytes ?? 0,
            storageProvider: att.storageProvider || "r2",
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
      const errText = res.error || "Upload failed";
      showToast(errText);
      setPendingAttachments((prev) =>
        prev.map((p) =>
          p.id === placeholderId
            ? { ...p, uploading: false, error: errText }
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
              fileSizeBytes: res.fileSizeBytes,
              mimeType: res.mimeType,
              storageProvider: "r2",
              uploading: false,
            }
          : p,
      ),
    );
  };

  const handleToggleVoice = async () => {
    if (recording) {
      setRecording(false);
      const session = voiceSessionRef.current;
      voiceSessionRef.current = null;
      if (!session) return;
      try {
        const recorded = await session.stop();
        if (!recorded) {
          showToast("Recording was empty. Hold a bit longer and try again.");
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
        if (uploaded.ok && uploaded.attachmentId && uploaded.fileName) {
          await dispatchSingleMessage({
            body: uploaded.fileName,
            messageType: "AUDIO",
            attachmentId: uploaded.attachmentId,
            attachmentSummary: {
              id: uploaded.attachmentId,
              fileName: uploaded.fileName,
              mimeType: recorded.mimeType,
              fileSizeBytes: recorded.webBlob?.size ?? 0,
              storageProvider: "upload",
              downloadUrl: uploaded.downloadUrl ?? "",
            },
          });
        } else {
          showToast(uploaded.error || "Could not upload voice message.");
        }
      } catch (err) {
        showToast(
          err instanceof Error && err.message
            ? `Could not save voice message: ${err.message}`
            : "Could not save voice message.",
        );
      }
      return;
    }

    const started = await startVoiceNoteRecording();
    if (!started.ok || !started.session) {
      showToast(started.error || "Could not start voice recording.");
      return;
    }
    voiceSessionRef.current = started.session;
    setRecording(true);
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
    if (!url.trim()) {
      const roomId = selectedRoomIdRef.current;
      if (roomId) {
        showToast("Refreshing attachment...");
        void syncRoomMessages(roomId);
      }
      return;
    }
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

    // Native Android/iOS: Linking.openURL cannot send Authorization headers, so mint
    // a short-lived HMAC-signed URL bound to this tenant + attachment before opening.
    let targetUrl = absUrl;
    try {
      const parsed = new URL(absUrl);
      const assetKey = parsed.searchParams.get("key")?.trim() || "";
      if (
        assetKey &&
        parsed.pathname.endsWith("/api/school/communication-hub/asset") &&
        authToken
      ) {
        const provider = parsed.searchParams.get("provider")?.trim() || "r2";
        const isDownload = parsed.searchParams.get("download") !== "0";
        const signRes = await fetch(
          `${cleanBaseUrl}/api/school/comms/attachments/signed-url`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ key: assetKey, provider, download: isDownload }),
          },
        );
        const signData = (await signRes.json().catch(() => null)) as {
          url?: string;
          error?: { message?: string };
        } | null;
        if (!signRes.ok || !signData?.url) {
          showToast(
            signData?.error?.message ||
              `Unable to open file (HTTP ${signRes.status}).`,
          );
          return;
        }
        targetUrl = resolveCommsAssetUrl(cleanBaseUrl, signData.url);
      }
    } catch {
      showToast("Could not prepare attachment link.");
      return;
    }
    void Linking.openURL(targetUrl).catch(() =>
      showToast("Cannot open file on this device."),
    );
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
          onRoomChangeRef.current?.(null);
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
        scope: "DM",
        tripId: activeTripId ?? selectedRoom.tripId ?? undefined,
      },
      (res) => {
        const provider = res.data?.rtcProvider ?? "WEBRTC";
        const requiresRtk = provider === "REALTIMEKIT";
        if (
          !res.ok ||
          !res.data ||
          (requiresRtk && (!res.data.authToken || !res.data.meetingId))
        ) {
          showToast(res.error || "Unable to place call.");
          return;
        }
        const alreadyAccepted = earlyAcceptedCallIdsRef.current.delete(res.data.callId);
        const nextCall: ActiveCallState = {
          callId: res.data.callId,
          roomId,
          peerUserId,
          peerName,
          callType,
          phase: alreadyAccepted ? "CONNECTED" : "RINGING",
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

  const triggerCall = async (callType: "AUDIO" | "VIDEO") => {
    if (!selectedRoom) return;
    if (isDriver && callType === "VIDEO") return;
    unlockWebAudioGesture();

    if (!isRealtimeKitCallSupported()) {
      showToast("Native calling requires an EAS APK/IPA build (not Expo Go).");
      return;
    }

    const isGroup = selectedRoom.type === "GROUP" || selectedRoom.type === "CLASS";
    // Group / Class calls: only TEACHER can start
    if (isGroup) {
      if (String(currentUserRole || "").toUpperCase() !== "TEACHER") {
        showToast("Only teachers can initiate calls in group or class conversations.");
        return;
      }
      if (acceptingCallIdRef.current === `start:${selectedRoom.id}`) {
        return;
      }
      const perm = await checkCallMediaPermissions(callType);
      if (!perm.granted) {
        const resPerm = await requestCallMediaPermissions(callType);
        if (!resPerm.granted) {
          showToast(
            callType === "VIDEO"
              ? "Microphone & camera permission required."
              : "Microphone permission required.",
          );
          return;
        }
      }
      acceptingCallIdRef.current = `start:${selectedRoom.id}`;
      showToast(`Starting group ${callType === "VIDEO" ? "video" : "audio"} call...`);
      void (async () => {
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
            const errMsg =
              data.message ||
              (typeof data.error === "string" ? data.error : data.error?.message) ||
              `Could not start group call (HTTP ${res.status}).`;
            showToast(errMsg);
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
          const nextCall: ActiveCallState = {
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
          showToast("Could not connect to group call. Check network and retry.");
        } finally {
          if (acceptingCallIdRef.current === `start:${selectedRoom.id}`) {
            acceptingCallIdRef.current = null;
          }
        }
      })();
      return;
    }

    if (!selectedRoom.otherParticipant) return;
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

  const joinActiveGroupCall = async () => {
    if (!selectedRoom?.activeCall) return;
    unlockWebAudioGesture();
    if (!isRealtimeKitCallSupported()) {
      showToast("Calling requires a native app build or web browser.");
      return;
    }
    const callType = selectedRoom.activeCall.callType;
    const perm = await checkCallMediaPermissions(callType);
    if (!perm.granted) {
      const resPerm = await requestCallMediaPermissions(callType);
      if (!resPerm.granted) {
        showToast(
          callType === "VIDEO"
            ? "Microphone & camera permission required."
            : "Microphone permission required.",
        );
        return;
      }
    }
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
      const rawText = await res.text().catch(() => "");
      let data: {
        configured?: boolean;
        meetingId?: string;
        authToken?: string;
        callId?: string | null;
        message?: string;
        error?: { message?: string } | string;
      } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        data = {};
      }
      if (!res.ok || !data.configured || !data.meetingId || !data.authToken) {
        const errMsg =
          data.message ||
          (typeof data.error === "string" ? data.error : data.error?.message) ||
          "Could not join live group call.";
        showToast(errMsg);
        return;
      }
      const nextCall: ActiveCallState = {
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
      showToast("Unable to join live group call.");
    }
  };

  const acceptIncomingCallWithPermission = async (payload: CommsCallIncomingPayload) => {
    if (
      cancelledCallIdsRef.current.has(payload.callId) ||
      acceptingCallIdRef.current === payload.callId ||
      (activeCallRef.current?.callId === payload.callId &&
        activeCallRef.current.phase === "CONNECTED")
    ) {
      return;
    }
    acceptingCallIdRef.current = payload.callId;
    setIncomingCall(null);
    const provisionalStartedAtMs =
      activeCallRef.current?.callId === payload.callId
        ? activeCallRef.current.startedAtMs
        : Date.now();
    const isGroupIncoming = payload.scope === "GROUP" || payload.scope === "CLASS";
    const incomingProvider = payload.rtcProvider ?? (isGroupIncoming ? "REALTIMEKIT" : "WEBRTC");
    const provisionalCall: ActiveCallState = {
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
    if (!isRealtimeKitCallSupported()) {
      acceptingCallIdRef.current = null;
      cleanupCall();
      showToast("Calling requires a native app build.");
      socketRef.current?.emit("call:decline", { callId: payload.callId, roomId: payload.roomId });
      return;
    }
    const joinGroupViaApi = async (): Promise<
      | { ok: true; meetingId: string; authToken: string; callId: string }
      | { ok: false; error: string }
    > => {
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
        const rawText = await res.text().catch(() => "");
        let data: {
          configured?: boolean;
          meetingId?: string;
          authToken?: string;
          callId?: string | null;
          message?: string;
          error?: { message?: string } | string;
        } = {};
        try {
          data = rawText ? (JSON.parse(rawText) as typeof data) : {};
        } catch {
          data = {};
        }
        if (!res.ok || !data.configured || !data.meetingId || !data.authToken) {
          const msg =
            data.message ||
            (typeof data.error === "string" ? data.error : data.error?.message) ||
            `Could not join group call (HTTP ${res.status}).`;
          return { ok: false, error: msg };
        }
        return {
          ok: true,
          meetingId: data.meetingId,
          authToken: data.authToken,
          callId: data.callId || payload.callId,
        };
      } catch {
        return { ok: false, error: "Unable to reach group call server." };
      }
    };

    if (isGroupIncoming) {
      // Notify signaling hub while issuing a guaranteed fresh token from the Next.js backend
      // so group calls connect even if the edge worker cannot mint a token directly.
      socketRef.current?.emit("call:accept", {
        callId: payload.callId,
        roomId: payload.roomId,
      });
      const joined = await joinGroupViaApi();
      if (
        cancelledCallIdsRef.current.has(payload.callId) ||
        acceptingCallIdRef.current !== payload.callId
      ) {
        cleanupCall();
        return;
      }
      if (!joined.ok) {
        showToast(joined.error || "Could not join group call session. Please tap Join in the chat.");
        cleanupCall();
        return;
      }
      const nextCall: ActiveCallState = {
        callId: joined.callId,
        roomId: payload.roomId,
        peerUserId: payload.caller.userId,
        peerName: payload.roomTitle,
        callType: payload.callType,
        phase: "CONNECTED",
        rtcProvider: "REALTIMEKIT",
        meetingId: joined.meetingId,
        authToken: joined.authToken,
        muted: false,
        videoEnabled: payload.callType === "VIDEO",
        speakerMuted: false,
        startedAtMs: provisionalStartedAtMs,
        isGroup: true,
        startedByCurrentUser: false,
      };
      activeCallRef.current = nextCall;
      setActiveCall(nextCall);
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
          showToast(res.error || "Call ended.");
          cleanupCall();
          return;
        }
        const resolvedProvider = res.data.rtcProvider ?? incomingProvider;
        const meetingId = res.data.meetingId || payload.meetingId || "";
        const authToken = res.data.authToken || payload.authToken || "";
        if (resolvedProvider === "REALTIMEKIT" && (!meetingId || !authToken)) {
          showToast("Call session token missing.");
          cleanupCall();
          return;
        }
        const nextCall: ActiveCallState = {
          callId: payload.callId,
          roomId: payload.roomId,
          peerUserId: payload.caller.userId,
          peerName: payload.caller.name,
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
          isGroup: false,
          startedByCurrentUser: false,
        };
        activeCallRef.current = nextCall;
        setActiveCall(nextCall);
      },
    );
  };

  const acceptIncomingCall = async (overridePayload?: CommsCallIncomingPayload) => {
    const payload = overridePayload ?? incomingCall;
    if (!payload) return;
    unlockWebAudioGesture();
    if (!isRealtimeKitCallSupported()) {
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
    const liveSocket = socketRef.current?.connected
      ? socketRef.current
      : await ensureSocketConnectedRef.current?.(3500);
    if (!liveSocket?.connected) {
      pendingAutoAcceptRef.current = payload;
      if (payload.meetingId && payload.authToken) {
        const fastCall: ActiveCallState = {
          callId: payload.callId,
          roomId: payload.roomId,
          peerUserId: payload.caller.userId,
          peerName: payload.caller.name,
          callType: payload.callType,
          phase: "CONNECTING",
          meetingId: payload.meetingId,
          authToken: payload.authToken,
          muted: false,
          videoEnabled: payload.callType === "VIDEO",
          speakerMuted: false,
          startedAtMs: Date.now(),
        };
        activeCallRef.current = fastCall;
        setActiveCall(fastCall);
        setIncomingCall(null);
      } else {
        setIncomingCall(payload);
        showToast("Reconnecting to answer call...");
      }
      return;
    }
    await acceptIncomingCallWithPermission(payload);
  };
  acceptIncomingCallRef.current = acceptIncomingCall;

  // Receive live incoming calls handed off from <GlobalCommsNotifier />
  useEffect(() => {
    const handleHandoff = (handoff: ReturnType<typeof consumePendingIncomingCall>) => {
      if (!handoff) return;
      if (handoff.autoAccept) {
        if (socketRef.current?.connected) {
          void acceptIncomingCallRef.current?.(handoff.payload);
        } else {
          pendingAutoAcceptRef.current = handoff.payload;
          setIncomingCall(handoff.payload);
        }
      } else {
        setIncomingCall(handoff.payload);
      }
    };
    handleHandoff(consumePendingIncomingCall());
    return subscribePendingIncomingCall(() => {
      handleHandoff(consumePendingIncomingCall());
    });
  }, [isFocused]);

  const handleConfirmCallConsent = async () => {
    if (!consentPrompt) return;
    unlockWebAudioGesture();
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
  const activeMentionMatch = useMemo(
    () => (isGroupRoom ? extractActiveMentionQuery(draft) : null),
    [draft, isGroupRoom],
  );
  const mentionSuggestions = useMemo(() => {
    if (!activeMentionMatch || !isGroupRoom) return [];
    const q = activeMentionMatch.query;
    return groupParticipants
      .filter((p) => {
        if (p.userId === currentUserId) return false;
        if (!q) return true;
        return (
          (p.username || "").toLowerCase().includes(q) ||
          p.userName.toLowerCase().includes(q) ||
          p.role.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [activeMentionMatch, currentUserId, groupParticipants, isGroupRoom]);

  const handleSelectMention = useCallback(
    (participant: CommsParticipantDTO) => {
      const match = extractActiveMentionQuery(draft);
      if (!match || !participant.username) return;
      setDraft(insertMentionAtQuery(draft, match, participant.username));
    },
    [draft],
  );

  const handleMentionFromSheet = useCallback((participant: CommsParticipantDTO) => {
    setGroupMembersOpen(false);
    if (!participant.username) return;
    setDraft((prev) => {
      const sep = prev.length > 0 && !/\s$/.test(prev) ? " " : "";
      return `${prev}${sep}@${participant.username} `;
    });
  }, []);

  const actionRefs = useRef({
    loadConversations,
    openRoomInstant,
    handleLoadOlderMessages,
    loadRoomParticipants,
    openOrCreateDm,
    dispatchSingleMessage,
    handleSendComposer,
    handlePickMedia,
    handleToggleVoice,
    handleTyping,
    handleOpenAttachment,
    handleToggleReaction,
    triggerCall,
  });
  actionRefs.current = {
    loadConversations,
    openRoomInstant,
    handleLoadOlderMessages,
    loadRoomParticipants,
    openOrCreateDm,
    dispatchSingleMessage,
    handleSendComposer,
    handlePickMedia,
    handleToggleVoice,
    handleTyping,
    handleOpenAttachment,
    handleToggleReaction,
    triggerCall,
  };

  const handleChangeKeyboardLang = useCallback(
    (nextLang: ChatKeyboardLangCode) => {
      setKeyboardLang(nextLang);
      setSavedChatLanguage(cacheKey, nextLang);
    },
    [cacheKey],
  );
  const handleBackFromChat = useCallback(() => {
    activeFetchAbortRef.current?.abort();
    setChatSettingsOpen(false);
    setGroupMembersOpen(false);
    setThemeSheetOpen(false);
    setSelectedRoomId(null);
    setView("inbox");
    onRoomChangeRef.current?.(null);
  }, []);
  const handleOpenChatSettings = useCallback(() => setChatSettingsOpen(true), []);
  const handleOpenGroupMembers = useCallback(() => {
    const rid = selectedRoomIdRef.current;
    if (rid) void actionRefs.current.loadRoomParticipants(rid);
    setGroupMembersOpen(true);
  }, []);
  const handleOpenThemes = useCallback(() => setThemeSheetOpen(true), []);
  const handleLoadOlderStable = useCallback(() => {
    void actionRefs.current.handleLoadOlderMessages();
  }, []);
  const handleSelectReply = useCallback((m: UiMessage) => setReplyTo(m), []);
  const handleAudioCall = useCallback(() => {
    void actionRefs.current.triggerCall("AUDIO");
  }, []);
  const handleVideoCall = useCallback(() => {
    void actionRefs.current.triggerCall("VIDEO");
  }, []);
  const handleTypingStable = useCallback((text: string) => {
    actionRefs.current.handleTyping(text);
  }, []);
  const handleSendStable = useCallback(() => {
    void actionRefs.current.handleSendComposer();
  }, []);
  const handleClearReply = useCallback(() => setReplyTo(null), []);
  const handlePickMediaStable = useCallback((k: CommsMediaPickKind) => {
    void actionRefs.current.handlePickMedia(k);
  }, []);
  const handleRemoveAttachment = useCallback((id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);
  const handleToggleVoiceStable = useCallback(() => {
    void actionRefs.current.handleToggleVoice();
  }, []);
  const handlePressFailedStable = useCallback((m: UiMessage) => {
    void actionRefs.current.dispatchSingleMessage({ body: m.body, retryMsg: m });
  }, []);
  const handleLongPressMessageStable = useCallback((m: UiMessage) => {
    setMsgMenuTarget(m);
  }, []);
  const handleOpenAttachmentStable = useCallback((url: string, fileName: string) => {
    void actionRefs.current.handleOpenAttachment(url, fileName);
  }, []);
  const handleToggleReactionStable = useCallback((msg: UiMessage, emoji: string) => {
    actionRefs.current.handleToggleReaction(msg, emoji);
  }, []);
  const handleRefreshInbox = useCallback(() => {
    void actionRefs.current.loadConversations(true);
  }, []);
  const handleSelectConversation = useCallback((conv: CommsConversationDTO) => {
    actionRefs.current.openRoomInstant(conv.id);
  }, []);
  const handleLongPressConversation = useCallback((conv: CommsConversationDTO) => {
    setConvMenuTarget(conv);
  }, []);
  const handleSelectContact = useCallback((c: CommsContactItem) => {
    void actionRefs.current.openOrCreateDm(c);
  }, []);
  const handleOpenNewMessage = useCallback(() => {
    setContactSearch("");
    setView("new");
  }, []);

  const rtkSupported = isRealtimeKitCallSupported();
  const showAudioCall = Boolean(
    selectedRoom &&
      selectedRoom.canAudioCall &&
      rtkSupported &&
      (Boolean(selectedRoom.otherParticipant) || isGroupRoom),
  );
  const showVideoCall = Boolean(
    selectedRoom &&
      selectedRoom.canVideoCall &&
      !isDriver &&
      rtkSupported &&
      (Boolean(selectedRoom.otherParticipant) || isGroupRoom),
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
          authToken={authToken}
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
          onChangeKeyboardLang={handleChangeKeyboardLang}
          mentionSuggestions={mentionSuggestions}
          onSelectMention={handleSelectMention}
          onBack={handleBackFromChat}
          onOpenChatSettings={handleOpenChatSettings}
          onOpenMembers={isGroupRoom ? handleOpenGroupMembers : undefined}
          onOpenThemes={handleOpenThemes}
          onLoadOlder={handleLoadOlderStable}
          onReply={handleSelectReply}
          onAudioCall={handleAudioCall}
          onVideoCall={handleVideoCall}
          onJoinActiveCall={
            isGroupRoom && selectedRoom.activeCall && activeCall?.roomId !== selectedRoom.id
              ? () => void joinActiveGroupCall()
              : undefined
          }
          onChangeDraft={handleTypingStable}
          onSend={handleSendStable}
          onClearReply={handleClearReply}
          onPickMedia={handlePickMediaStable}
          onRemoveAttachment={handleRemoveAttachment}
          onToggleVoiceRecording={handleToggleVoiceStable}
          onPressFailedMessage={handlePressFailedStable}
          onLongPressMessage={handleLongPressMessageStable}
          onOpenAttachment={handleOpenAttachmentStable}
          onToggleReaction={handleToggleReactionStable}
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
            onRefresh={handleRefreshInbox}
            onSelectConversation={handleSelectConversation}
            onLongPressConversation={handleLongPressConversation}
            onSelectContact={handleSelectContact}
            onNewMessage={handleOpenNewMessage}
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

      {consentPrompt ? (
        <CallConsentModal
          visible
          callType={consentPrompt.callType ?? "AUDIO"}
          blocked={Boolean(consentPrompt.blocked)}
          busy={Boolean(consentPrompt.busy)}
          palette={palette}
          onAllow={() => void handleConfirmCallConsent()}
          onCancel={() => {
            if (consentPrompt.pending.kind === "INCOMING") {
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
      ) : null}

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
      {chatSettingsOpen && Boolean(selectedRoom) ? (
      <Modal visible transparent animationType="fade">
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

                {selectedRoom.type === "GROUP" || selectedRoom.type === "CLASS" ? (
                  <Pressable
                    onPress={() => {
                      setChatSettingsOpen(false);
                      void loadRoomParticipants(selectedRoom.id);
                      setGroupMembersOpen(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="View group members"
                    style={styles.sheetRow}
                  >
                    <Users size={19} color={palette.accent} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.sheetLabel, { color: palette.text }]}>
                        Group members
                      </Text>
                      <Text style={{ fontSize: 12, color: palette.textMuted }}>
                        {selectedRoom.memberCount} members • tap to view &amp; @mention
                      </Text>
                    </View>
                    <ChevronRight size={17} color={palette.textMuted} />
                  </Pressable>
                ) : null}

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
      ) : null}

      {/* Group Members & @Username Mention Sheet */}
      {groupMembersOpen && Boolean(selectedRoom) ? (
      <GroupMembersSheet
        visible
        title={selectedRoom ? getConversationDisplayName(selectedRoom) : "Group"}
        participants={groupParticipants}
        loading={groupMembersLoading}
        currentUserId={currentUserId}
        bottomInset={insets.bottom}
        palette={palette}
        onClose={() => setGroupMembersOpen(false)}
        onMention={handleMentionFromSheet}
      />
      ) : null}

      {/* Dedicated Full-Screen Chat Theme Selector (Live Preview + 5 Canonical Themes) */}
      {themeSheetOpen ? (
      <Modal
        visible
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
      ) : null}

      {/* Conversation Long-Press Context Menu */}
      {convMenuTarget ? (
      <Modal visible transparent animationType="fade">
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
      ) : null}

      {/* Delete Conversation / Clear Chat Confirmation Modal */}
      {deleteConfirmTarget ? (
      <Modal
        visible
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
      ) : null}

      {/* Message Long-Press Action Menu */}
      {msgMenuTarget ? (
      <Modal visible transparent animationType="fade">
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
      ) : null}

      {/* Incoming Call Modal */}
      {incomingCall && !activeCall ? (
      <Modal visible transparent animationType="fade">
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
                    clearPendingIncomingCall(incomingCall.callId);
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
      ) : null}

      {/* Active Call Overlay — rendered inline (NOT <Modal>) so Android Activity PiP works seamlessly */}
      {activeCall ? (
        <>
          <View
            pointerEvents={callMinimized && !inPipMode ? "none" : "auto"}
            style={
              callMinimized && !inPipMode
                ? styles.activeCallHiddenMounted
                : styles.activeCallInlineFull
            }
          >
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
              topInset={insets.top}
              bottomInset={insets.bottom}
              inPipMode={inPipMode}
              messages={
                selectedRoomId === activeCall.roomId
                  ? messages
                  : getCachedRoom(cacheKey, activeCall.roomId)?.messages ?? []
              }
              currentUserId={currentUserId}
              onSendInCallMessage={(text) => {
                if (selectedRoomId === activeCall.roomId) {
                  void dispatchSingleMessage({ body: text, messageType: "TEXT" });
                } else {
                  socketRef.current?.emit("message:send", {
                    roomId: activeCall.roomId,
                    messageType: "TEXT",
                    body: text,
                  });
                }
              }}
              onMinimize={() => setCallMinimized(true)}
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

          {callMinimized && !inPipMode ? (
            <View
              style={[
                styles.miniCallOuter,
                { top: insets.top + 8 },
              ]}
            >
              <View style={styles.miniCallPill}>
                <Pressable
                  onPress={() => setCallMinimized(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Return to active call"
                  style={styles.miniCallInfo}
                >
                  <View style={styles.miniCallDot} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.miniCallTitle}>
                      {activeCall.peerName}
                    </Text>
                    {activeCall.phase === "CONNECTED" ? (
                      <CallElapsedTimer
                        startedAtMs={activeCall.startedAtMs}
                        style={styles.miniCallSub}
                      />
                    ) : (
                      <Text style={styles.miniCallSub}>
                        {activeCall.phase === "RINGING" ? "Ringing..." : "Connecting..."}
                      </Text>
                    )}
                  </View>
                  <Maximize2 size={15} color="#A5B4FC" />
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (activeCall.isGroup && activeCall.startedByCurrentUser) {
                      setConversations((prev) =>
                        prev.map((c) =>
                          c.id === activeCall.roomId ? { ...c, activeCall: null } : c,
                        ),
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
                        reason: "USER_HANGUP",
                      });
                    }
                    cleanupCall();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="End active call"
                  style={styles.miniCallEndBtn}
                >
                  <PhoneOff size={15} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  activeCallInlineFull: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    elevation: 30,
    backgroundColor: "#070922",
  },
  activeCallHiddenMounted: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 1,
    height: 1,
    opacity: 0,
    overflow: "hidden",
  },
  miniCallOuter: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 10000,
    elevation: 32,
    alignItems: "center",
  },
  miniCallPill: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(16,185,129,0.55)",
    backgroundColor: "#0D1036",
    paddingVertical: 9,
    paddingLeft: 14,
    paddingRight: 10,
    shadowColor: "#000000",
    shadowOpacity: 0.28,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 18,
  },
  miniCallInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minWidth: 0,
  },
  miniCallDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#10B981",
  },
  miniCallTitle: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  miniCallSub: {
    color: "#A5B4FC",
    fontSize: 11,
    fontWeight: "600",
  },
  miniCallEndBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#E11D48",
    alignItems: "center",
    justifyContent: "center",
  },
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
  activeCallBackdrop: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#070922",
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
