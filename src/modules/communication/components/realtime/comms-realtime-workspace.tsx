"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  Download,
  Edit3,
  FileText,
  Flag,
  Image as ImageIcon,
  Lock,
  Megaphone,
  Mic,
  MoreVertical,
  Paperclip,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Smile,
  Square,
  Trash2,
  Video,
  X,
} from "lucide-react";
import type {
  CommsCallIncomingPayload,
  CommsCallLogDTO,
  CommsConversationDTO,
  CommsMessageDTO,
  TenantCommsSettingsDTO,
} from "@scholonix/comms-contracts";
import { useCommsSocket } from "./use-comms-socket";
import {
  ActiveCallOverlay,
  IncomingCallBanner,
  type ActiveCallUiState,
} from "./comms-call-overlay";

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
  const [callLogs, setCallLogs] = useState<CommsCallLogDTO[]>([]);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<CommsMessageDTO | null>(null);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [contacts, setContacts] = useState<Array<{ userId: string; name: string; role: string; subtitle: string }>>([]);
  const [contactSearch, setContactSearch] = useState("");
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");
  const [reportingMsg, setReportingMsg] = useState<CommsMessageDTO | null>(null);
  const [reportReason, setReportReason] = useState("");

  const [incomingCall, setIncomingCall] = useState<CommsCallIncomingPayload | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallUiState | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const facingModeRef = useRef<"user" | "environment">("user");
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const activeCallRef = useRef<ActiveCallUiState | null>(null);
  activeCallRef.current = activeCall;
  const incomingCallRef = useRef<CommsCallIncomingPayload | null>(null);
  incomingCallRef.current = incomingCall;
  const recorderRef = useRef<MediaRecorder | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const selectedRoom = useMemo(
    () => conversations.find((c) => c.id === selectedRoomId) ?? null,
    [conversations, selectedRoomId],
  );

  const cleanupCall = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    cameraTrackRef.current?.stop();
    cameraTrackRef.current = null;
    pendingIceRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setActiveCall(null);
    setScreenSharing(false);
    setAudioMuted(false);
  }, []);

  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, [cleanupCall]);

  const loadConversations = useCallback(async () => {
    const params = new URLSearchParams({ filter });
    if (search.trim()) params.set("search", search.trim());
    const res = await fetch(`/api/school/comms/conversations?${params.toString()}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      conversations: CommsConversationDTO[];
      settings: TenantCommsSettingsDTO;
    };
    setConversations(data.conversations ?? []);
    if (data.settings) setSettings(data.settings);
  }, [filter, search]);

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
        for (const m of prevList) {
          if (message.clientTempId && m.clientTempId === message.clientTempId && m.id !== message.id) {
            byId.delete(m.id);
          }
        }
        byId.set(message.id, message);
        const merged = Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        messagesCacheRef.current.set(roomId, merged);

        if (roomId === selectedRoomIdRef.current) {
          setMessages(merged);
          if (message.senderId !== currentUserId) {
            emitReceipt(roomId, [message.id], "READ");
          }
          setTimeout(() => endRef.current?.scrollIntoView({ behavior: "auto" }), 16);
        }
        bumpConvInMemory(roomId, message.body.slice(0, 120), message.createdAt, roomId !== selectedRoomIdRef.current && message.senderId !== currentUserId);
      },
      onMessageUpdated: ({ roomId, message }) => {
        const cached = messagesCacheRef.current.get(roomId);
        if (cached) {
          const next = cached.map((m) =>
            m.id === message.id
              ? { ...m, body: message.body, editedAt: message.editedAt, updatedAt: message.updatedAt }
              : m,
          );
          messagesCacheRef.current.set(roomId, next);
          if (roomId === selectedRoomIdRef.current) setMessages(next);
        }
      },
      onMessageDeleted: ({ roomId, messageId }) => {
        if (roomId !== selectedRoomIdRef.current) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? { ...m, body: "This message was deleted.", deletedAt: new Date().toISOString() }
              : m,
          ),
        );
      },
      onReaction: ({ roomId, messageId, userId, emoji, added }) => {
        if (roomId !== selectedRoomId) return;
        setMessages((prev) =>
          prev.map((m) => {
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
          }),
        );
      },
      onReceipt: ({ roomId, userId, messageIds, status }) => {
        if (status === "READ" && userId === currentUserId) {
          // Sync unread badge cleared when read from another device (e.g. mobile)
          setConversations((prev) =>
            prev.map((c) => (c.id === roomId ? { ...c, unreadCount: 0 } : c)),
          );
        }
        const cached = messagesCacheRef.current.get(roomId);
        if (cached) {
          const updated = cached.map((m) =>
            messageIds.includes(m.id) ? { ...m, receiptStatus: status } : m,
          );
          messagesCacheRef.current.set(roomId, updated);
          if (roomId === selectedRoomIdRef.current) setMessages(updated);
        }
      },
      onTyping: ({ roomId, userId, userName, isTyping }) => {
        if (roomId !== selectedRoomId || userId === currentUserId) return;
        setTypingUsers((prev) => {
          const next = { ...prev };
          if (isTyping) next[userId] = userName;
          else delete next[userId];
          return next;
        });
      },
      onRoomLocked: ({ roomId, isLocked }) => {
        setConversations((prev) => prev.map((c) => (c.id === roomId ? { ...c, isLocked } : c)));
      },
      onIncomingCall: (payload) => {
        setIncomingCall(payload);
        socketRef.current?.emit("call:ringing", { callId: payload.callId, roomId: payload.roomId });
      },
      onCallAccepted: async ({ callId, roomId, peerUserId }) => {
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, phase: "CONNECTING" } : prev,
        );
        const pc = pcRef.current;
        if (!pc) return;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketRef.current?.emit("call:offer", {
          callId,
          roomId,
          toUserId: peerUserId,
          sdp: { type: offer.type, sdp: offer.sdp },
        });
      },
      onCallOffer: async ({ callId, roomId, fromUserId, sdp }) => {
        const pc = pcRef.current;
        if (!pc) return;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        while (pendingIceRef.current.length > 0) {
          const cand = pendingIceRef.current.shift()!;
          await pc.addIceCandidate(cand).catch(() => {});
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socketRef.current?.emit("call:answer", {
          callId,
          roomId,
          toUserId: fromUserId,
          sdp: { type: answer.type, sdp: answer.sdp },
        });
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, phase: "CONNECTED" } : prev,
        );
      },
      onCallAnswer: async ({ callId, sdp }) => {
        const pc = pcRef.current;
        if (!pc) return;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        while (pendingIceRef.current.length > 0) {
          const cand = pendingIceRef.current.shift()!;
          await pc.addIceCandidate(cand).catch(() => {});
        }
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, phase: "CONNECTED" } : prev,
        );
      },
      onCallIce: async ({ candidate }) => {
        const pc = pcRef.current;
        const ice = candidate as RTCIceCandidateInit;
        if (!pc || !pc.remoteDescription) {
          pendingIceRef.current.push(ice);
          return;
        }
        await pc.addIceCandidate(ice).catch(() => {});
      },
      onCallEnded: ({ callId }) => {
        if (incomingCallRef.current?.callId === callId) setIncomingCall(null);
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
      // 0ms instant render from in-memory cache + delta ?after= sync
      const cached = messagesCacheRef.current.get(roomId);
      if (cached && cached.length > 0 && selectedRoomIdRef.current === roomId) {
        setMessages(cached);
      }
      const last = cached && cached.length > 0 ? cached[cached.length - 1] : undefined;
      const qs = last ? `limit=60&after=${encodeURIComponent(last.createdAt)}` : "limit=60";
      const res = await fetch(`/api/school/comms/conversations/${roomId}/messages?${qs}`);
      if (!res.ok) return;
      const data = (await res.json()) as { messages: CommsMessageDTO[] };
      const incoming = data.messages ?? [];
      const byId = new Map<string, CommsMessageDTO>();
      const byTemp = new Map<string, string>();
      for (const m of cached ?? []) {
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
      if (selectedRoomIdRef.current === roomId) {
        setMessages(merged);
        setTimeout(() => endRef.current?.scrollIntoView({ behavior: "auto" }), 20);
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
    },
    [currentUserId, socketRef],
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (panelView === "calls") void loadCalls();
  }, [panelView, loadCalls]);

  useEffect(() => {
    if (!selectedRoomId) return;
    joinRoom(selectedRoomId);
    void loadMessages(selectedRoomId);
    return () => {
      leaveRoom(selectedRoomId);
      setTypingUsers({});
    };
  }, [selectedRoomId, joinRoom, leaveRoom, loadMessages]);

  const setupPeerConnection = async (
    iceServers: RTCIceServer[],
    callId: string,
    roomId: string,
    peerUserId: string,
    callType: "AUDIO" | "VIDEO",
  ) => {
    facingModeRef.current = "user";
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === "VIDEO" ? { facingMode: "user" } : false,
    });
    localStreamRef.current = stream;
    cameraTrackRef.current = stream.getVideoTracks()[0] ?? null;
    setLocalStream(stream);
    setVideoEnabled(callType === "VIDEO");

    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    const remote = new MediaStream();
    setRemoteStream(remote);
    pc.ontrack = (ev) => {
      ev.streams[0]?.getTracks().forEach((t) => remote.addTrack(t));
    };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        socketRef.current?.emit("call:ice", {
          callId,
          roomId,
          toUserId: peerUserId,
          candidate: ev.candidate.toJSON() as Record<string, unknown>,
        });
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, phase: "CONNECTED" } : prev,
        );
      } else if (pc.connectionState === "failed") {
        setNotice("Call connection lost. Check network or enable a TURN relay for strict firewalls.");
        cleanupCall();
      }
    };
    return pc;
  };

  const handleStartCall = async (callType: "AUDIO" | "VIDEO") => {
    if (!selectedRoom || !socketRef.current) return;
    const targetId = selectedRoom.otherParticipant?.userId;
    if (!targetId) {
      setNotice("Open a direct conversation to place a 1-on-1 call.");
      return;
    }
    try {
      socketRef.current.emit(
        "call:initiate",
        { roomId: selectedRoom.id, callType, targetUserIds: [targetId] },
        async (res) => {
          if (!res.ok || !res.data) {
            setNotice(res.error || "Could not start call.");
            return;
          }
          await setupPeerConnection(
            res.data.iceServers as RTCIceServer[],
            res.data.callId,
            selectedRoom.id,
            targetId,
            callType,
          );
          setActiveCall({
            callId: res.data.callId,
            roomId: selectedRoom.id,
            roomTitle: selectedRoom.title,
            peerName: selectedRoom.otherParticipant?.name || selectedRoom.title,
            peerRole: selectedRoom.otherParticipant?.role || "MEMBER",
            callType,
            direction: "OUTGOING",
            phase: "RINGING",
            startedAtMs: Date.now(),
          });
        },
      );
    } catch {
      setNotice("Camera/microphone permission is required to place calls.");
    }
  };

  const handleAcceptIncoming = async () => {
    if (!incomingCall || !socketRef.current) return;
    const payload = incomingCall;
    setIncomingCall(null);
    try {
      // Acquire media & PC BEFORE emitting call:accept so caller's SDP offer never races ahead
      await setupPeerConnection(
        payload.iceServers as RTCIceServer[],
        payload.callId,
        payload.roomId,
        payload.caller.userId,
        payload.callType,
      );
      setActiveCall({
        callId: payload.callId,
        roomId: payload.roomId,
        roomTitle: payload.roomTitle,
        peerName: payload.caller.name,
        peerRole: payload.caller.role,
        callType: payload.callType,
        direction: "INCOMING",
        phase: "CONNECTING",
        startedAtMs: Date.now(),
      });
      socketRef.current.emit(
        "call:accept",
        { callId: payload.callId, roomId: payload.roomId },
        (res) => {
          if (!res.ok) {
            setNotice(res.error || "Call is no longer available.");
            cleanupCall();
          }
        },
      );
    } catch {
      setNotice("Camera/microphone permission is required to answer calls.");
      socketRef.current.emit("call:decline", { callId: payload.callId, roomId: payload.roomId });
      cleanupCall();
    }
  };

  const handleSendMessage = async (opts?: {
    attachmentId?: string;
    messageType?: CommsMessageDTO["messageType"];
    bodyOverride?: string;
  }) => {
    if (!selectedRoomId) return;
    const body = (opts?.bodyOverride ?? draft).trim();
    if (!body && !opts?.attachmentId) return;
    const clientTempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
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
      attachment: null,
      metadata: null,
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
        },
        (res) => {
          if (!res.ok) {
            setNotice(res.error || "Failed to send message.");
            return;
          }
          if (res.data?.message) {
            const serverMsg = res.data.message;
            const list = (messagesCacheRef.current.get(selectedRoomId) ?? []).map((m) =>
              m.clientTempId === clientTempId ? serverMsg : m,
            );
            messagesCacheRef.current.set(selectedRoomId, list);
            if (selectedRoomIdRef.current === selectedRoomId) setMessages(list);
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
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { message?: CommsMessageDTO };
        if (data.message) {
          const list = (messagesCacheRef.current.get(selectedRoomId) ?? []).map((m) =>
            m.clientTempId === clientTempId ? data.message! : m,
          );
          messagesCacheRef.current.set(selectedRoomId, list);
          if (selectedRoomIdRef.current === selectedRoomId) setMessages(list);
        }
      } else {
        setNotice("Could not send message. Please retry.");
      }
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!selectedRoomId) return;
    setUploading(true);
    setShowAttachSheet(false);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/school/comms/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as {
        success?: boolean;
        messageType?: CommsMessageDTO["messageType"];
        attachment?: { id: string; fileName: string };
        error?: { message?: string };
      };
      if (!res.ok || !data.attachment) {
        setNotice(data.error?.message || "Upload failed.");
        return;
      }
      await handleSendMessage({
        attachmentId: data.attachment.id,
        messageType: data.messageType ?? "DOC",
        bodyOverride: data.attachment.fileName,
      });
    } finally {
      setUploading(false);
    }
  };

  const toggleVoiceRecording = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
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
        const ext = mimeType.includes("webm") ? "webm" : "ogg";
        const blob = new Blob(chunks, { type: mimeType });
        const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: mimeType });
        void handleFileUpload(file);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setNotice("Microphone permission is required to record voice notes.");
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
              <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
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

            <div className="flex-1 divide-y divide-[#DFE3F5] overflow-y-auto dark:divide-[#232746]">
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
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedRoomId(conv.id)}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                        active
                          ? "bg-[#F0EBFE] dark:bg-[#1D183D]"
                          : "hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                      }`}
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
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: Stitch-inspired Chat Room */}
          <section
            className={`flex min-h-[540px] flex-col bg-[#F5F7FD] dark:bg-[#090A1A] ${
              selectedRoomId ? "flex" : "hidden lg:flex"
            }`}
          >
            {selectedRoom ? (
              <>
                <header className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#080B63] via-[#1535D9] to-[#6815F5] px-4 py-3 text-white shadow-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedRoomId(null)}
                      className="rounded-full p-1.5 hover:bg-white/15 lg:hidden"
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-extrabold">
                      {selectedRoom.title.slice(0, 2).toUpperCase()}
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#1535D9] bg-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold">{selectedRoom.title}</p>
                      <p className="truncate text-[11px] text-cyan-200">
                        {selectedRoom.broadcastOnly
                          ? "Broadcast Channel"
                          : selectedRoom.subtype === "TRIP_CHAT"
                            ? "Active Trip • Audio Only"
                            : `${selectedRoom.memberCount} participants`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {selectedRoom.canAudioCall && (
                      <button
                        type="button"
                        onClick={() => void handleStartCall("AUDIO")}
                        aria-label="Start audio call"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                    )}
                    {selectedRoom.canVideoCall && (
                      <button
                        type="button"
                        onClick={() => void handleStartCall("VIDEO")}
                        aria-label="Start video call"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void loadMessages(selectedRoom.id)}
                      aria-label="Refresh messages"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                  </div>
                </header>

                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  <div className="flex justify-center">
                    <span className="rounded-full border border-[#D6DBF0] bg-white px-3 py-0.5 text-[10px] font-bold text-[#4D5072] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#9EA4C8]">
                      Today
                    </span>
                  </div>

                  {messages.map((msg) => {
                    if (msg.messageType === "CALL_EVENT") {
                      return (
                        <div key={msg.id} className="flex justify-center py-0.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D6DBF0] bg-white px-3 py-1 text-[10px] font-bold text-[#4D5072] shadow-xs dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#9EA4C8]">
                            <PhoneCall className="h-3 w-3 text-[#6815F5] dark:text-cyan-300" aria-hidden="true" />
                            <span>{msg.body}</span>
                            <span className="opacity-70">• {formatMsgTime(msg.createdAt)}</span>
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
                          className={`relative max-w-[78%] rounded-2xl px-4 py-2.5 text-xs shadow-xs ${
                            isMine
                              ? "rounded-br-sm bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-white"
                              : "rounded-bl-sm border border-[#D6DBF0] bg-white text-[#1B1D45] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#DCE1F9]"
                          }`}
                        >
                          {!isMine && (
                            <p className="mb-0.5 text-[10px] font-extrabold text-[#6815F5] dark:text-cyan-300">
                              {msg.senderName} • {msg.senderRole}
                            </p>
                          )}
                          {msg.replyToSnippet && (
                            <div
                              className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-[10px] ${
                                isMine
                                  ? "border-cyan-300 bg-white/15 text-white/90"
                                  : "border-[#6815F5] bg-[#F0EBFE] text-[#4D5072] dark:bg-[#1D183D] dark:text-[#CBD5E1]"
                              }`}
                            >
                              {msg.replyToSnippet}
                            </div>
                          )}

                          {msg.attachment && (
                            <div
                              className={`mb-1.5 flex items-center gap-2.5 rounded-xl p-2.5 ${
                                isMine
                                  ? "bg-white/15"
                                  : "bg-[#F5F7FD] dark:bg-[#10122A]"
                              }`}
                            >
                              {msg.messageType === "AUDIO" ? (
                                <audio controls src={msg.attachment.downloadUrl} className="h-8 max-w-[210px]" />
                              ) : (
                                <>
                                  <FileText className="h-5 w-5 shrink-0 text-[#00D9FF]" />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-bold">{msg.attachment.fileName}</p>
                                    <p className="text-[10px] opacity-80">
                                      {formatBytes(msg.attachment.fileSizeBytes)}
                                    </p>
                                  </div>
                                  <a
                                    href={msg.attachment.downloadUrl}
                                    className="rounded-full p-1 hover:bg-white/20"
                                    aria-label={`Download ${msg.attachment.fileName}`}
                                  >
                                    <Download className="h-4 w-4" />
                                  </a>
                                </>
                              )}
                            </div>
                          )}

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
                            <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.body}</p>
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
                                  onClick={() =>
                                    socketRef.current?.emit("message:delete", {
                                      roomId: selectedRoom.id,
                                      messageId: msg.id,
                                    })
                                  }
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
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#6815F5] [animation-delay:0ms] dark:bg-cyan-300" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#6815F5] [animation-delay:150ms] dark:bg-cyan-300" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#6815F5] [animation-delay:300ms] dark:bg-cyan-300" />
                      </span>
                      <span>{typingText} is typing...</span>
                    </div>
                  )}
                  <div ref={endRef} />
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
                        <div className="mb-2 grid grid-cols-2 gap-2 rounded-2xl border border-[#D6DBF0] bg-[#F5F7FD] p-3 dark:border-[#272B4D] dark:bg-[#10122A] sm:grid-cols-4">
                          {[
                            { label: "Photos", icon: ImageIcon, accept: "image/*" },
                            { label: "PDF Files", icon: FileText, accept: "application/pdf" },
                            { label: "Documents", icon: Paperclip, accept: ".doc,.docx,.txt" },
                            { label: "Camera", icon: Camera, accept: "image/*" },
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
                            placeholder={uploading ? "Uploading file..." : "Type a message"}
                            disabled={uploading}
                            className="w-full bg-transparent text-xs font-medium text-[#1B1D45] placeholder:text-[#76799C] focus:outline-none dark:text-[#F3F5FF] dark:placeholder:text-[#7C83AA]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowEmojiBar((v) => !v)}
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
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-white shadow-md hover:opacity-95"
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
                                : "bg-gradient-to-br from-[#1535D9] to-[#6815F5]"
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
                  encrypted WebRTC audio/video calling across your school.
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
            <div className="max-h-72 divide-y divide-[#DFE3F5] overflow-y-auto dark:divide-[#232746]">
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
          localStream={localStream}
          remoteStream={remoteStream}
          audioMuted={audioMuted}
          videoEnabled={videoEnabled}
          screenSharing={screenSharing}
          speakerMuted={speakerMuted}
          onToggleAudio={() => {
            const next = !audioMuted;
            localStream?.getAudioTracks().forEach((t) => {
              t.enabled = !next;
            });
            setAudioMuted(next);
          }}
          onToggleVideo={() => {
            const next = !videoEnabled;
            localStream?.getVideoTracks().forEach((t) => {
              t.enabled = next;
            });
            setVideoEnabled(next);
          }}
          onToggleScreenShare={async () => {
            if (!pcRef.current) return;
            const sender = pcRef.current.getSenders().find((s) => s.track?.kind === "video");
            if (!sender) return;
            if (screenSharing) {
              screenStreamRef.current?.getTracks().forEach((t) => t.stop());
              screenStreamRef.current = null;
              if (cameraTrackRef.current) {
                await sender.replaceTrack(cameraTrackRef.current);
              }
              setScreenSharing(false);
              return;
            }
            try {
              const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
              const screenTrack = display.getVideoTracks()[0];
              if (!screenTrack) return;
              screenStreamRef.current = display;
              screenTrack.onended = () => {
                screenStreamRef.current = null;
                if (cameraTrackRef.current && pcRef.current) {
                  const vidSender = pcRef.current.getSenders().find((s) => s.track?.kind === "video");
                  void vidSender?.replaceTrack(cameraTrackRef.current);
                }
                setScreenSharing(false);
              };
              await sender.replaceTrack(screenTrack);
              setScreenSharing(true);
            } catch {
              setScreenSharing(false);
            }
          }}
          onToggleSpeaker={() => setSpeakerMuted((v) => !v)}
          onSwitchCamera={async () => {
            if (!pcRef.current) return;
            const nextFacing = facingModeRef.current === "user" ? "environment" : "user";
            try {
              const nextStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: nextFacing } },
                audio: false,
              });
              const nextTrack = nextStream.getVideoTracks()[0];
              if (!nextTrack) return;
              const sender = pcRef.current.getSenders().find((s) => s.track?.kind === "video");
              if (sender) await sender.replaceTrack(nextTrack);
              cameraTrackRef.current?.stop();
              cameraTrackRef.current = nextTrack;
              facingModeRef.current = nextFacing;
              if (localStreamRef.current) {
                const audioTracks = localStreamRef.current.getAudioTracks();
                const merged = new MediaStream([...audioTracks, nextTrack]);
                localStreamRef.current = merged;
                setLocalStream(merged);
              }
            } catch {
              setNotice("No secondary camera available on this device.");
            }
          }}
          onEndCall={() => {
            socketRef.current?.emit("call:end", {
              callId: activeCall.callId,
              roomId: activeCall.roomId,
            });
            cleanupCall();
          }}
        />
      )}
    </div>
  );
}
