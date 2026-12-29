"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Maximize2, MessageSquare, Phone, PhoneIncoming, PhoneOff, Send, Users, Video, Volume2, VolumeX, X } from "lucide-react";
import {
  installWebAudioSelfPlaybackGuard,
  type CommsCallIncomingPayload,
  type CommsIceServerDTO,
  type CommsMessageDTO,
  type CommsRealtimeClient,
  type CommsRtcProvider,
} from "@scholonix/comms-contracts";
import { WebRtcP2PStage } from "./webrtc-p2p-stage";

const RtkMeetingStage = dynamic(
  () => import("./rtk-meeting-stage").then((mod) => mod.RtkMeetingStage),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#090C1D] text-xs font-semibold text-slate-300">
        Loading Cloudflare RealtimeKit call...
      </div>
    ),
  },
);

export interface ActiveCallUiState {
  callId: string;
  roomId: string;
  roomTitle: string;
  peerName: string;
  peerRole: string;
  peerUserId?: string;
  callType: "AUDIO" | "VIDEO";
  direction: "OUTGOING" | "INCOMING";
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  rtcProvider?: CommsRtcProvider;
  meetingId: string;
  authToken: string;
  iceServers?: CommsIceServerDTO[];
  startedAtMs: number;
  isGroup?: boolean;
  startedByCurrentUser?: boolean;
}

export function preloadWebCallSdk(): void {
  if (typeof window === "undefined") return;
  installWebAudioSelfPlaybackGuard();
  void import("./rtk-meeting-stage").catch(() => {});
  void import("@cloudflare/realtimekit-ui-addons/video-background").catch(() => {});
}

export function unlockBrowserAudioGesture(): void {
  if (typeof window === "undefined") return;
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
      window.setTimeout(() => void ctx.close().catch(() => {}), 150);
    }
  } catch {
    // Ignore autoplay gesture unlock failures on constrained devices
  }
}

export function IncomingCallBanner({
  incoming,
  onAccept,
  onDecline,
}: {
  incoming: CommsCallIncomingPayload;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const isGroup = incoming.scope === "GROUP" || incoming.scope === "CLASS";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Incoming Call"
      className="fixed bottom-6 right-6 z-50 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#D6DBF0] bg-white p-4 text-[#08093B] shadow-2xl dark:border-[#6815F5]/60 dark:bg-[#0D1036] dark:text-white"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-white shadow-md">
          {incoming.callType === "VIDEO" ? (
            <Video className="h-5 w-5" aria-hidden="true" />
          ) : (
            <PhoneIncoming className="h-5 w-5 animate-pulse" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6815F5] dark:text-cyan-300">
            {isGroup ? "P2C Group" : "P2P"} {incoming.callType} Call · {incoming.caller.role}
          </p>
          <p className="truncate text-sm font-extrabold">{incoming.caller.name}</p>
          <p className="truncate text-xs text-[#4D5072] dark:text-[#9EA4C8]">
            {incoming.roomTitle}
          </p>
        </div>
      </div>

      <div className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            unlockBrowserAudioGesture();
            onAccept();
          }}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          {isGroup ? "Join Call" : "Answer"}
        </button>
        <button
          type="button"
          onClick={onDecline}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700"
        >
          <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
          {isGroup ? "Dismiss" : "Decline"}
        </button>
      </div>
    </div>
  );
}

function CallTimer({ startedAtMs }: { startedAtMs: number }) {
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [startedAtMs]);
  const m = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const s = String(elapsedSec % 60).padStart(2, "0");
  return (
    <span className="tabular-nums text-xs font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
      {m}:{s}
    </span>
  );
}

