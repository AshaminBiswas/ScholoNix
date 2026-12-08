"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  Hand,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Video,
  VideoOff,
  VolumeX,
  X,
} from "lucide-react";
import type {
  ChatMessageRecord,
  ChatRoomView,
  ChatVideoWorkspaceSnapshot,
  VideoSessionParticipantRecord,
  VideoSessionRecord,
  VideoSignalRecord,
} from "@/modules/communication/chat-video-types";

const CARD =
  "rounded-2xl border border-[#D6DBF0] bg-white shadow-xs dark:border-[#272B4D] dark:bg-[#141731]";
const SUBTLE =
  "rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3.5 dark:border-[#232746] dark:bg-[#10122A]";
const INPUT =
  "w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] placeholder:text-[#76799C] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF] dark:placeholder:text-[#7C83AA]";

const STUN_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function RemoteVideoTile({
  stream,
  name,
  role,
  isMutedByHost,
}: {
  stream: MediaStream | undefined;
  name: string;
  role: string;
  isMutedByHost: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#D6DBF0] bg-[#0F172A] aspect-video flex items-center justify-center dark:border-[#272B4D]">
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center gap-2 text-slate-300">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-sm font-bold text-white">
            {name.slice(0, 2).toUpperCase()}
          </div>
          <span className="text-xs font-medium">Connecting stream...</span>
        </div>
      )}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 rounded-lg bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
        <span className="truncate">
          {name} <span className="text-slate-300">({role})</span>
        </span>
        {isMutedByHost && <MicOff className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
      </div>
    </div>
  );
}

