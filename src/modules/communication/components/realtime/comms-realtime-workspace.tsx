"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  AtSign,
  Camera,
  Check,
  CheckCheck,
  Download,
  Edit3,
  FileText,
  Flag,
  Image as ImageIcon,
  Languages,
  Lock,
  Megaphone,
  Mic,
  MoreVertical,
  Palette,
  Paperclip,
  Phone,
  PhoneCall,
  PhoneMissed,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Smile,
  Square,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  CHAT_ALLOWED_ATTACHMENT_EXTENSIONS,
  CHAT_DOCUMENT_ACCEPT_ATTR,
  MAX_CHAT_ATTACHMENT_BYTES,
  assignUniqueUsernames,
  extractActiveMentionQuery,
  extractMentionedUsernames,
  formatAttachmentMb,
  guessCommsMimeType,
  insertMentionAtQuery,
  parseTextWithMentions,
  resolveChatKeyboardLanguage,
  toInlineCommsMediaUrl,
  validateCommsFileClientMeta,
  type ChatKeyboardLangCode,
  type CommsCallIncomingPayload,
  type CommsCallLogDTO,
  type CommsConversationDTO,
  type CommsMessageDTO,
  type CommsParticipantDTO,
  type TenantCommsSettingsDTO,
} from "@scholonix/comms-contracts";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import { useCommsSocket } from "./use-comms-socket";
import {
  ActiveCallOverlay,
  IncomingCallBanner,
  preloadWebCallSdk,
  unlockBrowserAudioGesture,
  type ActiveCallUiState,
} from "./comms-call-overlay";
import {
  WEB_CHAT_CACHE_WINDOW_MS,
  WEB_CHAT_THEMES,
  buildChatArtCssBg,
  deleteWebCachedRoom,
  getWebChatTheme,
  readWebCachedRoom,
  readWebChatLanguage,
  readWebRoomThemes,
  writeWebCachedRoom,
  writeWebChatLanguage,
  writeWebRoomTheme,
  type WebChatRoomThemeId,
} from "./chat-cache";
import { WebLanguageKeyboardBar } from "./language-keyboard-bar";

const QUICK_EMOJIS = ["😊", "🙏", "👍", "📚", "✅", "❤️"];

const FILTERS = [
  { key: "all", label: "All" },
  { key: "teachers", label: "Teachers" },
  { key: "parents", label: "Parents" },
  { key: "drivers", label: "Drivers" },
  { key: "groups", label: "Groups" },
  { key: "broadcasts", label: "Broadcasts" },
  { key: "admin", label: "Admin" },
] as const;

type PanelView = "inbox" | "calls" | "settings";

function formatMsgTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function WebCommsAttachmentCell({
  msg,
  isMine,
  onRetryHydrate,
}: {
  msg: CommsMessageDTO;
  isMine: boolean;
  onRetryHydrate: () => void;
}) {
  const [audioFailed, setAudioFailed] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const att = msg.attachment;
  const isMediaType =
    msg.messageType === "AUDIO" ||
    msg.messageType === "IMAGE" ||
    msg.messageType === "PDF" ||
    msg.messageType === "DOC";

  if (msg.deletedAt) return null;

  if (!att || !att.downloadUrl?.trim()) {
    if (!msg.attachmentId && !isMediaType) return null;
    return (
      <button
        type="button"
        onClick={onRetryHydrate}
        className={`mb-1.5 flex w-full items-center gap-2.5 rounded-xl p-2.5 text-left transition hover:opacity-90 ${
          isMine ? "bg-white/15 text-white" : "bg-[#F5F7FD] text-[#1B1D45] dark:bg-[#10122A] dark:text-[#DCE1F9]"
        }`}
      >
        {msg.messageType === "AUDIO" ? (
          <Mic className="h-4 w-4 shrink-0 text-[#00D9FF]" aria-hidden="true" />
        ) : (
          <FileText className="h-4 w-4 shrink-0 text-[#00D9FF]" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">
            {msg.messageType === "AUDIO"
              ? "Voice note"
              : msg.messageType === "IMAGE"
                ? "Photo attachment"
                : att?.fileName || "Attachment"}
          </p>
          <p className="text-[10px] opacity-80">Loading media — click to refresh</p>
        </div>
      </button>
    );
  }

  const inlineUrl = toInlineCommsMediaUrl(att.downloadUrl);
  const isImage =
    msg.messageType === "IMAGE" ||
    (typeof att.mimeType === "string" && att.mimeType.startsWith("image/"));

  if (msg.messageType === "AUDIO") {
    return (
      <div
        className={`mb-1.5 flex flex-col gap-1.5 rounded-xl p-2.5 ${
          isMine ? "bg-white/15" : "bg-[#F5F7FD] dark:bg-[#10122A]"
        }`}
      >
        {!audioFailed ? (
          <audio
            controls
            preload="metadata"
            src={inlineUrl}
            onError={() => setAudioFailed(true)}
            className="h-8 max-w-[230px]"
          />
        ) : (
          <div className="flex items-center gap-2">
            <Mic className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span className="text-[10.5px] font-semibold">
              Unable to play inline — use download link
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 text-[10px] opacity-85">
          <span className="truncate">{att.fileName}</span>
          <a
            href={att.downloadUrl}
            className="inline-flex shrink-0 items-center gap-1 underline"
            aria-label={`Download ${att.fileName}`}
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            Download
          </a>
        </div>
      </div>
    );
  }

  if (isImage && !imgFailed) {
    return (
      <a
        href={inlineUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mb-1.5 block overflow-hidden rounded-xl border border-white/15"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={inlineUrl}
          alt={att.fileName}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="max-h-60 w-full max-w-[260px] object-cover"
        />
      </a>
    );
  }

  return (
    <div
      className={`mb-1.5 flex items-center gap-2.5 rounded-xl p-2.5 ${
        isMine ? "bg-white/15" : "bg-[#F5F7FD] dark:bg-[#10122A]"
      }`}
    >
      <FileText className="h-5 w-5 shrink-0 text-[#00D9FF]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{att.fileName}</p>
        {att.fileSizeBytes > 0 ? (
          <p className="text-[10px] opacity-80">{formatBytes(att.fileSizeBytes)}</p>
        ) : null}
      </div>
      <a
        href={att.downloadUrl}
        className="rounded-full p-1 hover:bg-white/20"
        aria-label={`Download ${att.fileName}`}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
      </a>
    </div>
  );
}

export function CommsRealtimeWorkspace({
  currentUserId,
  currentUserRole,
}: {
  currentUserId: string;
  currentUserRole: string;
}) {
  const isAdmin =
    currentUserRole === "SCHOOL_ADMIN" ||
    currentUserRole === "PRINCIPAL" ||
    currentUserRole === "PLATFORM_SUPER_ADMIN";

  const [panelView, setPanelView] = useState<PanelView>("inbox");
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [conversations, setConversations] = useState<CommsConversationDTO[]>([]);
  const [settings, setSettings] = useState<TenantCommsSettingsDTO | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CommsMessageDTO[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [roomThemes, setRoomThemes] = useState<Record<string, WebChatRoomThemeId>>({});
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [groupMembersOpen, setGroupMembersOpen] = useState(false);
  const [groupParticipants, setGroupParticipants] = useState<CommsParticipantDTO[]>([]);
  const [groupMembersLoading, setGroupMembersLoading] = useState(false);
  const [groupMemberSearch, setGroupMemberSearch] = useState("");
  const [callLogs, setCallLogs] = useState<CommsCallLogDTO[]>([]);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<CommsMessageDTO | null>(null);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [showLanguageBar, setShowLanguageBar] = useState(false);
  const [keyboardLang, setKeyboardLang] = useState<ChatKeyboardLangCode>("en-IN");
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [deleteTargetConv, setDeleteTargetConv] = useState<CommsConversationDTO | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [contacts, setContacts] = useState<Array<{ userId: string; name: string; role: string; subtitle: string }>>([]);
  const [contactSearch, setContactSearch] = useState("");
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");
  const [reportingMsg, setReportingMsg] = useState<CommsMessageDTO | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [msgPopup, setMsgPopup] = useState<{
    id: string;
    roomId: string;
    senderName: string;
    preview: string;
  } | null>(null);

  const [incomingCall, setIncomingCall] = useState<CommsCallIncomingPayload | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallUiState | null>(null);

  const acceptingCallIdRef = useRef<string | null>(null);
  const earlyAcceptedCallIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    preloadWebCallSdk();
  }, []);
  const cancelledCallIdsRef = useRef<Set<string>>(new Set());
  const urlRoomInitializedRef = useRef(false);
  const activeCallRef = useRef<ActiveCallUiState | null>(null);
  activeCallRef.current = activeCall;
  const incomingCallRef = useRef<CommsCallIncomingPayload | null>(null);
  incomingCallRef.current = incomingCall;
  const recorderRef = useRef<MediaRecorder | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activeFetchAbortRef = useRef<AbortController | null>(null);
  const prefetchedRoomsRef = useRef<Set<string>>(new Set());
  const missingAttRetryRef = useRef<Set<string>>(new Set());
  const loadMessagesRef = useRef<((roomId: string) => Promise<void>) | null>(null);
  const presenceMapRef = useRef<Map<string, { status: "online" | "away" | "offline"; lastSeenAt: string }>>(new Map());
  const typingExpireRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const activeTheme = useMemo(
    () => getWebChatTheme(selectedRoomId ? roomThemes[selectedRoomId] : null),
    [roomThemes, selectedRoomId],
  );
  const activeKeyboardLang = useMemo(
    () => resolveChatKeyboardLanguage(keyboardLang),
    [keyboardLang],
  );

  useEffect(() => {
    const saved = readWebChatLanguage(currentUserId);
    if (saved) setKeyboardLang(resolveChatKeyboardLanguage(saved).code);
  }, [currentUserId]);

  const snapWebToBottom = useCallback(() => {
    const run = () => {
      const scroller = scrollContainerRef.current;
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    };
    requestAnimationFrame(run);
    setTimeout(run, 40);
    setTimeout(run, 140);
  }, []);
  const activeArtLight = useMemo(
    () => buildChatArtCssBg(activeTheme.id),
    [activeTheme],
  );

  useEffect(() => {
    setRoomThemes(readWebRoomThemes(currentUserId));
  }, [currentUserId]);

  const selectedRoom = useMemo(
    () => conversations.find((c) => c.id === selectedRoomId) ?? null,
    [conversations, selectedRoomId],
  );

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

  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, [cleanupCall]);

  useEffect(() => {
    if (!msgPopup) return;
    const id = window.setTimeout(() => setMsgPopup(null), 4200);
    return () => window.clearTimeout(id);
  }, [msgPopup]);

  const loadGroupParticipants = useCallback(async (roomId: string) => {
    setGroupMembersLoading(true);
    try {
      const res = await fetch(`/api/school/comms/conversations/${roomId}`);
      if (!res.ok) return;
      const data = (await res.json()) as { participants?: CommsParticipantDTO[] };
      if (selectedRoomIdRef.current !== roomId) return;
      setGroupParticipants(assignUniqueUsernames(data.participants ?? []));
    } catch {
      // Keep existing list on transient error
    } finally {
      if (selectedRoomIdRef.current === roomId) {
        setGroupMembersLoading(false);
      }
    }
  }, []);

  const loadConversations = useCallback(async () => {
    const params = new URLSearchParams({ filter });
    if (search.trim()) params.set("search", search.trim());
    const res = await fetch(`/api/school/comms/conversations?${params.toString()}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      conversations: CommsConversationDTO[];
      settings: TenantCommsSettingsDTO;
    };
    const list = (data.conversations ?? []).map((c) => {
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
    });
    setConversations(list);
    if (data.settings) setSettings(data.settings);

    // Quietly warm 48h cache for up to 6 recent active conversations for 0ms room switching
    const cutoff = Date.now() - WEB_CHAT_CACHE_WINDOW_MS;
    const targets = list
      .filter((c) => {
        if (prefetchedRoomsRef.current.has(c.id)) return false;
        if (readWebCachedRoom(currentUserId, c.id)?.messages.length) return false;
        const ts = c.lastMessageAt ? Date.parse(c.lastMessageAt) : 0;
        return ts >= cutoff;
      })
      .slice(0, 6);
    if (targets.length > 0) {
      void (async () => {
        for (let i = 0; i < targets.length; i += 2) {
          await Promise.all(
            targets.slice(i, i + 2).map(async (conv) => {
              prefetchedRoomsRef.current.add(conv.id);
              try {
                const r = await fetch(
                  `/api/school/comms/conversations/${conv.id}/messages?limit=60`,
                );
                if (!r.ok) return;
                const d = (await r.json()) as {
                  messages?: CommsMessageDTO[];
                  nextCursor?: string | null;
                };
                const sorted = (d.messages ?? []).sort((a, b) =>
                  a.createdAt.localeCompare(b.createdAt),
                );
                writeWebCachedRoom(currentUserId, conv.id, sorted, {
                  hasMoreOlder: Boolean(d.nextCursor),
                  oldestCursor: d.nextCursor ?? sorted[0]?.createdAt ?? null,
                });
              } catch {
                // Silent prefetch failure
              }
            }),
          );
        }
      })();
    }
  }, [currentUserId, filter, search]);

  const loadContacts = useCallback(async () => {
    const qs = contactSearch.trim() ? `?search=${encodeURIComponent(contactSearch.trim())}` : "";
    const res = await fetch(`/api/school/comms/contacts${qs}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      contacts: Array<{ userId: string; name: string; role: string; subtitle: string }>;
    };
    setContacts(data.contacts ?? []);
  }, [contactSearch]);

  useEffect(() => {
    if (showNewChatModal) void loadContacts();
  }, [showNewChatModal, loadContacts]);

  const handleStartDirectChat = async (targetUserId: string) => {
    const res = await fetch("/api/school/comms/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "DM", targetUserId }),
    });
    const data = (await res.json()) as { roomId?: string; error?: { message?: string } };
    if (!res.ok || !data.roomId) {
      setNotice(data.error?.message || "Could not start conversation.");
      return;
    }
    setShowNewChatModal(false);
    await loadConversations();
    setSelectedRoomId(data.roomId);
  };

  const messagesCacheRef = useRef<Map<string, CommsMessageDTO[]>>(new Map());
  const selectedRoomIdRef = useRef<string | null>(null);
  selectedRoomIdRef.current = selectedRoomId;

  const bumpConvInMemory = useCallback((roomId: string, preview: string, createdAt: string, incUnread: boolean) => {
    setConversations((prev) => {
      const idx = prev.findIndex((c) => c.id === roomId);
      if (idx < 0) return prev;
      const target = prev[idx]!;
      const updated: CommsConversationDTO = {
        ...target,
        lastMessageAt: createdAt,
        lastMessagePreview: preview,
        unreadCount: incUnread ? target.unreadCount + 1 : 0,
      };
      return [updated, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  }, []);

  const loadCalls = useCallback(async () => {
    const res = await fetch(isAdmin ? "/api/school/comms/oversight" : "/api/school/comms/calls");
    if (!res.ok) return;
    const data = (await res.json()) as { calls: CommsCallLogDTO[] };
    setCallLogs(data.calls ?? []);
  }, [isAdmin]);

  const { socketRef, status: socketStatus, joinRoom, leaveRoom, emitTyping, emitReceipt } =
    useCommsSocket({
      surface: "school",
      onMessageNew: ({ roomId, message }) => {
        const prevList = messagesCacheRef.current.get(roomId) ?? [];
        const byId = new Map(prevList.map((m) => [m.id, m]));
        let matchedPrev: CommsMessageDTO | undefined = byId.get(message.id);
        for (const m of prevList) {
          if (message.clientTempId && m.clientTempId === message.clientTempId && m.id !== message.id) {
            if (!matchedPrev) matchedPrev = m;
            byId.delete(m.id);
          }
        }
        const preservedAttachment =
          message.attachment && message.attachment.downloadUrl?.trim()
            ? message.attachment
            : matchedPrev?.attachment &&
                matchedPrev.attachment.downloadUrl?.trim() &&
                (!message.attachmentId ||
                  message.attachmentId === matchedPrev.attachmentId ||
                  message.attachmentId === matchedPrev.attachment.id)
              ? matchedPrev.attachment
              : message.attachment ?? null;
        byId.set(message.id, { ...message, attachment: preservedAttachment });
        const merged = Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        messagesCacheRef.current.set(roomId, merged);
        writeWebCachedRoom(currentUserId, roomId, merged);

        if (message.attachmentId && !preservedAttachment?.downloadUrl?.trim()) {
          const retryKey = `${message.id}:${message.attachmentId}`;
          if (!missingAttRetryRef.current.has(retryKey)) {
            missingAttRetryRef.current.add(retryKey);
            window.setTimeout(() => missingAttRetryRef.current.delete(retryKey), 15_000);
            if (roomId === selectedRoomIdRef.current) {
              window.setTimeout(() => {
                if (selectedRoomIdRef.current === roomId) {
                  void loadMessagesRef.current?.(roomId);
                }
              }, 350);
            }
          }
        }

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
            setConversations((prev) =>
              prev.map((c) =>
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
              ),
            );
          } else if (metaStatus === "ENDED") {
            setConversations((prev) =>
              prev.map((c) => (c.id === roomId ? { ...c, activeCall: null } : c)),
            );
            if (activeCallRef.current?.isGroup && activeCallRef.current.roomId === roomId) {
              setNotice("Group call ended by the teacher.");
              cleanupCall();
            }
          }
        }

        const previewText =
          message.messageType === "AUDIO"
            ? "Voice message"
            : message.messageType === "IMAGE"
              ? "Photo"
              : message.body.slice(0, 120);
        if (roomId === selectedRoomIdRef.current) {
          setMessages(merged);
          if (message.senderId !== currentUserId) {
            setTypingUsers((prev) => {
              if (!prev[message.senderId]) return prev;
              const next = { ...prev };
              delete next[message.senderId];
              return next;
            });
            emitReceipt(roomId, [message.id], "READ");
          }
          setTimeout(() => endRef.current?.scrollIntoView({ behavior: "auto" }), 16);
        } else if (message.senderId !== currentUserId && message.messageType !== "CALL_EVENT") {
          // Confirm delivery immediately so sender's tick upgrades to double (✓✓)
          emitReceipt(roomId, [message.id], "DELIVERED");
          // Soft chime + floating in-app notification popup + OS notification if tab is hidden
          try {
            const Ctx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              if (ctx.state === "suspended") void ctx.resume().catch(() => {});
              const ping = (freq: number, offset: number, dur: number) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.setValueAtTime(freq, ctx.currentTime + offset);
                gain.gain.setValueAtTime(0.001, ctx.currentTime + offset);
                gain.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + offset + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + dur);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + offset);
                osc.stop(ctx.currentTime + offset + dur + 0.02);
              };
              ping(587.33, 0, 0.16);
              ping(880.0, 0.11, 0.22);
              window.setTimeout(() => void ctx.close().catch(() => {}), 600);
            }
          } catch {
            // Ignore autoplay restriction
          }
          setMsgPopup({
            id: message.id,
            roomId,
            senderName: message.senderName || "New message",
            preview: previewText,
          });
          if (
            typeof document !== "undefined" &&
            document.hidden &&
            typeof Notification !== "undefined" &&
            Notification.permission === "granted"
          ) {
            try {
              new Notification(message.senderName || "New message", { body: previewText });
            } catch {
              // Ignore
            }
          }
        }
        bumpConvInMemory(roomId, previewText, message.createdAt, roomId !== selectedRoomIdRef.current && message.senderId !== currentUserId);
      },
      onMessageUpdated: ({ roomId, message }) => {
        const cached = messagesCacheRef.current.get(roomId) ?? readWebCachedRoom(currentUserId, roomId)?.messages;
        if (cached) {
          const next = cached.map((m) =>
            m.id === message.id
              ? { ...m, body: message.body, editedAt: message.editedAt, updatedAt: message.updatedAt }
              : m,
          );
          messagesCacheRef.current.set(roomId, next);
          writeWebCachedRoom(currentUserId, roomId, next);
          if (roomId === selectedRoomIdRef.current) setMessages(next);
          return;
        }
        if (roomId === selectedRoomIdRef.current) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === message.id
                ? { ...m, body: message.body, editedAt: message.editedAt, updatedAt: message.updatedAt }
                : m,
            ),
          );
        }
      },
      onMessageDeleted: ({ roomId, messageId }) => {
        const deletedAt = new Date().toISOString();
        const patchDeleted = (list: CommsMessageDTO[]) =>
          list.map((m) =>
            m.id === messageId
              ? { ...m, body: "This message was deleted.", deletedAt }
              : m,
          );
        const cached = messagesCacheRef.current.get(roomId) ?? readWebCachedRoom(currentUserId, roomId)?.messages;
        if (cached) {
          const next = patchDeleted(cached);
          messagesCacheRef.current.set(roomId, next);
          writeWebCachedRoom(currentUserId, roomId, next);
          if (roomId === selectedRoomIdRef.current) setMessages(next);
          return;
        }
        if (roomId === selectedRoomIdRef.current) {
          setMessages((prev) => patchDeleted(prev));
        }
      },
      onReaction: ({ roomId, messageId, userId, emoji, added }) => {
        const applyReaction = (list: CommsMessageDTO[]) =>
          list.map((m) => {
            if (m.id !== messageId) return m;
            const next = [...m.reactions];
            const idx = next.findIndex((r) => r.emoji === emoji);
            if (added) {
              if (idx >= 0) {
                const existing = next[idx]!;
                if (!existing.userIds.includes(userId)) {
                  next[idx] = {
                    ...existing,
                    count: existing.count + 1,
                    userIds: [...existing.userIds, userId],
                    reactedByMe: existing.reactedByMe || userId === currentUserId,
                  };
                }
              } else {
                next.push({
                  emoji,
                  count: 1,
                  reactedByMe: userId === currentUserId,
                  userIds: [userId],
                });
              }
            } else if (idx >= 0) {
              const filteredIds = next[idx]!.userIds.filter((id) => id !== userId);
              if (filteredIds.length === 0) next.splice(idx, 1);
              else {
                next[idx] = {
                  ...next[idx]!,
                  count: filteredIds.length,
                  userIds: filteredIds,
                  reactedByMe: filteredIds.includes(currentUserId),
                };
              }
            }
            return { ...m, reactions: next };
          });
        const cached = messagesCacheRef.current.get(roomId) ?? readWebCachedRoom(currentUserId, roomId)?.messages;
        if (cached) {
          const next = applyReaction(cached);
          messagesCacheRef.current.set(roomId, next);
          writeWebCachedRoom(currentUserId, roomId, next);
          if (roomId === selectedRoomIdRef.current) setMessages(next);
          return;
        }
        if (roomId === selectedRoomIdRef.current) {
          setMessages((prev) => applyReaction(prev));
        }
      },
      onPresence: ({ userId, status, lastSeenAt }) => {
        presenceMapRef.current.set(userId, { status, lastSeenAt });
        setConversations((prev) =>
          prev.map((c) =>
            c.otherParticipant?.userId === userId
              ? {
                  ...c,
                  otherParticipant: { ...c.otherParticipant, presence: status, lastSeenAt },
                }
              : c,
          ),
        );
      },
      onReceipt: ({ roomId, userId, messageIds, status }) => {
        const rank = (s: string) => (s === "READ" ? 3 : s === "DELIVERED" ? 2 : 1);
        const upgrade = (cur: CommsMessageDTO["receiptStatus"]): CommsMessageDTO["receiptStatus"] =>
          rank(status) >= rank(cur) ? status : cur;
        if (status === "READ" && userId === currentUserId) {
          // Sync unread badge cleared when read from another device (e.g. mobile)
          setConversations((prev) =>
            prev.map((c) => (c.id === roomId ? { ...c, unreadCount: 0 } : c)),
          );
        }
        const cached = messagesCacheRef.current.get(roomId);
        if (cached) {
          const updated = cached.map((m) =>
            messageIds.includes(m.id) ? { ...m, receiptStatus: upgrade(m.receiptStatus) } : m,
          );
          messagesCacheRef.current.set(roomId, updated);
          writeWebCachedRoom(currentUserId, roomId, updated);
          if (roomId === selectedRoomIdRef.current) setMessages(updated);
        } else if (roomId === selectedRoomIdRef.current) {
          setMessages((cur) =>
            cur.map((m) =>
              messageIds.includes(m.id) ? { ...m, receiptStatus: upgrade(m.receiptStatus) } : m,
            ),
          );
        }
      },
      onTyping: ({ roomId, userId, userName, isTyping }) => {
        if (roomId !== selectedRoomIdRef.current || userId === currentUserId) return;
        const prevTimer = typingExpireRef.current.get(userId);
        if (prevTimer) {
          clearTimeout(prevTimer);
          typingExpireRef.current.delete(userId);
        }
        if (isTyping) {
          setTypingUsers((prev) => ({ ...prev, [userId]: userName }));
          typingExpireRef.current.set(
            userId,
            setTimeout(() => {
              typingExpireRef.current.delete(userId);
              setTypingUsers((prev) => {
                if (!prev[userId]) return prev;
                const next = { ...prev };
                delete next[userId];
                return next;
              });
            }, 5000),
          );
        } else {
          setTypingUsers((prev) => {
            const next = { ...prev };
            delete next[userId];
            return next;
          });
        }
      },
      onRoomLocked: ({ roomId, isLocked }) => {
        setConversations((prev) => prev.map((c) => (c.id === roomId ? { ...c, isLocked } : c)));
      },
      onIncomingCall: (payload) => {
        if (cancelledCallIdsRef.current.has(payload.callId)) return;
        setIncomingCall(payload);
        socketRef.current?.emit("call:ringing", { callId: payload.callId, roomId: payload.roomId });
      },
      onCallAccepted: ({ callId }) => {
        if (cancelledCallIdsRef.current.has(callId)) return;
        if (activeCallRef.current?.callId !== callId) {
          earlyAcceptedCallIdsRef.current.add(callId);
          window.setTimeout(() => earlyAcceptedCallIdsRef.current.delete(callId), 30_000);
          return;
        }
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, phase: "CONNECTED" } : prev,
        );
      },
      onCallMissed: ({ callId, roomId, callerUserId }) => {
        markCancelledCall(callId);
        if (acceptingCallIdRef.current === callId) acceptingCallIdRef.current = null;
        const inc = incomingCallRef.current;
        if (inc?.callId === callId) setIncomingCall(null);
        if (activeCallRef.current?.callId === callId) cleanupCall();
        if (callerUserId === currentUserId) return;
        const callerName = inc?.caller.name || "Missed call";
        const label = inc?.callType === "VIDEO" ? "Missed Video Call" : "Missed Audio Call";
        setMsgPopup({
          id: `missed:${callId}`,
          roomId,
          senderName: callerName,
          preview: label,
        });
        bumpConvInMemory(
          roomId,
          label,
          new Date().toISOString(),
          roomId !== selectedRoomIdRef.current,
        );
      },
      onCallEnded: ({ callId, roomId }) => {
        markCancelledCall(callId);
        if (acceptingCallIdRef.current === callId) acceptingCallIdRef.current = null;
        if (incomingCallRef.current?.callId === callId) setIncomingCall(null);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === roomId && c.activeCall?.callId === callId ? { ...c, activeCall: null } : c,
          ),
        );
        if (activeCallRef.current?.callId === callId) cleanupCall();
      },
      onCallDeclined: ({ callId }) => {
        if (activeCallRef.current?.callId === callId) {
          setNotice("Call declined.");
          cleanupCall();
        }
      },
    });

  const loadMessages = useCallback(
    async (roomId: string) => {
      activeFetchAbortRef.current?.abort();
      const controller = new AbortController();
      activeFetchAbortRef.current = controller;

      // 0ms instant render from memory or 48h localStorage cache + delta ?after= sync
      let memCached = messagesCacheRef.current.get(roomId);
      const diskCached = readWebCachedRoom(currentUserId, roomId);
      if ((!memCached || memCached.length === 0) && diskCached?.messages.length) {
        memCached = diskCached.messages;
        messagesCacheRef.current.set(roomId, memCached);
      }

      if (memCached && memCached.length > 0 && selectedRoomIdRef.current === roomId) {
        setMessages(memCached);
        setMessagesLoading(false);
        setHasMoreOlder(diskCached?.hasMoreOlder ?? true);
      } else if (selectedRoomIdRef.current === roomId) {
        setMessages([]);
        setMessagesLoading(true);
      }

      const last = memCached && memCached.length > 0 ? memCached[memCached.length - 1] : undefined;
      const hasPendingReceipts = memCached
        ? memCached
            .slice(-25)
            .some(
              (m) =>
                m.senderId === currentUserId &&
                m.messageType !== "CALL_EVENT" &&
                m.receiptStatus !== "READ",
            )
        : false;
      const qs =
        last && !hasPendingReceipts
          ? `limit=100&after=${encodeURIComponent(last.createdAt)}`
          : "limit=60";
      try {
        const res = await fetch(
          `/api/school/comms/conversations/${roomId}/messages?${qs}`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          messages: CommsMessageDTO[];
          nextCursor?: string | null;
        };
        const incoming = data.messages ?? [];
        const byId = new Map<string, CommsMessageDTO>();
        const byTemp = new Map<string, string>();
        for (const m of memCached ?? []) {
          byId.set(m.id, m);
          if (m.clientTempId) byTemp.set(m.clientTempId, m.id);
        }
        for (const m of incoming) {
          if (m.clientTempId && byTemp.has(m.clientTempId)) {
            const old = byTemp.get(m.clientTempId)!;
            if (old !== m.id) byId.delete(old);
          }
          byId.set(m.id, m);
        }
        const merged = Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        messagesCacheRef.current.set(roomId, merged);
        writeWebCachedRoom(currentUserId, roomId, merged, {
          hasMoreOlder: last ? Boolean(diskCached?.hasMoreOlder ?? true) : Boolean(data.nextCursor),
          oldestCursor: merged[0]?.createdAt ?? data.nextCursor ?? null,
        });
        if (selectedRoomIdRef.current === roomId) {
          setMessages(merged);
          if (!last) setHasMoreOlder(Boolean(data.nextCursor));
          snapWebToBottom();
        }
        // Mark unread incoming messages as READ immediately & broadcast to user's other devices (mobile!)
        const unreadIncomingIds = merged
          .filter((m) => m.senderId !== currentUserId && m.receiptStatus !== "READ")
          .map((m) => m.id);
        if (unreadIncomingIds.length > 0) {
          if (socketRef.current?.connected) {
            socketRef.current.emit("receipt:read", { roomId, messageIds: unreadIncomingIds });
          } else {
            void fetch(`/api/school/comms/conversations/${roomId}/receipts`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: "READ", messageIds: unreadIncomingIds }),
            }).catch(() => {});
          }
          setConversations((prev) =>
            prev.map((c) => (c.id === roomId ? { ...c, unreadCount: 0 } : c)),
          );
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
      } finally {
        if (selectedRoomIdRef.current === roomId && activeFetchAbortRef.current === controller) {
          setMessagesLoading(false);
        }
      }
    },
    [currentUserId, snapWebToBottom, socketRef],
  );
  loadMessagesRef.current = loadMessages;

  const handleLoadOlderMessages = useCallback(async () => {
    const roomId = selectedRoomIdRef.current;
    if (!roomId || loadingOlder || messages.length === 0) return;
    const oldest = messages[0]?.createdAt;
    if (!oldest) {
      setHasMoreOlder(false);
      return;
    }
    setLoadingOlder(true);
    const scroller = scrollContainerRef.current;
    const prevScrollHeight = scroller?.scrollHeight ?? 0;
    const prevScrollTop = scroller?.scrollTop ?? 0;
    try {
      const res = await fetch(
        `/api/school/comms/conversations/${roomId}/messages?limit=40&before=${encodeURIComponent(oldest)}`,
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
      const byId = new Map<string, CommsMessageDTO>();
      for (const m of [...older, ...messages]) byId.set(m.id, m);
      const merged = Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      messagesCacheRef.current.set(roomId, merged);
      setMessages(merged);
      setHasMoreOlder(Boolean(data.nextCursor));
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          const delta = scrollContainerRef.current.scrollHeight - prevScrollHeight;
          scrollContainerRef.current.scrollTop = prevScrollTop + delta;
        }
      });
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, messages]);

  const handleSelectRoom = useCallback(
    (roomId: string) => {
      setThemePickerOpen(false);
      setRoomMenuOpen(false);
      const cached = messagesCacheRef.current.get(roomId) ?? readWebCachedRoom(currentUserId, roomId)?.messages;
      if (cached && cached.length > 0) {
        setMessages(cached);
        setMessagesLoading(false);
      } else {
        setMessages([]);
        setMessagesLoading(true);
      }
      setSelectedRoomId(roomId);
      snapWebToBottom();
    },
    [currentUserId, snapWebToBottom],
  );

  // Sync deep-link ?roomId= query param symmetrically across SaaS Web, Parent & Teacher apps
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!urlRoomInitializedRef.current) {
      urlRoomInitializedRef.current = true;
      const urlRoomId = new URLSearchParams(window.location.search).get("roomId")?.trim();
      if (urlRoomId && selectedRoomIdRef.current !== urlRoomId) {
        handleSelectRoom(urlRoomId);
      }
      return;
    }
    const url = new URL(window.location.href);
    const curParam = url.searchParams.get("roomId");
    if (selectedRoomId && curParam !== selectedRoomId) {
      url.searchParams.set("roomId", selectedRoomId);
      window.history.replaceState(window.history.state, "", url.toString());
    } else if (!selectedRoomId && curParam) {
      url.searchParams.delete("roomId");
      window.history.replaceState(window.history.state, "", url.toString());
    }
  }, [selectedRoomId, handleSelectRoom]);

  const handleDeleteConversation = useCallback(
    async (conv: CommsConversationDTO, mode: "me" | "clear" | "everyone") => {
      setDeleteBusy(true);
      try {
        const res = await fetch(`/api/school/comms/conversations/${conv.id}?mode=${mode}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => null)) as {
            error?: { message?: string };
          } | null;
          setNotice(errData?.error?.message || "Action not permitted.");
          return;
        }
        messagesCacheRef.current.delete(conv.id);
        deleteWebCachedRoom(currentUserId, conv.id);
        if (mode === "clear") {
          if (selectedRoomIdRef.current === conv.id) {
            setMessages([]);
            setHasMoreOlder(false);
          }
          setConversations((prev) =>
            prev.map((c) =>
              c.id === conv.id ? { ...c, lastMessagePreview: "Chat cleared", unreadCount: 0 } : c,
            ),
          );
          setNotice("Chat messages cleared.");
        } else {
          setConversations((prev) => prev.filter((c) => c.id !== conv.id));
          if (selectedRoomIdRef.current === conv.id) {
            activeFetchAbortRef.current?.abort();
            setSelectedRoomId(null);
            setMessages([]);
          }
          setNotice(
            mode === "everyone"
              ? "Conversation deleted for everyone."
              : "Conversation removed from your inbox.",
          );
        }
        setDeleteTargetConv(null);
      } catch {
        setNotice("Network error. Please retry.");
      } finally {
        setDeleteBusy(false);
      }
    },
    [currentUserId],
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (panelView === "calls") void loadCalls();
  }, [panelView, loadCalls]);

  useEffect(() => {
    if (!selectedRoomId) return;
    setGroupMembersOpen(false);
    setGroupMemberSearch("");
    setGroupParticipants([]);
    joinRoom(selectedRoomId);
    void loadMessages(selectedRoomId);
    const activeConv = conversations.find((c) => c.id === selectedRoomId);
    if (activeConv && (activeConv.type === "GROUP" || activeConv.type === "CLASS")) {
      void loadGroupParticipants(selectedRoomId);
    }
    return () => {
      activeFetchAbortRef.current?.abort();
      leaveRoom(selectedRoomId);
      setTypingUsers({});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRoomId, joinRoom, leaveRoom, loadMessages, loadGroupParticipants]);

  const handleStartCall = async (callType: "AUDIO" | "VIDEO") => {
    if (!selectedRoom) return;
    unlockBrowserAudioGesture();
    const isGroupRoom = selectedRoom.type === "GROUP" || selectedRoom.type === "CLASS";
    // Group / Class (P2C) calls: only TEACHER can initiate; session created via REST + bridged ring
    if (isGroupRoom) {
      if (currentUserRole.toUpperCase() !== "TEACHER") {
        setNotice("Only teachers can initiate calls in group or class conversations.");
        return;
      }
      if (acceptingCallIdRef.current === `start:${selectedRoom.id}`) return;
      acceptingCallIdRef.current = `start:${selectedRoom.id}`;
      try {
        const res = await fetch("/api/school/comms/calls/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
          setNotice(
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
          startedByName: "Teacher",
          startedAt: new Date().toISOString(),
        };
        setConversations((prev) =>
          prev.map((c) => (c.id === selectedRoom.id ? { ...c, activeCall: activeMeta } : c)),
        );
        const nextCall: ActiveCallUiState = {
          callId: resolvedCallId,
          roomId: selectedRoom.id,
          roomTitle: selectedRoom.title,
          peerName: selectedRoom.title,
          peerRole: selectedRoom.type === "CLASS" ? "CLASS" : "GROUP",
          callType,
          direction: "OUTGOING",
          phase: "CONNECTED",
          rtcProvider: "REALTIMEKIT",
          meetingId: data.meetingId,
          authToken: data.authToken,
          startedAtMs: Date.now(),
          isGroup: true,
          startedByCurrentUser: true,
        };
        activeCallRef.current = nextCall;
        setActiveCall(nextCall);
      } catch {
        setNotice("Unable to reach call server.");
      } finally {
        if (acceptingCallIdRef.current === `start:${selectedRoom.id}`) {
          acceptingCallIdRef.current = null;
        }
      }
      return;
    }

    const targetId = selectedRoom.otherParticipant?.userId;
    if (!targetId || !socketRef.current) {
      setNotice("Open a direct or class/group conversation to place a call.");
      return;
    }
    socketRef.current.emit(
      "call:initiate",
      { roomId: selectedRoom.id, callType, targetUserIds: [targetId], scope: "DM" },
      (res) => {
        const provider = res.data?.rtcProvider ?? "WEBRTC";
        const requiresRtkTokens = provider === "REALTIMEKIT";
        if (
          !res.ok ||
          !res.data ||
          (requiresRtkTokens && (!res.data.authToken || !res.data.meetingId))
        ) {
          setNotice(res.error || "Could not start call.");
          return;
        }
        const alreadyAccepted = earlyAcceptedCallIdsRef.current.delete(res.data.callId);
        const nextCall: ActiveCallUiState = {
          callId: res.data.callId,
          roomId: selectedRoom.id,
          roomTitle: selectedRoom.title,
          peerName: selectedRoom.otherParticipant?.name || selectedRoom.title,
          peerRole: selectedRoom.otherParticipant?.role || "MEMBER",
          peerUserId: targetId,
          callType,
          direction: "OUTGOING",
          phase: alreadyAccepted ? "CONNECTED" : "RINGING",
          rtcProvider: provider,
          meetingId: res.data.meetingId || "",
          authToken: res.data.authToken || "",
          iceServers: res.data.iceServers,
          startedAtMs: Date.now(),
          isGroup: false,
          startedByCurrentUser: true,
        };
        activeCallRef.current = nextCall;
        setActiveCall(nextCall);
      },
    );
  };

  const handleJoinGroupCall = async (room: CommsConversationDTO) => {
    unlockBrowserAudioGesture();
    try {
      const callType = room.activeCall?.callType ?? "VIDEO";
      const res = await fetch("/api/school/comms/calls/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          callType,
          action: "JOIN",
          ...(room.activeCall?.callId ? { callId: room.activeCall.callId } : {}),
          ...(room.activeCall?.meetingId ? { meetingId: room.activeCall.meetingId } : {}),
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
        setNotice(
          data.message ||
            (typeof data.error === "string" ? data.error : data.error?.message) ||
            `Could not join group call (HTTP ${res.status}).`,
        );
        return;
      }
      const nextCall: ActiveCallUiState = {
        callId: data.callId || room.activeCall?.callId || `group:${room.id}`,
        roomId: room.id,
        roomTitle: room.title,
        peerName: room.title,
        peerRole: room.type === "CLASS" ? "CLASS" : "GROUP",
        callType,
        direction: "INCOMING",
        phase: "CONNECTED",
        rtcProvider: "REALTIMEKIT",
        meetingId: data.meetingId,
        authToken: data.authToken,
        startedAtMs: Date.now(),
        isGroup: true,
        startedByCurrentUser: room.activeCall?.startedByUserId === currentUserId,
      };
      activeCallRef.current = nextCall;
      setActiveCall(nextCall);
    } catch {
      setNotice("Unable to connect to live group call.");
    }
  };

  const handleAcceptIncoming = async () => {
    if (!incomingCall || !socketRef.current) return;
    const payload = incomingCall;
    unlockBrowserAudioGesture();
    if (
      cancelledCallIdsRef.current.has(payload.callId) ||
      acceptingCallIdRef.current === payload.callId ||
      activeCallRef.current?.callId === payload.callId
    ) {
      return;
    }
    const isGroup = payload.scope === "GROUP" || payload.scope === "CLASS";
    const incomingProvider = payload.rtcProvider ?? (isGroup ? "REALTIMEKIT" : "WEBRTC");
    acceptingCallIdRef.current = payload.callId;
    setIncomingCall(null);
    const provisionalCall: ActiveCallUiState = {
      callId: payload.callId,
      roomId: payload.roomId,
      roomTitle: payload.roomTitle,
      peerName: isGroup ? payload.roomTitle : payload.caller.name,
      peerRole: isGroup ? payload.scope : payload.caller.role,
      peerUserId: isGroup ? undefined : payload.caller.userId,
      callType: payload.callType,
      direction: "INCOMING",
      phase: "CONNECTING",
      rtcProvider: incomingProvider,
      meetingId: payload.meetingId || "",
      authToken: payload.authToken || "",
      iceServers: payload.iceServers,
      startedAtMs: Date.now(),
      isGroup,
      startedByCurrentUser: false,
    };
    activeCallRef.current = provisionalCall;
    setActiveCall(provisionalCall);
    socketRef.current.emit(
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
          setNotice(res.error || "Call is no longer available.");
          cleanupCall();
          return;
        }
        const resolvedProvider = res.data.rtcProvider ?? incomingProvider;
        const meetingId = res.data.meetingId || payload.meetingId || "";
        const authToken = res.data.authToken || payload.authToken || "";
        if (resolvedProvider === "REALTIMEKIT" && (!meetingId || !authToken)) {
          setNotice("Call session token missing for incoming group call.");
          cleanupCall();
          return;
        }
        const nextCall: ActiveCallUiState = {
          callId: payload.callId,
          roomId: payload.roomId,
          roomTitle: payload.roomTitle,
          peerName: isGroup ? payload.roomTitle : payload.caller.name,
          peerRole: isGroup ? payload.scope : payload.caller.role,
          peerUserId: isGroup ? undefined : payload.caller.userId,
          callType: payload.callType,
          direction: "INCOMING",
          phase: "CONNECTED",
          rtcProvider: resolvedProvider,
          meetingId,
          authToken,
          iceServers: res.data.iceServers ?? payload.iceServers,
          startedAtMs: provisionalCall.startedAtMs,
          isGroup,
          startedByCurrentUser: false,
        };
        activeCallRef.current = nextCall;
        setActiveCall(nextCall);
      },
    );
  };

  const handleSendMessage = async (opts?: {
    attachmentId?: string;
    attachmentSummary?: CommsMessageDTO["attachment"];
    messageType?: CommsMessageDTO["messageType"];
    bodyOverride?: string;
  }) => {
    if (!selectedRoomId) return;
    const body = (opts?.bodyOverride ?? draft).trim();
    if (!body && !opts?.attachmentId) return;
    const clientTempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
    const mentions =
      (opts?.messageType ?? "TEXT") === "TEXT" && groupParticipants.length > 0
        ? extractMentionedUsernames(
            body,
            new Set(
              groupParticipants
                .map((p) => (p.username || "").toLowerCase())
                .filter(Boolean),
            ),
          )
        : [];
    const metadata = mentions.length > 0 ? { mentions } : null;
    const optimistic: CommsMessageDTO = {
      id: clientTempId,
      roomId: selectedRoomId,
      schoolId: "local",
      senderId: currentUserId,
      senderName: "You",
      senderRole: currentUserRole,
      messageType: opts?.messageType ?? "TEXT",
      body,
      clientTempId,
      replyToMessageId: replyTo?.id ?? null,
      replyToSnippet: replyTo?.body.slice(0, 120) ?? null,
      attachmentId: opts?.attachmentId ?? null,
      attachment: opts?.attachmentSummary ?? null,
      metadata,
      reactions: [],
      receiptStatus: "SENT",
      deliveredCount: 0,
      readCount: 0,
      editedAt: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Instant 0ms optimistic render
    const nextOptimistic = [...(messagesCacheRef.current.get(selectedRoomId) ?? messages), optimistic];
    messagesCacheRef.current.set(selectedRoomId, nextOptimistic);
    setMessages(nextOptimistic);
    setDraft("");
    setReplyTo(null);
    bumpConvInMemory(selectedRoomId, body.slice(0, 120), nowIso, false);
    emitTyping(selectedRoomId, false);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "auto" }), 10);

    const applyServerConfirm = (serverMsg: CommsMessageDTO) => {
      const mergedMsg: CommsMessageDTO = {
        ...serverMsg,
        attachment: serverMsg.attachment ?? opts?.attachmentSummary ?? null,
      };
      const list = (messagesCacheRef.current.get(selectedRoomId) ?? []).map((m) =>
        m.clientTempId === clientTempId ? mergedMsg : m,
      );
      messagesCacheRef.current.set(selectedRoomId, list);
      writeWebCachedRoom(currentUserId, selectedRoomId, list);
      if (selectedRoomIdRef.current === selectedRoomId) setMessages(list);
    };

    if (socketStatus === "connected" && socketRef.current) {
      socketRef.current.emit(
        "message:send",
        {
          roomId: selectedRoomId,
          body,
          messageType: opts?.messageType ?? "TEXT",
          clientTempId,
          replyToMessageId: optimistic.replyToMessageId,
          replyToSnippet: optimistic.replyToSnippet,
          attachmentId: opts?.attachmentId ?? null,
          metadata,
        },
        (res) => {
          if (!res.ok) {
            setNotice(res.error || "Failed to send message.");
            return;
          }
          if (res.data?.message) {
            applyServerConfirm(res.data.message);
          }
        },
      );
    } else {
      const res = await fetch(`/api/school/comms/conversations/${selectedRoomId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body,
          messageType: opts?.messageType ?? "TEXT",
          clientTempId,
          replyToMessageId: optimistic.replyToMessageId,
          replyToSnippet: optimistic.replyToSnippet,
          attachmentId: opts?.attachmentId ?? null,
          metadata,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { message?: CommsMessageDTO };
        if (data.message) {
          applyServerConfirm(data.message);
        }
      } else {
        setNotice("Could not send message. Please retry.");
      }
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!selectedRoomId) return;
    setShowAttachSheet(false);

    // 1. Instant client-side size (100 MB), extension, double-extension & magic-byte check
    const metaCheck = validateCommsFileClientMeta({
      fileName: file.name,
      sizeBytes: file.size,
      maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
    });
    if (!metaCheck.ok) {
      setNotice(metaCheck.error);
      return;
    }

    const clientScan = await inspectUploadFileClient(file, {
      allowedExtensions: CHAT_ALLOWED_ATTACHMENT_EXTENSIONS,
      maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
    });
    if (!clientScan.ok) {
      setNotice(clientScan.error);
      return;
    }

    const resolvedMime = file.type || guessCommsMimeType(file.name);
    setUploading(true);
    setUploadProgressPct(0);
    setNotice(null);

    try {
      type UploadDonePayload = {
        success?: boolean;
        messageType?: CommsMessageDTO["messageType"];
        attachment?: {
          id: string;
          fileName: string;
          mimeType?: string;
          fileSizeBytes?: number;
          storageProvider?: string;
          downloadUrl?: string;
        };
        error?: { message?: string };
      };

      let data: UploadDonePayload | null = null;
      let usedDirectR2 = false;

      // 2. Try direct-to-R2 presigned PUT (supports full 100 MB without hitting serverless body caps)
      try {
        const presignRes = await fetch("/api/school/comms/uploads/presign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: resolvedMime,
            sizeBytes: file.size,
          }),
        });
        const presign = (await presignRes.json()) as {
          directUpload?: boolean;
          uploadUrl?: string;
          headers?: Record<string, string>;
          ticket?: string;
          error?: { message?: string };
        };
        if (!presignRes.ok) {
          setNotice(presign.error?.message || `Upload rejected (${presignRes.status}).`);
          return;
        }
        if (presign.directUpload && presign.uploadUrl && presign.ticket) {
          const putStatus = await new Promise<number>((resolve) => {
            const xhr = new XMLHttpRequest();
            xhr.open("PUT", presign.uploadUrl!, true);
            const hdrs = presign.headers ?? { "Content-Type": resolvedMime };
            for (const [k, v] of Object.entries(hdrs)) {
              xhr.setRequestHeader(k, v);
            }
            xhr.upload.onprogress = (ev) => {
              if (ev.lengthComputable && ev.total > 0) {
                setUploadProgressPct(Math.round((ev.loaded / ev.total) * 100));
              }
            };
            xhr.onload = () => resolve(xhr.status);
            xhr.onerror = () => resolve(0);
            xhr.onabort = () => resolve(0);
            xhr.timeout = 10 * 60 * 1000;
            xhr.ontimeout = () => resolve(0);
            xhr.send(file);
          });

          if (putStatus >= 200 && putStatus < 300) {
            usedDirectR2 = true;
            const completeRes = await fetch("/api/school/comms/uploads/complete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ticket: presign.ticket }),
            });
            data = (await completeRes.json()) as UploadDonePayload;
            if (!completeRes.ok || !data.attachment) {
              setNotice(data.error?.message || "Security verification failed for uploaded file.");
              return;
            }
          } else if (putStatus === 0 && file.size > 4 * 1024 * 1024) {
            setNotice(
              `Could not upload ${formatAttachmentMb(file.size)} directly to R2. Enable CORS on your R2 bucket for large files (> 4 MB).`,
            );
            return;
          }
        }
      } catch {
        // Fall through to multipart endpoint for small files / non-R2 dev mode
      }

      if (!usedDirectR2) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/school/comms/uploads", { method: "POST", body: fd });
        data = (await res.json()) as UploadDonePayload;
        if (!res.ok || !data.attachment) {
          setNotice(data.error?.message || "Upload failed.");
          return;
        }
      }

      if (!data?.attachment) {
        setNotice("Upload failed.");
        return;
      }

      await handleSendMessage({
        attachmentId: data.attachment.id,
        attachmentSummary: {
          id: data.attachment.id,
          fileName: data.attachment.fileName,
          mimeType: data.attachment.mimeType || resolvedMime,
          fileSizeBytes: data.attachment.fileSizeBytes ?? file.size,
          storageProvider: data.attachment.storageProvider || "r2",
          downloadUrl: data.attachment.downloadUrl || "",
        },
        messageType: data.messageType ?? "DOC",
        bodyOverride: data.attachment.fileName,
      });
    } finally {
      setUploading(false);
      setUploadProgressPct(null);
    }
  };

  const toggleVoiceRecording = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const candidates = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/ogg",
        "audio/mp4",
      ];
      const chosenMime =
        typeof MediaRecorder.isTypeSupported === "function"
          ? candidates.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      const rec = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const rawMime = rec.mimeType || chosenMime || "audio/webm";
        const mimeType = (rawMime.split(";")[0] || "audio/webm").trim().toLowerCase();
        const ext = mimeType.includes("ogg")
          ? "ogg"
          : mimeType.includes("mp4") || mimeType.includes("m4a") || mimeType.includes("aac")
            ? "m4a"
            : "webm";
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size <= 0) {
          setNotice("Recording was empty. Please try again.");
          return;
        }
        const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: mimeType });
        void handleFileUpload(file);
      };
      recorderRef.current = rec;
      rec.start(250);
      setRecording(true);
    } catch (err) {
      setNotice(
        err instanceof Error && err.message
          ? `Voice recording failed: ${err.message}`
          : "Microphone permission is required to record voice notes.",
      );
    }
  };

  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastBody.trim()) return;
    const res = await fetch("/api/school/comms/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "BROADCAST",
        title: broadcastTitle.trim(),
        audienceRoles: ["TEACHER", "PARENT", "STUDENT", "DRIVER"],
        initialBody: broadcastBody.trim(),
      }),
    });
    if (res.ok) {
      setBroadcastTitle("");
      setBroadcastBody("");
      setShowBroadcastModal(false);
      await loadConversations();
      setNotice("Broadcast channel published.");
    }
  };

  const handleUpdateSettings = async (patch: Partial<TenantCommsSettingsDTO>) => {
    const res = await fetch("/api/school/comms/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as { settings: TenantCommsSettingsDTO };
      setSettings(data.settings);
      setNotice("Communication settings updated.");
    }
  };

  const handleSaveEdit = () => {
    if (!selectedRoomId || !editingMsgId || !editingBody.trim()) {
      setEditingMsgId(null);
      return;
    }
    const nextBody = editingBody.trim();
    const msgId = editingMsgId;
    setEditingMsgId(null);
    setEditingBody("");
    socketRef.current?.emit(
      "message:edit",
      { roomId: selectedRoomId, messageId: msgId, body: nextBody },
      (res) => {
        if (!res.ok) {
          setNotice(res.error || "Could not edit message.");
        }
      },
    );
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingMsg || !reportReason.trim()) return;
    const res = await fetch("/api/school/communications/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "REPORT_MESSAGE",
        messageId: reportingMsg.id,
        reason: reportReason.trim(),
      }),
    });
    if (res.ok) {
      setNotice("Message reported to school moderators.");
    } else {
      setNotice("Could not submit report.");
    }
    setReportingMsg(null);
    setReportReason("");
  };

  const typingText = Object.values(typingUsers).join(", ");
  const isSelectedGroup =
    selectedRoom?.type === "GROUP" || selectedRoom?.type === "CLASS";
  const activeMentionMatch = useMemo(
    () => (isSelectedGroup ? extractActiveMentionQuery(draft) : null),
    [draft, isSelectedGroup],
  );
  const mentionSuggestions = useMemo(() => {
    if (!activeMentionMatch || !isSelectedGroup) return [];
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
  }, [activeMentionMatch, currentUserId, groupParticipants, isSelectedGroup]);
  const filteredGroupParticipants = useMemo(() => {
    const q = groupMemberSearch.trim().toLowerCase();
    if (!q) return groupParticipants;
    return groupParticipants.filter(
      (p) =>
        p.userName.toLowerCase().includes(q) ||
        (p.username || "").toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q),
    );
  }, [groupMemberSearch, groupParticipants]);

  return (
    <div className="space-y-4">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D6DBF0] bg-white px-4 py-3 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPanelView("inbox")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              panelView === "inbox"
                ? "bg-gradient-to-r from-[#1535D9] to-[#6815F5] text-white shadow-sm"
                : "text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#CBD5E1] dark:hover:bg-[#1D183D]"
            }`}
          >
            Real-Time Chat
          </button>
          <button
            type="button"
            onClick={() => setPanelView("calls")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              panelView === "calls"
                ? "bg-gradient-to-r from-[#1535D9] to-[#6815F5] text-white shadow-sm"
                : "text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#CBD5E1] dark:hover:bg-[#1D183D]"
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            Call Logs
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setPanelView("settings")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                panelView === "settings"
                  ? "bg-gradient-to-r from-[#1535D9] to-[#6815F5] text-white shadow-sm"
                  : "text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#CBD5E1] dark:hover:bg-[#1D183D]"
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              Policy &amp; Quotas
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
              socketStatus === "connected"
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                socketStatus === "connected" ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
              }`}
            />
            {socketStatus === "connected" ? "Live" : "REST Fallback"}
          </span>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowBroadcastModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#080B63] via-[#1535D9] to-[#6815F5] px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
              Broadcast
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-200">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {panelView === "inbox" && (
        <div className="grid min-h-[620px] overflow-hidden rounded-3xl border border-[#D6DBF0] bg-white shadow-sm dark:border-[#272B4D] dark:bg-[#141731] lg:grid-cols-[340px_1fr]">
          {/* Left: Stitch-inspired Messages List */}
          <aside
            className={`flex flex-col border-b border-[#DFE3F5] dark:border-[#232746] lg:border-b-0 lg:border-r ${
              selectedRoomId ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="bg-gradient-to-br from-[#080B63] via-[#1535D9] to-[#6815F5] p-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold">Messages</h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNewChatModal(true)}
                    aria-label="Start new chat"
                    className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold hover:bg-white/30"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New
                  </button>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                    {conversations.length}
                  </span>
                </div>
              </div>
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-white/70" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search conversations"
                  className="w-full rounded-full border border-white/20 bg-white/15 py-2 pl-9 pr-3 text-xs font-medium text-white placeholder:text-white/70 focus:border-cyan-300 focus:outline-none"
                />
              </div>
              <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilter(f.key)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                      filter === f.key
                        ? "bg-white text-[#1535D9]"
                        : "bg-white/15 text-white hover:bg-white/25"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="no-scrollbar flex-1 divide-y divide-[#DFE3F5] overflow-y-auto dark:divide-[#232746]">
              {conversations.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-10 text-center">
                  <p className="text-sm font-bold text-[#08093B] dark:text-[#F3F5FF]">
                    No conversations yet
                  </p>
                  <p className="mt-1 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                    Try another filter or start a broadcast/group chat.
                  </p>
                </div>
              ) : (
                conversations.map((conv) => {
                  const active = conv.id === selectedRoomId;
                  return (
                    <div
                      key={conv.id}
                      className={`group flex w-full items-center gap-1 pr-2 transition ${
                        active
                          ? "bg-[#F0EBFE] dark:bg-[#1D183D]"
                          : "hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectRoom(conv.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left"
                      >
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-xs font-extrabold text-white">
                          {conv.title.slice(0, 2).toUpperCase()}
                          {conv.otherParticipant?.presence === "online" && (
                            <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#141731]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-bold text-[#08093B] dark:text-[#F3F5FF]">
                              {conv.title}
                            </p>
                            <span className="shrink-0 text-[10px] font-semibold text-[#76799C] dark:text-[#9EA4C8]">
                              {conv.lastMessageAt ? formatMsgTime(conv.lastMessageAt) : ""}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <p className="truncate text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                              {conv.isLocked && "🔒 "}
                              {conv.lastMessagePreview || conv.subtype || conv.type}
                            </p>
                            {conv.unreadCount > 0 && (
                              <span className="shrink-0 rounded-full bg-[#6815F5] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                {conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetConv(conv)}
                        aria-label={`Delete or clear chat with ${conv.title}`}
                        className="shrink-0 rounded-full p-1.5 text-[#76799C] opacity-0 transition hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 group-hover:opacity-100 dark:text-[#9EA4C8] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: App-themed header & composer with sky-textured themed chat canvas only */}
          <section
            className={`relative flex min-h-[540px] flex-col bg-white dark:bg-[#141731] transition-colors ${
              selectedRoomId ? "flex" : "hidden lg:flex"
            }`}
          >
            {selectedRoom ? (
              <>
                <header className="relative flex items-center justify-between gap-3 border-b border-[#DFE3F5] bg-white px-4 py-3 text-[#08093B] dark:border-[#232746] dark:bg-[#141731] dark:text-[#F3F5FF]">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedRoomId(null)}
                      className="rounded-full p-1.5 hover:bg-[#F1F5F9] dark:hover:bg-[#1E2340] lg:hidden"
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDE9FE] text-xs font-extrabold text-[#5B21B6] dark:bg-[#252B4D] dark:text-[#E2E8F0]">
                      {selectedRoom.title.slice(0, 2).toUpperCase()}
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-[#141731]" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold">{selectedRoom.title}</p>
                      {isSelectedGroup ? (
                        <button
                          type="button"
                          onClick={() => {
                            void loadGroupParticipants(selectedRoom.id);
                            setGroupMembersOpen(true);
                          }}
                          className="truncate text-[11px] font-semibold text-[#5B21B6] hover:underline dark:text-cyan-300"
                        >
                          {selectedRoom.broadcastOnly
                            ? `Broadcast Channel • ${selectedRoom.memberCount} members`
                            : `${selectedRoom.memberCount} members • View`}
                        </button>
                      ) : (
                        <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {selectedRoom.broadcastOnly
                            ? "Broadcast Channel"
                            : selectedRoom.subtype === "TRIP_CHAT"
                              ? "Active Trip • Audio Only"
                              : `${selectedRoom.memberCount} participants`}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isSelectedGroup && (
                      <button
                        type="button"
                        onClick={() => {
                          void loadGroupParticipants(selectedRoom.id);
                          setGroupMembersOpen(true);
                        }}
                        aria-label="View group members"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7FD] text-[#4D5072] hover:bg-[#EDE9FE] dark:bg-[#1A1F3B] dark:text-[#E2E8F0] dark:hover:bg-[#252B4D]"
                      >
                        <Users className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setThemePickerOpen((v) => !v)}
                      aria-label="Change chat theme"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7FD] text-[#4D5072] hover:bg-[#EDE9FE] dark:bg-[#1A1F3B] dark:text-[#E2E8F0] dark:hover:bg-[#252B4D]"
                    >
                      <Palette className="h-4 w-4" />
                    </button>
                    {selectedRoom.canAudioCall && (
                      <button
                        type="button"
                        onClick={() => void handleStartCall("AUDIO")}
                        aria-label="Start audio call"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7FD] text-[#4D5072] hover:bg-[#EDE9FE] dark:bg-[#1A1F3B] dark:text-[#E2E8F0] dark:hover:bg-[#252B4D]"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                    )}
                    {selectedRoom.canVideoCall && (
                      <button
                        type="button"
                        onClick={() => void handleStartCall("VIDEO")}
                        aria-label="Start video call"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7FD] text-[#4D5072] hover:bg-[#EDE9FE] dark:bg-[#1A1F3B] dark:text-[#E2E8F0] dark:hover:bg-[#252B4D]"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                    )}
                    {isSelectedGroup &&
                      !selectedRoom.canAudioCall &&
                      !selectedRoom.canVideoCall &&
                      !selectedRoom.activeCall && (
                        <span
                          title="Only teachers can initiate calls in group or class conversations"
                          className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#D6DBF0] bg-[#F5F7FD] px-2.5 py-1 text-[10px] font-bold text-[#4D5072] dark:border-[#272B4D] dark:bg-[#1A1F3B] dark:text-[#9EA4C8]"
                        >
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Teachers Call Only
                        </span>
                      )}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setThemePickerOpen(false);
                          setRoomMenuOpen((v) => !v);
                        }}
                        aria-label="Conversation options"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7FD] text-[#4D5072] hover:bg-[#EDE9FE] dark:bg-[#1A1F3B] dark:text-[#E2E8F0] dark:hover:bg-[#252B4D]"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                      {roomMenuOpen && (
                        <div className="absolute right-0 top-11 z-30 w-48 rounded-2xl border border-[#D6DBF0] bg-white p-1.5 shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
                          <button
                            type="button"
                            onClick={() => {
                              setRoomMenuOpen(false);
                              void loadMessages(selectedRoom.id);
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F7FD] dark:text-[#E2E8F0] dark:hover:bg-[#1E2340]"
                          >
                            Refresh messages
                          </button>
                          {isSelectedGroup && (
                            <button
                              type="button"
                              onClick={() => {
                                setRoomMenuOpen(false);
                                void loadGroupParticipants(selectedRoom.id);
                                setGroupMembersOpen(true);
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F7FD] dark:text-[#E2E8F0] dark:hover:bg-[#1E2340]"
                            >
                              <Users className="h-3.5 w-3.5" aria-hidden="true" />
                              Group Members
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setRoomMenuOpen(false);
                              setThemePickerOpen(true);
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F5F7FD] dark:text-[#E2E8F0] dark:hover:bg-[#1E2340]"
                          >
                            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                            Chat Theme
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRoomMenuOpen(false);
                              setDeleteTargetConv(selectedRoom);
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete or clear chat
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </header>

                {isSelectedGroup &&
                  selectedRoom.activeCall &&
                  activeCall?.roomId !== selectedRoom.id && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/50">
                      <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="font-bold">
                          Live {selectedRoom.activeCall.callType === "VIDEO" ? "Video" : "Audio"} Call
                          started by {selectedRoom.activeCall.startedByName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleJoinGroupCall(selectedRoom)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-emerald-700"
                      >
                        {selectedRoom.activeCall.callType === "VIDEO" ? (
                          <Video className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Join Call
                      </button>
                    </div>
                  )}

                {themePickerOpen && (
                  <div className="absolute right-4 top-16 z-30 w-64 rounded-2xl border border-[#D6DBF0] bg-white p-3 shadow-2xl dark:border-[#272B4D] dark:bg-[#141731]">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        Chat Theme
                      </p>
                      <button
                        type="button"
                        onClick={() => setThemePickerOpen(false)}
                        aria-label="Close theme picker"
                        className="rounded-full p-0.5 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E2340]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {WEB_CHAT_THEMES.map((t) => {
                        const isSelected = t.id === activeTheme.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setRoomThemes((prev) => ({ ...prev, [selectedRoom.id]: t.id }));
                              writeWebRoomTheme(currentUserId, selectedRoom.id, t.id);
                              setThemePickerOpen(false);
                            }}
                            className={`relative flex flex-col gap-1.5 overflow-hidden rounded-xl border px-2.5 py-2 text-left text-[11px] font-bold transition ${
                              isSelected
                                ? "border-[#6335E8] shadow-sm"
                                : "border-[#E2E8F0] hover:opacity-95 dark:border-[#272B4D]"
                            }`}
                            style={{
                              backgroundColor: t.canvasBg,
                              color: t.isDark ? "#FFFFFF" : t.headerText,
                            }}
                          >
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{
                                backgroundImage: buildChatArtCssBg(t.id),
                                backgroundSize: "cover",
                                backgroundPosition: "center",
                              }}
                            />
                            <span className="relative z-10 flex w-full flex-col gap-1 py-0.5">
                              <span
                                className="h-2 w-3/5 rounded-full border border-black/5"
                                style={{ backgroundColor: t.incomingBg }}
                              />
                              <span
                                className="ml-auto h-2 w-3/5 rounded-full"
                                style={{ backgroundColor: t.outgoingBg }}
                              />
                            </span>
                            <span className="relative z-10 flex items-center gap-1.5">
                              <span
                                className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full text-white"
                                style={{
                                  backgroundColor:
                                    t.id === "classic-light" ? "#FFFFFF" : t.swatch,
                                  border:
                                    t.id === "classic-light" ? "2px solid #6335E8" : "none",
                                  color: t.id === "classic-light" ? "#6335E8" : "#FFFFFF",
                                }}
                              >
                                {isSelected && <Check className="h-2.5 w-2.5" />}
                              </span>
                              <span className="truncate">{t.label}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="relative flex min-h-0 flex-1 overflow-hidden">
                  {/* Ambient luxury corner halos */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-15 blur-2xl"
                    style={{ backgroundColor: activeTheme.swatch }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-20 -left-16 h-60 w-60 rounded-full opacity-15 blur-2xl"
                    style={{ backgroundColor: activeTheme.swatch }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage: activeArtLight,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }}
                  />
                  <div
                    ref={scrollContainerRef}
                    className="no-scrollbar relative z-10 h-full w-full space-y-3 overflow-y-auto p-4"
                  >
                  {hasMoreOlder && (
                    <div className="flex justify-center pb-1">
                      <button
                        type="button"
                        onClick={() => void handleLoadOlderMessages()}
                        disabled={loadingOlder}
                        className={`inline-flex items-center gap-1.5 rounded-full border border-[#D6DBF0] bg-white px-3.5 py-1 text-[11px] font-bold shadow-xs transition hover:opacity-90 disabled:opacity-60 dark:border-[#272B4D] dark:bg-[#141731] ${activeTheme.accentTextLight} ${activeTheme.accentTextDark}`}
                      >
                        <ArrowUp className="h-3 w-3" aria-hidden="true" />
                        {loadingOlder ? "Loading older..." : "Load older messages"}
                      </button>
                    </div>
                  )}

                  {messagesLoading && messages.length === 0 && (
                    <div className="space-y-3 py-4" aria-busy="true" aria-label="Loading messages">
                      {[
                        { mine: false, w: "w-3/5 h-10" },
                        { mine: true, w: "w-1/2 h-9" },
                        { mine: false, w: "w-2/3 h-14" },
                        { mine: true, w: "w-2/5 h-9" },
                        { mine: true, w: "w-3/5 h-12" },
                      ].map((row, idx) => (
                        <div
                          key={idx}
                          className={`flex ${row.mine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`${row.w} animate-pulse rounded-2xl bg-[#DCE0FA]/80 dark:bg-[#232957]/80`}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-center">
                    <span className="rounded-full border border-[#D6DBF0] bg-white px-3 py-0.5 text-[10px] font-bold text-[#4D5072] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#9EA4C8]">
                      Today
                    </span>
                  </div>

                  {messages.map((msg) => {
                    if (msg.messageType === "CALL_EVENT") {
                      const isMissed = /missed|declined/i.test(msg.body);
                      const isStartedAndLive =
                        isSelectedGroup &&
                        msg.metadata?.status === "STARTED" &&
                        selectedRoom?.activeCall &&
                        (!msg.metadata?.callId ||
                          msg.metadata.callId === selectedRoom.activeCall.callId) &&
                        activeCall?.roomId !== selectedRoom.id;
                      return (
                        <div key={msg.id} className="flex justify-center py-0.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold shadow-xs ${
                              isMissed
                                ? "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                                : "border-[#D6DBF0] bg-white text-[#4D5072] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#9EA4C8]"
                            }`}
                          >
                            {isMissed ? (
                              <PhoneMissed className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <PhoneCall className="h-3 w-3 text-[#6815F5] dark:text-cyan-300" aria-hidden="true" />
                            )}
                            <span>{msg.body}</span>
                            <span className="opacity-70">• {formatMsgTime(msg.createdAt)}</span>
                            {isStartedAndLive && selectedRoom && (
                              <button
                                type="button"
                                onClick={() => void handleJoinGroupCall(selectedRoom)}
                                className="ml-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white hover:bg-emerald-700"
                              >
                                Join
                              </button>
                            )}
                          </span>
                        </div>
                      );
                    }
                    const isMine = msg.senderId === currentUserId;
                    const isEditing = editingMsgId === msg.id;
                    return (
                      <div
                        key={msg.id}
                        className={`group flex flex-col ${isMine ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`relative max-w-[78%] rounded-2xl px-4 py-2.5 text-xs shadow-sm ${
                            isMine
                              ? `rounded-br-sm border border-white/20 bg-gradient-to-br ${activeTheme.sentBubbleStyle} text-white`
                              : "rounded-bl-sm border border-[#D6DBF0]/90 bg-white/95 text-[#1B1D45] backdrop-blur-xs dark:border-[#272B4D] dark:bg-[#141731]/95 dark:text-[#DCE1F9]"
                          }`}
                        >
                          {!isMine && (
                            <p
                              className={`mb-0.5 text-[10px] font-extrabold ${activeTheme.accentTextLight} ${activeTheme.accentTextDark}`}
                            >
                              {msg.senderName} • {msg.senderRole}
                            </p>
                          )}
                          {msg.replyToSnippet && (
                            <div
                              className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-[10px] ${
                                isMine
                                  ? "border-cyan-300 bg-white/15 text-white/90"
                                  : `${activeTheme.replyBorder} bg-[#F0EBFE] text-[#4D5072] dark:bg-[#1D183D] dark:text-[#CBD5E1]`
                              }`}
                            >
                              {msg.replyToSnippet}
                            </div>
                          )}

                          <WebCommsAttachmentCell
                            msg={msg}
                            isMine={isMine}
                            onRetryHydrate={() => {
                              if (selectedRoomId) void loadMessages(selectedRoomId);
                            }}
                          />

                          {isEditing ? (
                            <div className="flex flex-col gap-1.5">
                              <input
                                value={editingBody}
                                onChange={(e) => setEditingBody(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleSaveEdit();
                                  if (e.key === "Escape") setEditingMsgId(null);
                                }}
                                autoFocus
                                className="rounded-lg bg-white/95 px-2.5 py-1 text-xs text-[#08093B] focus:outline-none dark:bg-[#090A1A] dark:text-[#F3F5FF]"
                              />
                              <div className="flex justify-end gap-1.5 text-[10px] font-bold">
                                <button type="button" onClick={() => setEditingMsgId(null)} className="opacity-80">
                                  Cancel
                                </button>
                                <button type="button" onClick={handleSaveEdit} className="underline">
                                  Save
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {msg.deletedAt
                                ? msg.body
                                : parseTextWithMentions(msg.body).map((seg, idx) =>
                                    seg.kind === "mention" ? (
                                      <span
                                        key={idx}
                                        className={
                                          isMine
                                            ? "rounded bg-white/20 px-1 font-bold text-cyan-100"
                                            : "rounded bg-[#EDE9FE] px-1 font-bold text-[#5B21B6] dark:bg-[#2E2559] dark:text-cyan-200"
                                        }
                                      >
                                        {seg.value}
                                      </span>
                                    ) : (
                                      <React.Fragment key={idx}>{seg.value}</React.Fragment>
                                    ),
                                  )}
                            </p>
                          )}

                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                              isMine ? "text-white/80" : "text-[#76799C] dark:text-[#9EA4C8]"
                            }`}
                          >
                            {msg.editedAt && <span className="italic opacity-80">(edited)</span>}
                            <span>{formatMsgTime(msg.createdAt)}</span>
                            {isMine &&
                              (msg.receiptStatus === "READ" ? (
                                <CheckCheck className="h-3.5 w-3.5 text-[#00D9FF]" />
                              ) : msg.receiptStatus === "DELIVERED" ? (
                                <CheckCheck className="h-3.5 w-3.5" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              ))}
                          </div>
                        </div>

                        {/* Reactions + quick actions */}
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {msg.reactions.map((r) => (
                            <button
                              key={r.emoji}
                              type="button"
                              onClick={() => {
                                socketRef.current?.emit("message:react", {
                                  roomId: selectedRoom.id,
                                  messageId: msg.id,
                                  emoji: r.emoji,
                                });
                              }}
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                r.reactedByMe
                                  ? "border-[#6815F5] bg-[#F0EBFE] text-[#6815F5] dark:bg-[#1D183D] dark:text-cyan-300"
                                  : "border-[#D6DBF0] bg-white text-[#4D5072] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#CBD5E1]"
                              }`}
                            >
                              {r.emoji} {r.count}
                            </button>
                          ))}
                          {!msg.deletedAt && (
                            <div className="hidden items-center gap-1 group-hover:flex">
                              <button
                                type="button"
                                onClick={() => setReplyTo(msg)}
                                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#4D5072] shadow-xs dark:bg-[#141731] dark:text-[#CBD5E1]"
                              >
                                Reply
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  socketRef.current?.emit("message:react", {
                                    roomId: selectedRoom.id,
                                    messageId: msg.id,
                                    emoji: "👍",
                                  })
                                }
                                className="rounded-full bg-white px-1.5 py-0.5 text-[10px] shadow-xs dark:bg-[#141731]"
                              >
                                👍
                              </button>
                              {isMine && msg.messageType === "TEXT" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsgId(msg.id);
                                    setEditingBody(msg.body);
                                  }}
                                  className="rounded-full bg-white p-1 text-[#4D5072] shadow-xs dark:bg-[#141731] dark:text-[#CBD5E1]"
                                  aria-label="Edit message"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                              )}
                              {!isMine && (
                                <button
                                  type="button"
                                  onClick={() => setReportingMsg(msg)}
                                  className="rounded-full bg-white p-1 text-amber-600 shadow-xs dark:bg-[#141731] dark:text-amber-400"
                                  aria-label="Report message"
                                >
                                  <Flag className="h-3 w-3" />
                                </button>
                              )}
                              {(isMine || isAdmin) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (socketRef.current?.connected) {
                                      socketRef.current.emit("message:delete", {
                                        roomId: selectedRoom.id,
                                        messageId: msg.id,
                                      });
                                    } else {
                                      void fetch(`/api/school/comms/messages/${msg.id}`, {
                                        method: "DELETE",
                                      })
                                        .then((r) => {
                                          if (r.ok) void loadMessages(selectedRoom.id);
                                        })
                                        .catch(() => {});
                                    }
                                  }}
                                  className="rounded-full bg-white p-1 text-rose-500 shadow-xs dark:bg-[#141731]"
                                  aria-label="Delete message"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {typingText && (
                    <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-bl-sm border border-[#D6DBF0] bg-white px-3.5 py-2 text-[11px] font-semibold text-[#4D5072] shadow-xs dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#9EA4C8]">
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${activeTheme.typingDot} [animation-delay:0ms]`} />
                        <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${activeTheme.typingDot} [animation-delay:150ms]`} />
                        <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${activeTheme.typingDot} [animation-delay:300ms]`} />
                      </span>
                      <span>{typingText} is typing...</span>
                    </div>
                  )}
                  <div ref={endRef} />
                </div>
                </div>

                {/* Bottom Glass Composer */}
                <div className="border-t border-[#DFE3F5] bg-white/95 p-3 backdrop-blur-md dark:border-[#232746] dark:bg-[#141731]/95">
                  {selectedRoom.isLocked ? (
                    <div className="flex items-center justify-center gap-2 rounded-2xl bg-[#F0EBFE] px-4 py-2.5 text-xs font-bold text-[#4D5072] dark:bg-[#1D183D] dark:text-[#CBD5E1]">
                      <Lock className="h-4 w-4" />
                      This conversation is locked (read-only).
                    </div>
                  ) : (
                    <>
                      {replyTo && (
                        <div className="mb-2 flex items-center justify-between rounded-xl border-l-4 border-[#6815F5] bg-[#F0EBFE] px-3 py-1.5 text-xs dark:bg-[#1D183D]">
                          <p className="truncate text-[#1B1D45] dark:text-[#DCE1F9]">
                            Replying to <strong>{replyTo.senderName}</strong>: {replyTo.body}
                          </p>
                          <button type="button" onClick={() => setReplyTo(null)}>
                            <X className="h-4 w-4 text-[#4D5072] dark:text-[#CBD5E1]" />
                          </button>
                        </div>
                      )}

                      {mentionSuggestions.length > 0 && (
                        <div
                          role="listbox"
                          aria-label="Mention suggestions"
                          className="mb-2 max-h-48 overflow-y-auto rounded-2xl border border-[#D6DBF0] bg-white p-1 shadow-lg dark:border-[#272B4D] dark:bg-[#141731]"
                        >
                          {mentionSuggestions.map((p) => (
                            <button
                              key={p.userId}
                              type="button"
                              role="option"
                              aria-selected="false"
                              onClick={() => {
                                const match = extractActiveMentionQuery(draft);
                                if (match && p.username) {
                                  const nextDraft = insertMentionAtQuery(draft, match, p.username);
                                  setDraft(nextDraft);
                                  emitTyping(selectedRoom.id, true);
                                }
                              }}
                              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[#F0EBFE] dark:hover:bg-[#1D183D]"
                            >
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EDE9FE] text-[10px] font-bold text-[#5B21B6] dark:bg-[#252B4D] dark:text-cyan-200">
                                {p.userName.slice(0, 2).toUpperCase()}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
                                  {p.userName}
                                </span>
                                <span className="block truncate text-[10px] text-[#4D5072] dark:text-[#9EA4C8]">
                                  @{p.username} • {p.role}
                                </span>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {showLanguageBar && (
                        <WebLanguageKeyboardBar
                          langCode={activeKeyboardLang.code}
                          draft={draft}
                          onSelectLang={(next) => {
                            setKeyboardLang(next);
                            writeWebChatLanguage(currentUserId, next);
                          }}
                          onChangeDraft={(nextDraft) => {
                            setDraft(nextDraft);
                            emitTyping(selectedRoom.id, nextDraft.length > 0);
                          }}
                        />
                      )}

                      {showEmojiBar && (
                        <div className="mb-2 flex items-center gap-2 rounded-full border border-[#D6DBF0] bg-[#F5F7FD] px-3 py-1.5 dark:border-[#272B4D] dark:bg-[#10122A]">
                          {QUICK_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => setDraft((prev) => `${prev}${em}`)}
                              className="text-base hover:scale-125 transition"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}

                      {showAttachSheet && (
                        <div className="mb-2 space-y-2 rounded-2xl border border-[#D6DBF0] bg-[#F5F7FD] p-3 dark:border-[#272B4D] dark:bg-[#10122A]">
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
                            {[
                              { label: "Photos", icon: ImageIcon, accept: "image/jpeg,image/png,image/webp" },
                              { label: "PDF Files", icon: FileText, accept: ".pdf,application/pdf" },
                              { label: "Excel / PPT", icon: Paperclip, accept: ".xls,.xlsx,.ppt,.pptx" },
                              { label: "Word / Docs", icon: FileText, accept: CHAT_DOCUMENT_ACCEPT_ATTR },
                              { label: "ZIP Archive", icon: Paperclip, accept: ".zip,application/zip,application/x-zip-compressed" },
                              { label: "Camera", icon: Camera, accept: "image/jpeg,image/png,image/webp" },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => {
                                  if (fileInputRef.current) {
                                    fileInputRef.current.accept = opt.accept;
                                    fileInputRef.current.click();
                                  }
                                }}
                                className="flex flex-col items-center gap-1 rounded-xl bg-white p-2.5 text-[11px] font-bold text-[#1B1D45] shadow-xs hover:bg-[#F0EBFE] dark:bg-[#141731] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                              >
                                <opt.icon className="h-4 w-4 text-[#6815F5] dark:text-cyan-300" />
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          <p className="text-center text-[10px] font-medium text-[#4D5072] dark:text-[#9EA4C8]">
                            Max size: 100 MB • Supported: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, TXT, JPG/PNG/WEBP
                          </p>
                        </div>
                      )}

                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleFileUpload(f);
                          e.target.value = "";
                        }}
                      />

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAttachSheet((v) => !v)}
                          aria-label="Open attachment options"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F0EBFE] text-[#6815F5] hover:opacity-90 dark:bg-[#1D183D] dark:text-cyan-300"
                        >
                          <Plus className="h-5 w-5" />
                        </button>

                        <div className="flex flex-1 items-center gap-1 rounded-full border border-[#CAD0EB] bg-[#F5F7FD] px-3 py-1.5 dark:border-[#313761] dark:bg-[#090A1A]">
                          <input
                            value={draft}
                            dir={activeKeyboardLang.dir}
                            onChange={(e) => {
                              setDraft(e.target.value);
                              emitTyping(selectedRoom.id, e.target.value.length > 0);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void handleSendMessage();
                              }
                            }}
                            placeholder={
                              uploading
                                ? uploadProgressPct !== null
                                  ? `Uploading file... ${uploadProgressPct}%`
                                  : "Uploading file..."
                                : activeKeyboardLang.placeholder
                            }
                            disabled={uploading}
                            className="w-full bg-transparent text-xs font-medium text-[#1B1D45] placeholder:text-[#76799C] focus:outline-none dark:text-[#F3F5FF] dark:placeholder:text-[#7C83AA]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setShowEmojiBar(false);
                              setShowAttachSheet(false);
                              setShowLanguageBar((v) => !v);
                            }}
                            aria-label={`Typing language (${activeKeyboardLang.label})`}
                            className={`p-1 transition ${
                              showLanguageBar || activeKeyboardLang.code !== "en-IN"
                                ? "text-[#6335E8] dark:text-cyan-300"
                                : "text-[#76799C] hover:text-[#6815F5] dark:text-[#9EA4C8]"
                            }`}
                          >
                            <Languages className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowLanguageBar(false);
                              setShowEmojiBar((v) => !v);
                            }}
                            aria-label="Toggle emoji picker"
                            className="p-1 text-[#76799C] hover:text-[#6815F5] dark:text-[#9EA4C8]"
                          >
                            <Smile className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAttachSheet((v) => !v)}
                            aria-label="Attach file"
                            className="p-1 text-[#76799C] hover:text-[#6815F5] dark:text-[#9EA4C8]"
                          >
                            <Paperclip className="h-4 w-4" />
                          </button>
                        </div>

                        {draft.trim() ? (
                          <button
                            type="button"
                            onClick={() => void handleSendMessage()}
                            aria-label="Send message"
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#6335E8] to-[#5B21B6] text-white shadow-md hover:opacity-95"
                          >
                            <Send className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void toggleVoiceRecording()}
                            aria-label={recording ? "Stop recording voice note" : "Record voice note"}
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-md ${
                              recording
                                ? "bg-rose-500 animate-pulse"
                                : "bg-gradient-to-br from-[#6335E8] to-[#5B21B6]"
                            }`}
                          >
                            {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-white shadow-lg">
                  <PhoneCall className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  Select a Conversation
                </h3>
                <p className="mt-1 max-w-sm text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                  Real-time messaging, voice notes, validated PDFs &amp; docs, read receipts, and
                  HD audio/video calling across your school.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {panelView === "calls" && (
        <div className="rounded-2xl border border-[#D6DBF0] bg-white p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]">
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Call History &amp; Oversight
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DFE3F5] text-[11px] uppercase text-[#4D5072] dark:border-[#232746] dark:text-[#9EA4C8]">
                  <th className="py-2 pr-3">Caller</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Scope</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Duration</th>
                  <th className="py-2">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {callLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#4D5072] dark:text-[#9EA4C8]">
                      No call logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  callLogs.map((c) => (
                    <tr key={c.id} className="text-[#1B1D45] dark:text-[#DCE1F9]">
                      <td className="py-2.5 pr-3 font-semibold">{c.callerName}</td>
                      <td className="py-2.5 pr-3">{c.callType}</td>
                      <td className="py-2.5 pr-3">{c.scope}</td>
                      <td className="py-2.5 pr-3 font-bold">{c.status}</td>
                      <td className="py-2.5 pr-3">{c.durationSeconds}s</td>
                      <td className="py-2.5">{new Date(c.startedAt).toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {panelView === "settings" && isAdmin && settings && (
        <div className="grid gap-4 rounded-2xl border border-[#D6DBF0] bg-white p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731] md:grid-cols-2">
          {[
            { key: "chatEnabled", label: "Real-Time Chat Enabled" },
            { key: "audioCallsEnabled", label: "Audio Calling Enabled" },
            { key: "videoCallsEnabled", label: "Video Calling Enabled" },
            { key: "voiceNotesEnabled", label: "Voice Notes Enabled" },
            { key: "groupCallsEnabled", label: "Group / Class Calls Enabled" },
            { key: "studentDmEnabled", label: "Allow Student-to-Student DMs (Safety Sensitive)" },
            { key: "hidePushMessagePreview", label: "Hide Message Preview on Lock Screen" },
          ].map((item) => {
            const checked = Boolean(settings[item.key as keyof TenantCommsSettingsDTO]);
            return (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3.5 text-xs font-bold text-[#1B1D45] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <span className="flex items-center gap-2">
                  {item.key === "studentDmEnabled" && (
                    <ShieldAlert className="h-4 w-4 text-amber-500" />
                  )}
                  {item.label}
                </span>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    void handleUpdateSettings({ [item.key]: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#6815F5]"
                />
              </label>
            );
          })}
        </div>
      )}

      {/* Group Members & @Username Mention Modal */}
      {groupMembersOpen && selectedRoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="group-members-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setGroupMembersOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-3xl border border-[#D6DBF0] bg-white p-5 shadow-2xl dark:border-[#272B4D] dark:bg-[#141731]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#1D183D] dark:text-cyan-300">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3
                    id="group-members-title"
                    className="truncate text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]"
                  >
                    {selectedRoom.title}
                  </h3>
                  <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                    {groupParticipants.length || selectedRoom.memberCount} members
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGroupMembersOpen(false)}
                aria-label="Close group members"
                className="rounded-full p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E2340]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {groupParticipants.length > 5 && (
              <input
                value={groupMemberSearch}
                onChange={(e) => setGroupMemberSearch(e.target.value)}
                placeholder="Search name, @username, or role..."
                className="w-full rounded-xl border border-[#CAD0EB] bg-[#F5F7FD] px-3 py-2 text-xs text-[#1B1D45] placeholder:text-[#76799C] focus:border-[#6335E8] focus:outline-none dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF] dark:placeholder:text-[#7C83AA]"
              />
            )}

            <div className="no-scrollbar max-h-80 divide-y divide-[#DFE3F5] overflow-y-auto dark:divide-[#232746]">
              {groupMembersLoading && groupParticipants.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                  Loading members...
                </p>
              ) : filteredGroupParticipants.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                  No members found.
                </p>
              ) : (
                filteredGroupParticipants.map((p) => {
                  const isMe = p.userId === currentUserId;
                  const roomBadge =
                    p.memberRoleInRoom === "OWNER"
                      ? "Owner"
                      : p.memberRoleInRoom === "MODERATOR"
                        ? "Mod"
                        : null;
                  return (
                    <div key={p.userId} className="flex items-center gap-3 py-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-xs font-extrabold text-white">
                        {p.userName.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
                            {p.userName}
                            {isMe ? " (You)" : ""}
                          </span>
                          {roomBadge && (
                            <span className="rounded bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#1D183D] dark:text-cyan-300">
                              {roomBadge}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                          @{p.username} • {p.role}
                        </p>
                      </div>
                      {!isMe && p.username && (
                        <button
                          type="button"
                          onClick={() => {
                            setGroupMembersOpen(false);
                            setDraft((prev) => {
                              const sep = prev.length > 0 && !/\s$/.test(prev) ? " " : "";
                              return `${prev}${sep}@${p.username} `;
                            });
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D6DBF0] bg-[#F5F7FD] px-2.5 py-1 text-[11px] font-bold text-[#5B21B6] transition hover:bg-[#EDE9FE] dark:border-[#313761] dark:bg-[#10122A] dark:text-cyan-300 dark:hover:bg-[#1D183D]"
                        >
                          <AtSign className="h-3 w-3" aria-hidden="true" />
                          Mention
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Direct Chat Modal */}
      {showNewChatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-3 rounded-3xl border border-[#D6DBF0] bg-white p-5 shadow-2xl dark:border-[#272B4D] dark:bg-[#141731]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Start New Chat
              </h3>
              <button type="button" onClick={() => setShowNewChatModal(false)}>
                <X className="h-5 w-5 text-[#4D5072] dark:text-[#CBD5E1]" />
              </button>
            </div>
            <input
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              placeholder="Search teachers, parents, students, staff..."
              className="w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs text-[#1B1D45] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
            />
            <div className="no-scrollbar max-h-72 divide-y divide-[#DFE3F5] overflow-y-auto dark:divide-[#232746]">
              {contacts.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                  No eligible contacts found.
                </p>
              ) : (
                contacts.map((c) => (
                  <button
                    key={c.userId}
                    type="button"
                    onClick={() => void handleStartDirectChat(c.userId)}
                    className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-xs font-extrabold text-white">
                      {c.name.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {c.name}
                      </span>
                      <span className="block truncate text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                        {c.subtitle} • {c.role}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Broadcast Composer Modal */}
      {showBroadcastModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleCreateBroadcast(e)}
            className="w-full max-w-md space-y-3 rounded-3xl border border-[#D6DBF0] bg-white p-5 shadow-2xl dark:border-[#272B4D] dark:bg-[#141731]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Create School Broadcast
              </h3>
              <button type="button" onClick={() => setShowBroadcastModal(false)}>
                <X className="h-5 w-5 text-[#4D5072] dark:text-[#CBD5E1]" />
              </button>
            </div>
            <input
              value={broadcastTitle}
              onChange={(e) => setBroadcastTitle(e.target.value)}
              placeholder="Broadcast title"
              required
              className="w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs text-[#1B1D45] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
            />
            <textarea
              value={broadcastBody}
              onChange={(e) => setBroadcastBody(e.target.value)}
              rows={4}
              placeholder="Announcement message..."
              required
              className="w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs text-[#1B1D45] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-[#1535D9] to-[#6815F5] py-2.5 text-xs font-bold text-white"
            >
              Publish Broadcast
            </button>
          </form>
        </div>
      )}

      {/* Report Message Modal */}
      {reportingMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            className="w-full max-w-sm space-y-3 rounded-3xl border border-[#D6DBF0] bg-white p-5 shadow-2xl dark:border-[#272B4D] dark:bg-[#141731]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Report Message to Moderators
              </h3>
              <button type="button" onClick={() => setReportingMsg(null)}>
                <X className="h-4 w-4 text-[#4D5072] dark:text-[#CBD5E1]" />
              </button>
            </div>
            <p className="rounded-xl bg-[#F5F7FD] p-2.5 text-[11px] text-[#4D5072] dark:bg-[#090A1A] dark:text-[#CBD5E1]">
              &ldquo;{reportingMsg.body.slice(0, 120)}&rdquo;
            </p>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              rows={3}
              required
              minLength={3}
              placeholder="Explain why this message violates school safety guidelines..."
              className="w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs text-[#1B1D45] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-amber-600 py-2 text-xs font-bold text-white hover:bg-amber-700"
            >
              Submit Report
            </button>
          </form>
        </div>
      )}

      {msgPopup && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 top-5 z-50 flex w-[320px] max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-[#D6DBF0] bg-white p-3.5 shadow-2xl dark:border-[#272B4D] dark:bg-[#141731]"
        >
          <button
            type="button"
            onClick={() => {
              const targetRoom = msgPopup.roomId;
              setMsgPopup(null);
              setPanelView("inbox");
              handleSelectRoom(targetRoom);
            }}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#6D28D9] text-xs font-bold text-white">
              {msgPopup.senderName.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {msgPopup.senderName}
              </span>
              <span className="block truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {msgPopup.preview}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMsgPopup(null)}
            aria-label="Dismiss notification"
            className="rounded-full p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E2340]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {deleteTargetConv && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-chat-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!deleteBusy) setDeleteTargetConv(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#D6DBF0] bg-white p-5 shadow-2xl dark:border-[#272B4D] dark:bg-[#141731]"
          >
            <div className="flex items-start justify-between gap-2">
              <h3
                id="delete-chat-title"
                className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]"
              >
                Delete &ldquo;{deleteTargetConv.title}&rdquo;?
              </h3>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteTargetConv(null)}
                aria-label="Close dialog"
                className="rounded-full p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E2340]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              Remove this person from your inbox, clear chat messages, or delete for everyone.
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void handleDeleteConversation(deleteTargetConv, "me")}
                className="flex w-full items-center gap-3 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] px-3.5 py-2.5 text-left text-xs font-bold text-[#08093B] hover:bg-[#EDE9FE] disabled:opacity-50 dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#F3F5FF] dark:hover:bg-[#1D183D]"
              >
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Remove person from my inbox
                  <span className="block text-[10px] font-normal text-[#4D5072] dark:text-[#9EA4C8]">
                    Hides this conversation from your list. Message them again anytime.
                  </span>
                </span>
              </button>
              {(deleteTargetConv.type === "DM" || deleteTargetConv.canModerate || isAdmin) && (
                <>
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => void handleDeleteConversation(deleteTargetConv, "clear")}
                    className="flex w-full items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-left text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                  >
                    <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Clear all messages
                      <span className="block text-[10px] font-normal opacity-80">
                        Clears messages while keeping this contact in the chat list.
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => void handleDeleteConversation(deleteTargetConv, "everyone")}
                    className="flex w-full items-center gap-3 rounded-xl bg-rose-600 px-3.5 py-2.5 text-left text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Delete chat &amp; messages for everyone
                      <span className="block text-[10px] font-normal text-rose-100">
                        Archives the conversation and clears messages for all members.
                      </span>
                    </span>
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteTargetConv(null)}
                className="w-full rounded-xl border border-[#D6DBF0] bg-white px-3.5 py-2 text-xs font-bold text-[#4D5072] hover:bg-[#F5F7FD] disabled:opacity-50 dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#CBD5E1] dark:hover:bg-[#1E2340]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {incomingCall && !activeCall && (
        <IncomingCallBanner
          incoming={incomingCall}
          onAccept={() => void handleAcceptIncoming()}
          onDecline={() => {
            socketRef.current?.emit("call:decline", {
              callId: incomingCall.callId,
              roomId: incomingCall.roomId,
            });
            setIncomingCall(null);
          }}
        />
      )}

      {activeCall && (
        <ActiveCallOverlay
          call={activeCall}
          socket={socketRef.current}
          messages={selectedRoomId === activeCall.roomId ? messages : []}
          currentUserId={currentUserId}
          onSendInCallMessage={(text) => {
            if (selectedRoomId === activeCall.roomId) {
              void handleSendMessage({ bodyOverride: text });
            } else {
              socketRef.current?.emit("message:send", {
                roomId: activeCall.roomId,
                messageType: "TEXT",
                body: text,
              });
            }
          }}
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
                `/api/school/comms/calls/session?roomId=${encodeURIComponent(activeCall.roomId)}&callId=${encodeURIComponent(activeCall.callId)}`,
                { method: "DELETE" },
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
      )}
    </div>
  );
}