export function ActiveCallOverlay({
  call,
  socket = null,
  messages = [],
  currentUserId = "",
  onSendInCallMessage,
  onConnected,
  onEndCall,
}: {
  call: ActiveCallUiState;
  socket?: CommsRealtimeClient | null;
  messages?: CommsMessageDTO[];
  currentUserId?: string;
  onSendInCallMessage?: (text: string) => void;
  onConnected: () => void;
  onEndCall: (reason?: string) => void;
}) {
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [minimized, setMinimized] = useState(false);
  const [liveExtraMessages, setLiveExtraMessages] = useState<CommsMessageDTO[]>([]);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const chatDrawerOpenRef = useRef(chatDrawerOpen);
  chatDrawerOpenRef.current = chatDrawerOpen;
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatDrawerOpen) {
      setChatUnreadCount(0);
      chatEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
    }
  }, [chatDrawerOpen]);

  useEffect(() => {
    setLiveExtraMessages([]);
    setChatUnreadCount(0);
  }, [call.roomId]);

  useEffect(() => {
    if (!socket || !call.roomId) return;
    socket.emit("conversation:join", { roomId: call.roomId });
    const handleNew = (payload: { roomId: string; message: CommsMessageDTO }) => {
      if (payload.roomId !== call.roomId) return;
      const msg = payload.message;
      if (!msg || msg.messageType === "CALL_EVENT") return;
      setLiveExtraMessages((prev) =>
        prev.some((existing) => existing.id === msg.id) ? prev : [...prev.slice(-49), msg],
      );
      if (!chatDrawerOpenRef.current && (!currentUserId || msg.senderId !== currentUserId)) {
        setChatUnreadCount((c) => Math.min(99, c + 1));
      }
    };
    socket.on("message:new", handleNew);
    return () => {
      socket.off("message:new", handleNew);
    };
  }, [call.roomId, currentUserId, socket]);

  const inCallMessages = useMemo(() => {
    const byId = new Map<string, CommsMessageDTO>();
    for (const m of messages) {
      if (m.messageType !== "CALL_EVENT") byId.set(m.id, m);
    }
    for (const m of liveExtraMessages) {
      if (m.messageType !== "CALL_EVENT") byId.set(m.id, m);
    }
    return Array.from(byId.values())
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-50);
  }, [liveExtraMessages, messages]);

  useEffect(() => {
    if (chatDrawerOpen) {
      chatEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
    }
  }, [chatDrawerOpen, inCallMessages.length]);
  const isGroup =
    call.isGroup || call.peerRole === "CLASS" || call.peerRole === "GROUP" || call.callId.startsWith("group:");
  const useRealtimeKit =
    isGroup ||
    call.rtcProvider === "REALTIMEKIT" ||
    (!call.rtcProvider && Boolean(call.meetingId && call.authToken));

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    if (onSendInCallMessage) {
      onSendInCallMessage(trimmed);
    } else if (socket) {
      socket.emit("message:send", {
        roomId: call.roomId,
        messageType: "TEXT",
        body: trimmed,
      });
    }
    setChatDraft("");
  };

  return (
    <>
      {minimized && (
        <div
          role="region"
          aria-label="Minimized active call"
          className="fixed bottom-5 right-5 z-50 flex w-[320px] max-w-[calc(100vw-2rem)] items-center justify-between gap-2.5 rounded-2xl border border-emerald-500/50 bg-white px-3.5 py-2.5 text-[#08093B] shadow-2xl dark:bg-[#0D1036] dark:text-white"
        >
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-emerald-500" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-extrabold">{call.peerName}</p>
              <div className="flex items-center gap-1.5 text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                <span>{call.callType === "VIDEO" ? "Video" : "Voice"}</span>
                <span>•</span>
                {call.phase === "CONNECTED" ? (
                  <CallTimer startedAtMs={call.startedAtMs} />
                ) : (
                  <span>{call.phase === "RINGING" ? "Ringing..." : "Connecting..."}</span>
                )}
              </div>
            </div>
            <Maximize2 className="h-4 w-4 shrink-0 text-[#6815F5] dark:text-cyan-300" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onEndCall("USER_HANGUP")}
            aria-label="End minimized call"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white hover:bg-rose-700"
          >
            <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Active ${call.callType.toLowerCase()} call`}
        className={`fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-hidden bg-[#FCFDFE] dark:bg-[#070922] ${
          minimized ? "hidden" : ""
        }`}
      >
        {/* Clean Top Status Bar ONLY (Minimize toggle + peer metadata; action buttons live in bottom menu bar!) */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D6DBF0] bg-white px-3 py-2 text-[#08093B] shadow-xs sm:px-4 sm:py-2.5 dark:border-[#272B4D] dark:bg-[#0D1036] dark:text-white">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Minimize call"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-white dark:hover:bg-[#1E2247]"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-white">
            {isGroup ? (
              <Users className="h-4 w-4" aria-hidden="true" />
            ) : call.callType === "VIDEO" ? (
              <Video className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Phone className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="shrink-0 rounded-md bg-[#F0EBFE] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-[#5B21B6] dark:bg-[#1D183D] dark:text-cyan-300">
                {isGroup ? "P2C Group Call" : "P2P Direct"}
              </span>
              <span className="truncate text-sm font-extrabold">{call.peerName}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              <span className="truncate">{call.roomTitle}</span>
              <span>•</span>
              {call.phase === "CONNECTED" ? (
                <CallTimer startedAtMs={call.startedAtMs} />
              ) : (
                <span className="font-semibold text-emerald-600 dark:text-emerald-300">
                  {call.phase === "RINGING" ? "Ringing..." : "Connecting..."}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 w-full overflow-hidden">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {useRealtimeKit ? (
            <>
              <div className="relative flex min-h-0 flex-1 w-full flex-col overflow-hidden">
                <RtkMeetingStage
                  authToken={call.authToken}
                  callType={call.callType}
                  peerName={call.peerName}
                  roomTitle={call.roomTitle}
                  phase={call.phase}
                  speakerMuted={speakerMuted}
                  onConnected={onConnected}
                  onEndCall={onEndCall}
                />
              </div>
              {/* Bottom supplementary bar for Group Calls (RealtimeKit already renders Mic/Cam/Chat/Settings in its bottom rtk-controlbar) */}
              <nav
                aria-label="Group call bottom bar"
                className="flex shrink-0 flex-wrap items-center justify-center gap-2.5 border-t-2 border-[#D6DBF0] bg-white px-4 py-2.5 dark:border-[#272B4D] dark:bg-[#0D1036]"
              >
                <button
                  type="button"
                  onClick={() => setSpeakerMuted((prev) => !prev)}
                  aria-pressed={speakerMuted}
                  aria-label={speakerMuted ? "Unmute loudspeaker" : "Mute loudspeaker"}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                    speakerMuted
                      ? "border-amber-400/60 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/50 dark:bg-amber-950/50 dark:text-amber-200"
                      : "border-[#D6DBF0] bg-[#F5F7FD] text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-slate-100"
                  }`}
                >
                  {speakerMuted ? (
                    <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{speakerMuted ? "Speaker Off" : "Loudspeaker"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setChatDrawerOpen((prev) => !prev)}
                  aria-pressed={chatDrawerOpen}
                  aria-label="Toggle in-call chat"
                  className="relative inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] px-3.5 py-2 text-xs font-bold text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-slate-100"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Room Chat</span>
                  {chatUnreadCount > 0 && !chatDrawerOpen && (
                    <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                      {chatUnreadCount > 9 ? "9+" : chatUnreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onEndCall("USER_HANGUP")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700"
                >
                  <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                  {isGroup && !call.startedByCurrentUser ? "Leave Call" : "End Call"}
                </button>
              </nav>
            </>
          ) : (
            <WebRtcP2PStage
              callId={call.callId}
              roomId={call.roomId}
              callType={call.callType}
              peerName={call.peerName}
              peerRole={call.peerRole}
              peerUserId={call.peerUserId}
              isCaller={Boolean(call.startedByCurrentUser ?? call.direction === "OUTGOING")}
              phase={call.phase}
              iceServers={call.iceServers}
              speakerMuted={speakerMuted}
              onToggleSpeakerMute={() => setSpeakerMuted((prev) => !prev)}
              onOpenChat={() => setChatDrawerOpen((prev) => !prev)}
              chatOpen={chatDrawerOpen}
              socket={socket}
              onConnected={onConnected}
              onEndCall={onEndCall}
            />
          )}
        </div>

        {/* Slide-over In-Call Chat Panel */}
        {chatDrawerOpen && (
          <aside
            aria-label="In-call chat"
            className="flex h-full w-80 max-w-[85vw] shrink-0 flex-col border-l border-[#D6DBF0] bg-white text-[#08093B] shadow-xl dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#F3F5FF]"
          >
            <div className="flex items-center justify-between border-b border-[#D6DBF0] px-3.5 py-2.5 dark:border-[#272B4D]">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#6815F5] dark:text-cyan-300">
                In-Call Chat
              </span>
              <button
                type="button"
                onClick={() => setChatDrawerOpen(false)}
                aria-label="Close in-call chat"
                className="rounded-lg p-1 text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#9EA4C8] dark:hover:bg-[#1E2247]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {inCallMessages.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                  Send a message without leaving the call.
                </p>
              ) : (
                inCallMessages.map((m) => {
                  const mine = Boolean(currentUserId && m.senderId === currentUserId);
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs ${
                          mine
                            ? "bg-[#6815F5] text-white"
                            : "border border-[#D6DBF0] bg-[#F5F7FD] text-[#08093B] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF]"
                        }`}
                      >
                        {!mine && (
                          <p className="mb-0.5 text-[10px] font-extrabold opacity-75">
                            {m.senderName}
                          </p>
                        )}
                        <p className="break-words">{m.body}</p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>
            <form
              onSubmit={handleSubmitChat}
              className="flex items-center gap-2 border-t border-[#D6DBF0] p-2.5 dark:border-[#272B4D]"
            >
              <input
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Type message..."
                className="min-w-0 flex-1 rounded-xl border border-[#CAD0EB] bg-[#F5F7FD] px-3 py-2 text-xs text-[#08093B] focus:outline-none dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
              />
              <button
                type="submit"
                aria-label="Send chat message"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#6815F5] text-white hover:bg-[#5811D4]"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </aside>
        )}
      </div>
    </div>
    </>
  );
}