export function ChatVideoWorkspace({
  initialMode = "chat",
}: {
  initialMode?: "chat" | "video";
}) {
  const [snapshot, setSnapshot] = useState<ChatVideoWorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [draftMessage, setDraftMessage] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);

  // Modals
  const [showDmModal, setShowDmModal] = useState(false);
  const [dmSearch, setDmSearch] = useState("");
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [reportTargetMsg, setReportTargetMsg] = useState<ChatMessageRecord | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [showReportsDrawer, setShowReportsDrawer] = useState(false);

  // Video state (Built-in P2P WebRTC)
  const [startMode, setStartMode] = useState<"LECTURE" | "INTERACTIVE">("LECTURE");
  const [activeCallSession, setActiveCallSession] = useState<VideoSessionRecord | null>(null);
  const [callParticipants, setCallParticipants] = useState<VideoSessionParticipantRecord[]>([]);
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const selectedRoom: ChatRoomView | null = useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.rooms.find((r) => r.id === selectedRoomId) ??
      snapshot.rooms[0] ??
      null
    );
  }, [snapshot, selectedRoomId]);

  const loadWorkspace = useCallback(async () => {
    try {
      const res = await fetch("/api/school/communications/chat", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load chat & video workspace.");
      }
      setSnapshot(data.workspace);
      setSelectedRoomId((prev) => prev ?? data.workspace.rooms[0]?.id ?? null);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const loadMessages = useCallback(async (roomId: string) => {
    setLoadingMessages(true);
    try {
      const res = await fetch(
        `/api/school/communications/chat/${encodeURIComponent(roomId)}/messages?limit=50`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load messages.");
      }
      setMessages(data.messages);
      setHasMoreOlder(data.messages.length >= 50);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load messages.");
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedRoom?.id) return;
    void loadMessages(selectedRoom.id);

    const streamUrl = `/api/school/communications/chat/stream?roomId=${encodeURIComponent(
      selectedRoom.id,
    )}`;
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource(streamUrl);
      eventSource.addEventListener("messages", (event) => {
        const payload = JSON.parse((event as MessageEvent).data) as {
          messages: ChatMessageRecord[];
        };
        if (payload.messages?.length) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev];
            for (const m of payload.messages) {
              if (!seen.has(m.id)) merged.push(m);
            }
            return merged;
          });
        }
      });
    } catch {
      // Fallback handled by manual refresh or send
    }

    return () => {
      eventSource?.close();
    };
  }, [selectedRoom?.id, loadMessages]);

  async function postChatAction(payload: Record<string, unknown>) {
    const res = await fetch("/api/school/communications/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Action failed.");
    }
    return data;
  }

  async function postVideoAction(payload: Record<string, unknown>) {
    const res = await fetch("/api/school/communications/video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Video action failed.");
    }
    return data;
  }

  async function handleLoadOlder() {
    if (!selectedRoom || messages.length === 0) return;
    const firstMsg = messages[0];
    if (!firstMsg) return;
    const oldest = firstMsg.createdAt;
    const res = await fetch(
      `/api/school/communications/chat/${encodeURIComponent(selectedRoom.id)}/messages?before=${encodeURIComponent(oldest)}&limit=50`,
    );
    const data = await res.json();
    if (res.ok && data.success) {
      setMessages((prev) => [...data.messages, ...prev]);
      setHasMoreOlder(data.messages.length >= 50);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRoom || !draftMessage.trim() || sendingMessage) return;
    setSendingMessage(true);
    setErrorMsg(null);
    try {
      const data = await postChatAction({
        action: "SEND_MESSAGE",
        roomId: selectedRoom.id,
        body: draftMessage.trim(),
      });
      setMessages((prev) =>
        prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
      );
      setDraftMessage("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSendingMessage(false);
    }
  }

  async function handleCreateDm(targetUserId: string) {
    try {
      const data = await postChatAction({ action: "CREATE_DM_ROOM", targetUserId });
      setShowDmModal(false);
      setDmSearch("");
      await loadWorkspace();
      setSelectedRoomId(data.room.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not open DM.");
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupTitle.trim() || groupMemberIds.length === 0) return;
    try {
      const data = await postChatAction({
        action: "CREATE_GROUP_ROOM",
        title: groupTitle.trim(),
        memberUserIds: groupMemberIds,
      });
      setShowGroupModal(false);
      setGroupTitle("");
      setGroupMemberIds([]);
      await loadWorkspace();
      setSelectedRoomId(data.room.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create group.");
    }
  }

  async function handleDeleteMessage(messageId: string) {
    try {
      await postChatAction({ action: "DELETE_MESSAGE", messageId });
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      setNoticeMsg("Message deleted and logged.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete message.");
    }
  }

  async function handleMuteMember(targetUserId: string) {
    if (!selectedRoom) return;
    try {
      await postChatAction({
        action: "MUTE_MEMBER",
        roomId: selectedRoom.id,
        targetUserId,
        durationMinutes: 30,
      });
      setNoticeMsg("Member muted for 30 minutes.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to mute member.");
    }
  }

  async function handleToggleRoomLock() {
    if (!selectedRoom) return;
    try {
      await postChatAction({
        action: "TOGGLE_ROOM_LOCK",
        roomId: selectedRoom.id,
        locked: !selectedRoom.isLocked,
      });
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update room lock.");
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reportTargetMsg || !reportReason.trim()) return;
    try {
      await postChatAction({
        action: "REPORT_MESSAGE",
        messageId: reportTargetMsg.id,
        reason: reportReason.trim(),
      });
      setReportTargetMsg(null);
      setReportReason("");
      setNoticeMsg("Message reported to school moderators.");
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not submit report.");
    }
  }

  async function handleResolveReport(reportId: string, status: "REVIEWED" | "DISMISSED") {
    try {
      await postChatAction({ action: "RESOLVE_REPORT", reportId, status });
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update report.");
    }
  }

  // ===========================================================================
  // Built-in P2P WebRTC Video Classroom Helpers
  // ===========================================================================
  const cleanupLocalMediaAndPeers = useCallback(() => {
    for (const pc of peerMapRef.current.values()) {
      pc.close();
    }
    peerMapRef.current.clear();
    setRemoteStreams({});
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setCameraOn(false);
    setMicOn(false);
    setScreenOn(false);
  }, []);

  const ensureLocalMedia = useCallback(
    async (wantVideo: boolean, wantAudio: boolean): Promise<MediaStream | null> => {
      setMediaError(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera/microphone access requires HTTPS or localhost.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: wantVideo,
          audio: wantAudio,
        });
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setCameraOn(wantVideo);
        setMicOn(wantAudio);

        // Attach tracks to existing peer connections
        for (const pc of peerMapRef.current.values()) {
          for (const track of stream.getTracks()) {
            pc.addTrack(track, stream);
          }
        }
        return stream;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Permission denied or no camera/microphone found.";
        setMediaError(message);
        return null;
      }
    },
    [],
  );

  const getOrCreatePeer = useCallback(
    (sessionId: string, remoteUserId: string): RTCPeerConnection => {
      const existing = peerMapRef.current.get(remoteUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(STUN_SERVERS);
      peerMapRef.current.set(remoteUserId, pc);

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void postVideoAction({
            action: "SEND_SIGNAL",
            sessionId,
            toUserId: remoteUserId,
            type: "ICE",
            payload: { candidate: ev.candidate.toJSON() },
          }).catch(() => undefined);
        }
      };

      pc.ontrack = (ev) => {
        const [stream] = ev.streams;
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [remoteUserId]: stream }));
        }
      };

      return pc;
    },
    [],
  );

  async function handleStartVideoClass() {
    if (!selectedRoom) return;
    setErrorMsg(null);
    try {
      const data = await postVideoAction({
        action: "START_SESSION",
        roomId: selectedRoom.id,
        mode: startMode,
        maxPublishers: 6,
      });
      setActiveCallSession(data.session);
      setCallParticipants([data.participant]);
      await ensureLocalMedia(true, true);
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not start video class.");
    }
  }

  async function handleJoinVideoClass(session: VideoSessionRecord) {
    setErrorMsg(null);
    try {
      const data = await postVideoAction({
        action: "JOIN_SESSION",
        sessionId: session.id,
      });
      setActiveCallSession(data.session);
      setCallParticipants(data.participants);
      if (data.participant?.canPublish) {
        await ensureLocalMedia(true, true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not join video class.");
    }
  }

  async function handleLeaveVideoClass() {
    if (!activeCallSession) return;
    const sid = activeCallSession.id;
    cleanupLocalMediaAndPeers();
    setActiveCallSession(null);
    setCallParticipants([]);
    await postVideoAction({ action: "LEAVE_SESSION", sessionId: sid }).catch(() => undefined);
    await loadWorkspace();
  }

  async function handleEndVideoClass() {
    if (!activeCallSession) return;
    const sid = activeCallSession.id;
    cleanupLocalMediaAndPeers();
    setActiveCallSession(null);
    setCallParticipants([]);
    await postVideoAction({ action: "END_SESSION", sessionId: sid }).catch(() => undefined);
    await loadWorkspace();
  }

  async function handleToggleCamera() {
    const me = callParticipants.find((p) => p.userId === snapshot?.actorUserId);
    if (!me?.canPublish) return;
    if (!localStreamRef.current) {
      await ensureLocalMedia(true, micOn);
      return;
    }
    const next = !cameraOn;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCameraOn(next);
  }

  async function handleToggleMic() {
    const me = callParticipants.find((p) => p.userId === snapshot?.actorUserId);
    if (!me?.canPublish || me.isMutedByHost) return;
    if (!localStreamRef.current) {
      await ensureLocalMedia(cameraOn, true);
      return;
    }
    const next = !micOn;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicOn(next);
  }

  async function handleToggleScreenShare() {
    const me = callParticipants.find((p) => p.userId === snapshot?.actorUserId);
    if (!me?.canPublish) return;
    if (screenOn) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenOn(false);
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = screen;
      const track = screen.getVideoTracks()[0];
      if (!track) return;
      for (const pc of peerMapRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) {
          await sender.replaceTrack(track);
        }
      }
      track.onended = () => setScreenOn(false);
      setScreenOn(true);
    } catch {
      setMediaError("Screen share was cancelled or blocked by browser.");
    }
  }

  // Poll active call participants & exchange WebRTC SDP/ICE signals
  useEffect(() => {
    if (!activeCallSession || !snapshot) return;
    let cancelled = false;
    const sessionId = activeCallSession.id;
    const myId = snapshot.actorUserId;

    const tick = async () => {
      try {
        const res = await fetch(
          `/api/school/communications/video/${encodeURIComponent(sessionId)}/poll`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (cancelled || !res.ok || !data.success) return;

        if (data.session.status === "ENDED") {
          cleanupLocalMediaAndPeers();
          setActiveCallSession(null);
          setCallParticipants([]);
          setNoticeMsg("The teacher has ended the live class.");
          return;
        }

        setActiveCallSession(data.session);
        setCallParticipants(data.participants);

        // Initiate WebRTC offer deterministically (lower userId initiates)
        for (const p of data.participants as VideoSessionParticipantRecord[]) {
          if (p.userId === myId) continue;
          if (!peerMapRef.current.has(p.userId) && myId < p.userId) {
            const pc = getOrCreatePeer(sessionId, p.userId);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await postVideoAction({
              action: "SEND_SIGNAL",
              sessionId,
              toUserId: p.userId,
              type: "OFFER",
              payload: { sdp: offer },
            }).catch(() => undefined);
          }
        }

        // Process incoming signals
        for (const sig of data.signals as VideoSignalRecord[]) {
          if (sig.type === "HOST_CONTROL") {
            const ctrl = sig.payload.control;
            if (ctrl === "REMOVED") {
              cleanupLocalMediaAndPeers();
              setActiveCallSession(null);
              setErrorMsg("You were removed from the video session by the teacher.");
              return;
            }
            if (ctrl === "MUTE") {
              localStreamRef.current?.getAudioTracks().forEach((t) => {
                t.enabled = false;
              });
              setMicOn(false);
            }
            if (ctrl === "REVOKE_PUBLISH") {
              localStreamRef.current?.getTracks().forEach((t) => t.stop());
              localStreamRef.current = null;
              setCameraOn(false);
              setMicOn(false);
            }
            continue;
          }

          const pc = getOrCreatePeer(sessionId, sig.fromUserId);
          if (sig.type === "OFFER" && sig.payload.sdp) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(sig.payload.sdp as RTCSessionDescriptionInit),
            );
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await postVideoAction({
              action: "SEND_SIGNAL",
              sessionId,
              toUserId: sig.fromUserId,
              type: "ANSWER",
              payload: { sdp: answer },
            }).catch(() => undefined);
          } else if (sig.type === "ANSWER" && sig.payload.sdp) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(sig.payload.sdp as RTCSessionDescriptionInit),
            );
          } else if (sig.type === "ICE" && sig.payload.candidate) {
            await pc
              .addIceCandidate(new RTCIceCandidate(sig.payload.candidate as RTCIceCandidateInit))
              .catch(() => undefined);
          }
        }
      } catch {
        // Resilient polling
      }
    };

    void tick();
    const timer = setInterval(tick, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeCallSession, snapshot, cleanupLocalMediaAndPeers, getOrCreatePeer]);

  useEffect(() => {
    return () => {
      cleanupLocalMediaAndPeers();
    };
  }, [cleanupLocalMediaAndPeers]);

  if (loading) {
    return (
      <div className={`${CARD} p-8 text-center text-xs font-semibold text-[#4D5072] dark:text-[#9EA4C8]`}>
        Loading Real-Time Chat &amp; Video Classroom...
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className={`${CARD} p-8 text-center space-y-2`}>
        <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
          {errorMsg || "Unable to load Chat & Video workspace."}
        </p>
        <button
          type="button"
          onClick={() => void loadWorkspace()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const isModerator = snapshot.actorRole === "ADMIN" || snapshot.actorRole === "TEACHER";
  const filteredDmContacts = snapshot.eligibleDmContacts.filter(
    (c) =>
      c.name.toLowerCase().includes(dmSearch.trim().toLowerCase()) ||
      c.role.toLowerCase().includes(dmSearch.trim().toLowerCase()),
  );
  const myCallParticipant = callParticipants.find(
    (p) => p.userId === snapshot.actorUserId,
  );

  return (
    <div className="space-y-4">
      {/* Status Banners */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {noticeMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {noticeMsg}
          </span>
          <button type="button" onClick={() => setNoticeMsg(null)} aria-label="Dismiss notice">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Active P2P Video Classroom Panel (shown in Video tab or whenever in a call) */}
      {(initialMode === "video" || activeCallSession) && (
        <section className={`${CARD} p-5 space-y-4`} aria-label="Live P2P Video Classroom">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF] flex items-center gap-2">
                <Video className="h-4 w-4 text-[#7A38E5]" />
                {activeCallSession ? activeCallSession.title : "Live Video Classrooms (Free P2P WebRTC)"}
              </h2>
              <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                Zero-VPS browser WebRTC for small-group classes &amp; tutoring (up to 6 active publishers).
              </p>
            </div>
            {isModerator && !activeCallSession && selectedRoom && selectedRoom.type !== "DM" && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Video session mode"
                  value={startMode}
                  onChange={(e) => setStartMode(e.target.value as "LECTURE" | "INTERACTIVE")}
                  className="rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
                >
                  <option value="LECTURE">Lecture Mode (Teacher publishes)</option>
                  <option value="INTERACTIVE">Interactive Mode (Hand-raise)</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleStartVideoClass()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95"
                >
                  <Video className="h-3.5 w-3.5" />
                  Start Class in {selectedRoom.title}
                </button>
              </div>
            )}
          </div>

          {mediaError && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              {mediaError}
            </div>
          )}

          {!activeCallSession ? (
            <div className="grid gap-3 md:grid-cols-2">
              {snapshot.activeVideoSessions.length === 0 ? (
                <div className={`${SUBTLE} md:col-span-2 text-center py-8 text-xs text-[#4D5072] dark:text-[#9EA4C8]`}>
                  No live video classes active right now.{" "}
                  {isModerator
                    ? "Select a classroom below and click Start Class to begin."
                    : "When your teacher starts a live class, it will appear here."}
                </div>
              ) : (
                snapshot.activeVideoSessions.map((sess) => (
                  <div
                    key={sess.id}
                    className={`${SUBTLE} flex items-center justify-between gap-3`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                        <p className="text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                          {sess.title}
                        </p>
                      </div>
                      <p className="mt-1 text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                        Host: {sess.startedByName} · Mode: {sess.mode}
                        {sess.isLocked ? " · Locked" : ""}
                      </p>
                    </div>
                    {snapshot.actorRole !== "PARENT" && (
                      <button
                        type="button"
                        onClick={() => void handleJoinVideoClass(sess)}
                        className="rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#5E28C4]"
                      >
                        Join Live
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Video Grid */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="relative overflow-hidden rounded-2xl border border-[#7A38E5]/50 bg-[#0F172A] aspect-video flex items-center justify-center">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                  {!cameraOn && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F172A]/90 text-slate-200">
                      <VideoOff className="h-6 w-6 mb-1" />
                      <span className="text-xs font-semibold">
                        {myCallParticipant?.canPublish ? "Camera Off" : "Viewer Mode (Lecture)"}
                      </span>
                    </div>
                  )}
                  <div className="absolute bottom-2 left-2 rounded-lg bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
                    You ({snapshot.actorRole})
                  </div>
                </div>

                {callParticipants
                  .filter((p) => p.userId !== snapshot.actorUserId)
                  .map((p) => (
                    <RemoteVideoTile
                      key={p.userId}
                      stream={remoteStreams[p.userId]}
                      name={p.userName}
                      role={p.userRole}
                      isMutedByHost={p.isMutedByHost}
                    />
                  ))}
              </div>

              {/* Call Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 dark:border-[#232746] dark:bg-[#10122A]">
                <div className="flex flex-wrap items-center gap-2">
                  {myCallParticipant?.canPublish && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleToggleMic()}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                          micOn
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                        }`}
                      >
                        {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                        {micOn ? "Mic On" : "Mic Off"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleCamera()}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                          cameraOn
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                        }`}
                      >
                        {cameraOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
                        {cameraOn ? "Cam On" : "Cam Off"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleScreenShare()}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                          screenOn
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                        }`}
                      >
                        <MonitorUp className="h-3.5 w-3.5" />
                        {screenOn ? "Stop Share" : "Share Screen"}
                      </button>
                    </>
                  )}

                  {!isModerator && (
                    <button
                      type="button"
                      onClick={() =>
                        void postVideoAction({
                          action: "SET_HAND_RAISE",
                          sessionId: activeCallSession.id,
                          raised: !myCallParticipant?.handRaised,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                        myCallParticipant?.handRaised
                          ? "bg-amber-500 text-white"
                          : "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                      }`}
                    >
                      <Hand className="h-3.5 w-3.5" />
                      {myCallParticipant?.handRaised ? "Hand Raised" : "Raise Hand"}
                    </button>
                  )}

                  {isModerator && (
                    <button
                      type="button"
                      onClick={() =>
                        void postVideoAction({
                          action: "LOCK_SESSION",
                          sessionId: activeCallSession.id,
                          locked: !activeCallSession.isLocked,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 px-3 py-2 text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {activeCallSession.isLocked ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" /> Unlock
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" /> Lock
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleLeaveVideoClass()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    <PhoneOff className="h-3.5 w-3.5" />
                    Leave
                  </button>
                  {isModerator && (
                    <button
                      type="button"
                      onClick={() => void handleEndVideoClass()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-950"
                    >
                      End for All
                    </button>
                  )}
                </div>
              </div>

              {/* Teacher Participant Moderation Strip */}
              {isModerator && (
                <div className={SUBTLE}>
                  <p className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF] mb-2">
                    Participants ({callParticipants.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {callParticipants.map((p) => (
                      <div
                        key={p.userId}
                        className="flex items-center gap-2 rounded-xl border border-[#D6DBF0] bg-white px-2.5 py-1.5 text-[11px] dark:border-[#272B4D] dark:bg-[#141731]"
                      >
                        <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {p.userName}
                        </span>
                        {p.handRaised && (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            Hand Raised
                          </span>
                        )}
                        {p.userId !== snapshot.actorUserId && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void postVideoAction({
                                  action: "SET_PARTICIPANT_PUBLISH",
                                  sessionId: activeCallSession.id,
                                  targetUserId: p.userId,
                                  canPublish: !p.canPublish,
                                })
                              }
                              className="rounded-md bg-[#F0EBFE] px-2 py-0.5 font-bold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                            >
                              {p.canPublish ? "Revoke Mic/Cam" : "Allow Mic/Cam"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void postVideoAction({
                                  action: "REMOVE_PARTICIPANT",
                                  sessionId: activeCallSession.id,
                                  targetUserId: p.userId,
                                })
                              }
                              className="rounded-md bg-rose-50 px-2 py-0.5 font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Real-Time Chat Layout */}
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        {/* Left Sidebar: Rooms & DMs */}
        <aside className={`${CARD} p-4 space-y-3`} aria-label="Chat Rooms">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF] flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#7A38E5]" />
              Rooms &amp; DMs
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowDmModal(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F0EBFE] px-2.5 py-1.5 text-[11px] font-bold text-[#5B21B6] hover:opacity-90 dark:bg-[#1D183D] dark:text-[#C4B5FD]"
              >
                <Plus className="h-3 w-3" /> DM
              </button>
              {isModerator && (
                <button
                  type="button"
                  onClick={() => setShowGroupModal(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#E6F4FE] px-2.5 py-1.5 text-[11px] font-bold text-[#0369A1] hover:opacity-90 dark:bg-[#112238] dark:text-sky-300"
                >
                  <UserPlus className="h-3 w-3" /> Group
                </button>
              )}
            </div>
          </div>

          {isModerator && snapshot.reports.some((r) => r.status === "OPEN") && (
            <button
              type="button"
              onClick={() => setShowReportsDrawer(true)}
              className="w-full flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <span className="flex items-center gap-1.5">
                <Flag className="h-3.5 w-3.5" /> Open Reports
              </span>
              <span>{snapshot.reports.filter((r) => r.status === "OPEN").length}</span>
            </button>
          )}

          <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
            {snapshot.rooms.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                {snapshot.actorRole === "PARENT"
                  ? "Click + DM to message your child's teacher."
                  : "No chat rooms available yet."}
              </p>
            ) : (
              snapshot.rooms.map((room) => {
                const active = selectedRoom?.id === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setSelectedRoomId(room.id)}
                    className={`w-full text-left rounded-xl border px-3 py-2.5 transition ${
                      active
                        ? "border-[#7A38E5] bg-[#F0EBFE] dark:border-[#8B5CF6] dark:bg-[#1D183D]"
                        : "border-transparent bg-[#F5F7FD] hover:border-[#D6DBF0] dark:bg-[#10122A] dark:hover:border-[#272B4D]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {room.title}
                      </span>
                      <span className="shrink-0 rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-[#4D5072] dark:bg-[#141731] dark:text-[#9EA4C8]">
                        {room.type}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                      {room.lastMessage
                        ? `${room.lastMessage.senderName}: ${room.lastMessage.body}`
                        : `${room.memberCount} members`}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Panel: Message Feed */}
        <section className={`${CARD} flex flex-col min-h-[560px]`} aria-label="Chat Conversation">
          {!selectedRoom ? (
            <div className="flex flex-1 items-center justify-center p-8 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              Select a classroom or direct message to start chatting.
            </div>
          ) : (
            <>
              {/* Room Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE3F5] px-4 py-3 dark:border-[#232746]">
                <div>
                  <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF] flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#7A38E5]" />
                    {selectedRoom.title}
                    {selectedRoom.isLocked && (
                      <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                        Locked
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                    {selectedRoom.memberCount} participants ·{" "}
                    {selectedRoom.type === "DM"
                      ? "Private Direct Message"
                      : "Moderated School Room"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {selectedRoom.canStartVideo && !activeCallSession && !selectedRoom.activeVideoSession && (
                    <button
                      type="button"
                      onClick={() => void handleStartVideoClass()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#5E28C4]"
                    >
                      <Video className="h-3.5 w-3.5" /> Start Video
                    </button>
                  )}
                  {selectedRoom.activeVideoSession && !activeCallSession && selectedRoom.canJoinVideo && (
                    <button
                      type="button"
                      onClick={() => void handleJoinVideoClass(selectedRoom.activeVideoSession!)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Video className="h-3.5 w-3.5" /> Join Live Class
                    </button>
                  )}
                  {isModerator && (
                    <button
                      type="button"
                      onClick={() => void handleToggleRoomLock()}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#CAD0EB] px-2.5 py-1.5 text-xs font-bold text-[#1B1D45] dark:border-[#313761] dark:text-[#DCE1F9]"
                    >
                      {selectedRoom.isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                      {selectedRoom.isLocked ? "Unlock" : "Lock"}
                    </button>
                  )}
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[420px]">
                {hasMoreOlder && messages.length >= 50 && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => void handleLoadOlder()}
                      className="rounded-xl border border-[#CAD0EB] px-3 py-1 text-[11px] font-bold text-[#4D5072] hover:bg-[#F5F7FD] dark:border-[#313761] dark:text-[#9EA4C8] dark:hover:bg-[#10122A]"
                    >
                      Load older messages
                    </button>
                  </div>
                )}

                {loadingMessages ? (
                  <p className="text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                    Loading messages...
                  </p>
                ) : messages.length === 0 ? (
                  <p className="text-center py-10 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                    No messages in this room yet. Say hello!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === snapshot.actorUserId;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs ${
                            isMine
                              ? "bg-[#7A38E5] text-white"
                              : "border border-[#DFE3F5] bg-[#F5F7FD] text-[#1B1D45] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-3 text-[10px] opacity-85">
                            <span className="font-bold">
                              {msg.senderName} · {msg.senderRole}
                            </span>
                            <span>{formatTime(msg.createdAt)}</span>
                          </div>
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {msg.body}
                          </p>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[10px] text-[#4D5072] dark:text-[#9EA4C8]">
                          {(isModerator || isMine) && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMessage(msg.id)}
                              className="inline-flex items-center gap-0.5 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          )}
                          {isModerator && !isMine && (
                            <button
                              type="button"
                              onClick={() => void handleMuteMember(msg.senderId)}
                              className="inline-flex items-center gap-0.5 hover:text-amber-600 dark:hover:text-amber-400"
                            >
                              <VolumeX className="h-3 w-3" /> Mute 30m
                            </button>
                          )}
                          {!isMine && (
                            <button
                              type="button"
                              onClick={() => setReportTargetMsg(msg)}
                              className="inline-flex items-center gap-0.5 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Flag className="h-3 w-3" /> Report
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSendMessage}
                className="border-t border-[#DFE3F5] p-3 flex items-center gap-2 dark:border-[#232746]"
              >
                <input
                  type="text"
                  maxLength={2000}
                  disabled={!selectedRoom.canPost || sendingMessage}
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  placeholder={
                    selectedRoom.isMutedByMe
                      ? "You are muted in this room."
                      : selectedRoom.isLocked && !isModerator
                        ? "This room is locked."
                        : "Write a message (max 2000 chars)..."
                  }
                  className={INPUT}
                />
                <button
                  type="submit"
                  disabled={!selectedRoom.canPost || !draftMessage.trim() || sendingMessage}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 hover:bg-[#5E28C4]"
                >
                  <Send className="h-3.5 w-3.5" /> Send
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {/* New DM Modal */}
      {showDmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Start Direct Message"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className={`${CARD} w-full max-w-md p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Start Direct Message
              </h3>
              <button type="button" onClick={() => setShowDmModal(false)} aria-label="Close">
                <X className="h-4 w-4 text-[#4D5072] dark:text-[#9EA4C8]" />
              </button>
            </div>
            <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
              {snapshot.actorRole === "STUDENT"
                ? "Student policy: you can message your assigned teachers (student-to-student DMs are disabled)."
                : snapshot.actorRole === "PARENT"
                  ? "Parent policy: you can message your child's teachers directly."
                  : "Select any school member to start a direct message."}
            </p>
            <input
              type="text"
              value={dmSearch}
              onChange={(e) => setDmSearch(e.target.value)}
              placeholder="Search contacts..."
              className={INPUT}
            />
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {filteredDmContacts.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                  No eligible contacts found.
                </p>
              ) : (
                filteredDmContacts.map((c) => (
                  <button
                    key={c.userId}
                    type="button"
                    onClick={() => void handleCreateDm(c.userId)}
                    className="w-full flex items-center justify-between rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-left hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A]"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {c.name}
                      </p>
                      <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                        {c.subtitle}
                      </p>
                    </div>
                    <span className="rounded-md bg-[#F0EBFE] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                      {c.role}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Group Modal */}
      {showGroupModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Group Chat"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form onSubmit={handleCreateGroup} className={`${CARD} w-full max-w-md p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Create Group Chat
              </h3>
              <button type="button" onClick={() => setShowGroupModal(false)} aria-label="Close">
                <X className="h-4 w-4 text-[#4D5072] dark:text-[#9EA4C8]" />
              </button>
            </div>
            <input
              type="text"
              required
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder="Group title (e.g., Science Olympiad)"
              className={INPUT}
            />
            <div className="max-h-48 overflow-y-auto space-y-1.5">
              {snapshot.eligibleDmContacts.map((c) => {
                const checked = groupMemberIds.includes(c.userId);
                return (
                  <label
                    key={c.userId}
                    className="flex items-center gap-2 rounded-lg border border-[#DFE3F5] px-2.5 py-1.5 text-xs dark:border-[#232746]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setGroupMemberIds((prev) =>
                          checked ? prev.filter((id) => id !== c.userId) : [...prev, c.userId],
                        )
                      }
                    />
                    <span className="font-semibold text-[#08093B] dark:text-[#F3F5FF]">
                      {c.name}
                    </span>
                    <span className="text-[10px] text-[#4D5072] dark:text-[#9EA4C8]">
                      ({c.role})
                    </span>
                  </label>
                );
              })}
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#7A38E5] py-2 text-xs font-bold text-white"
            >
              Create Group
            </button>
          </form>
        </div>
      )}

      {/* Report Message Modal */}
      {reportTargetMsg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report Message"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form onSubmit={handleSubmitReport} className={`${CARD} w-full max-w-md p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Report Message
              </h3>
              <button type="button" onClick={() => setReportTargetMsg(null)} aria-label="Close">
                <X className="h-4 w-4 text-[#4D5072] dark:text-[#9EA4C8]" />
              </button>
            </div>
            <p className="rounded-xl bg-[#F5F7FD] p-2.5 text-xs text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
              &ldquo;{reportTargetMsg.body}&rdquo;
            </p>
            <textarea
              required
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain why this message should be reviewed..."
              className={INPUT}
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-rose-600 py-2 text-xs font-bold text-white"
            >
              Submit Report
            </button>
          </form>
        </div>
      )}

      {/* Reports Review Modal (Admin / Teacher) */}
      {showReportsDrawer && isModerator && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Moderation Reports"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className={`${CARD} w-full max-w-xl p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF] flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#7A38E5]" /> Chat Moderation Reports
              </h3>
              <button type="button" onClick={() => setShowReportsDrawer(false)} aria-label="Close">
                <X className="h-4 w-4 text-[#4D5072] dark:text-[#9EA4C8]" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto space-y-2">
              {snapshot.reports.map((rep) => (
                <div key={rep.id} className={`${SUBTLE} space-y-1.5`}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {rep.roomTitle || "Chat Room"} · Reported by {rep.reportedByName}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 font-bold dark:bg-[#141731]">
                      {rep.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#1B1D45] dark:text-[#DCE1F9]">
                    Message ({rep.messageSenderName}): &ldquo;{rep.messageBody}&rdquo;
                  </p>
                  <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                    Reason: {rep.reason}
                  </p>
                  {rep.status === "OPEN" && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep.id, "REVIEWED")}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Mark Reviewed
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep.id, "DISMISSED")}
                        className="rounded-lg bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-100"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
