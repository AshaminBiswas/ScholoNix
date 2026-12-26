"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneIncoming, PhoneOff, Video, VideoOff, Volume2, VolumeX } from "lucide-react";
import type RTKClient from "@cloudflare/realtimekit";
import type { CommsCallIncomingPayload } from "@scholonix/comms-contracts";

export interface ActiveCallUiState {
  callId: string;
  roomId: string;
  roomTitle: string;
  peerName: string;
  peerRole: string;
  callType: "AUDIO" | "VIDEO";
  direction: "OUTGOING" | "INCOMING";
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  meetingId: string;
  authToken: string;
  startedAtMs: number;
}

type RtkParticipant = ReturnType<RTKClient["participants"]["joined"]["toArray"]>[number];

interface PeerTileSnapshot {
  id: string;
  name: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  audioTrackId: string | null;
  audioTrack: MediaStreamTrack | null;
  participant: RtkParticipant;
}

function safeCatch(maybePromise: unknown, onErr?: () => void): void {
  if (
    maybePromise &&
    typeof (maybePromise as { catch?: unknown }).catch === "function"
  ) {
    void (maybePromise as Promise<unknown>).catch(() => {
      onErr?.();
    });
  }
}

function extractRealtimeKitClient(mod: unknown): typeof RTKClient {
  if (typeof mod === "function" && typeof (mod as { init?: unknown }).init === "function") {
    return mod as typeof RTKClient;
  }
  const rec = mod as { default?: unknown } | null | undefined;
  if (rec?.default) {
    return extractRealtimeKitClient(rec.default);
  }
  throw new Error("Could not load Cloudflare RealtimeKit SDK.");
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getInitials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

/**
 * Generates a gentle synthetic ringtone using Web Audio API (no external audio assets required).
 */
function useRingtone(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let stopped = false;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
    } catch {
      return;
    }

    const playChime = () => {
      if (stopped || !ctx) return;
      try {
        if (ctx.state === "suspended") {
          safeCatch(ctx.resume());
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.16);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.48);
      } catch {
        // Ignore browser autoplay restrictions before first gesture
      }
    };

    playChime();
    const timer = window.setInterval(playChime, 2200);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      safeCatch(ctx?.close());
    };
  }, [active]);
}

function useCallertune(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let stopped = false;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
    } catch {
      return;
    }

    const pulse = () => {
      if (stopped || !ctx) return;
      try {
        if (ctx.state === "suspended") {
          safeCatch(ctx.resume());
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.045, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.9);
      } catch {
        // Ignore autoplay restrictions
      }
    };

    pulse();
    const timer = window.setInterval(pulse, 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      safeCatch(ctx?.close());
    };
  }, [active]);
}

function WebCallVideoElement({
  mirror = false,
  onBind,
  onUnbind,
}: {
  mirror?: boolean;
  onBind: (el: HTMLVideoElement) => void;
  onUnbind: (el: HTMLVideoElement) => void;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    onBind(el);
    safeCatch(el.play?.());
    return () => {
      onUnbind(el);
    };
  }, [onBind, onUnbind]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className={`h-full w-full bg-slate-950 object-cover ${mirror ? "-scale-x-100" : ""}`}
    />
  );
}

function WebCallAudioElement({
  track,
  trackId,
  speakerMuted,
  retryTick,
  onAutoplayBlocked,
}: {
  track: MediaStreamTrack | null;
  trackId: string | null;
  speakerMuted: boolean;
  retryTick: number;
  onAutoplayBlocked: () => void;
}) {
  const ref = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!track || !trackId || typeof MediaStream === "undefined") {
      el.srcObject = null;
      return;
    }
    el.srcObject = new MediaStream([track]);
    el.muted = speakerMuted;
    el.volume = 1.0;
    safeCatch(el.play?.(), onAutoplayBlocked);
    return () => {
      el.srcObject = null;
    };
  }, [track, trackId, speakerMuted, retryTick, onAutoplayBlocked]);

  return <audio ref={ref} autoPlay playsInline muted={speakerMuted} className="hidden" />;
}

function PeerVideoCard({
  peer,
  callType,
  speakerMuted,
  retryTick,
  onAutoplayBlocked,
}: {
  peer: PeerTileSnapshot;
  callType: "AUDIO" | "VIDEO";
  speakerMuted: boolean;
  retryTick: number;
  onAutoplayBlocked: () => void;
}) {
  const onBind = useCallback(
    (el: HTMLVideoElement) => {
      peer.participant.registerVideoElement(el);
    },
    [peer.participant],
  );
  const onUnbind = useCallback(
    (el: HTMLVideoElement) => {
      peer.participant.deregisterVideoElement(el);
    },
    [peer.participant],
  );

  return (
    <div className="relative flex min-h-[240px] flex-1 basis-[260px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-slate-950">
      <WebCallAudioElement
        track={peer.audioEnabled ? peer.audioTrack : null}
        trackId={peer.audioEnabled ? peer.audioTrackId : null}
        speakerMuted={speakerMuted}
        retryTick={retryTick}
        onAutoplayBlocked={onAutoplayBlocked}
      />
      {callType === "VIDEO" && peer.videoEnabled ? (
        <WebCallVideoElement onBind={onBind} onUnbind={onUnbind} />
      ) : (
        <div className="flex flex-col items-center gap-3 p-6">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-2xl font-extrabold text-white ring-4 ring-cyan-300/30">
            {getInitials(peer.name)}
          </div>
          <p className="text-base font-bold text-white">{peer.name}</p>
          <p className="text-xs font-medium text-white/70">
            {peer.audioEnabled ? "Audio connected" : "Microphone muted"}
          </p>
        </div>
      )}
      <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
        {peer.audioEnabled ? (
          <Mic className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        ) : (
          <MicOff className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
        )}
        <span className="max-w-[160px] truncate">{peer.name}</span>
      </div>
    </div>
  );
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
  useRingtone(true);

  return (
    <div
      role="dialog"
      aria-live="assertive"
      aria-label="Incoming call"
      className="fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-3xl border border-cyan-300/60 bg-gradient-to-br from-[#080B63] via-[#1535D9] to-[#6815F5] p-5 text-white shadow-2xl dark:border-cyan-400/50"
    >
      <div className="flex items-center gap-3.5">
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15 ring-2 ring-cyan-300/60">
          <PhoneIncoming className="h-6 w-6 animate-pulse text-cyan-200" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">
            Incoming {incoming.callType === "VIDEO" ? "Video" : "Audio"} Call
          </p>
          <p className="truncate text-base font-extrabold">{incoming.caller.name}</p>
          <p className="truncate text-xs text-white/80">
            {incoming.caller.role} • {incoming.roomTitle}
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          onClick={onDecline}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-300"
        >
          <PhoneOff className="h-4 w-4" aria-hidden="true" />
          Decline
        </button>
        <button
          type="button"
          onClick={onAccept}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-300"
        >
          {incoming.callType === "VIDEO" ? (
            <Video className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Phone className="h-4 w-4" aria-hidden="true" />
          )}
          Accept
        </button>
      </div>
    </div>
  );
}

export function ActiveCallOverlay({
  call,
  onConnected,
  onEndCall,
}: {
  call: ActiveCallUiState;
  onConnected?: () => void;
  onEndCall: () => void;
}) {
  const [meeting, setMeeting] = useState<RTKClient | null>(null);
  const [joinedRoom, setJoinedRoom] = useState(false);
  const [peers, setPeers] = useState<PeerTileSnapshot[]>([]);
  const [muted, setMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(call.callType === "VIDEO");
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const endedRef = useRef(false);
  const onConnectedRef = useRef(onConnected);
  const onEndCallRef = useRef(onEndCall);
  onConnectedRef.current = onConnected;
  onEndCallRef.current = onEndCall;

  useCallertune(call.direction === "OUTGOING" && call.phase === "RINGING");

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsed(Math.max(0, Math.floor((Date.now() - call.startedAtMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [call.startedAtMs]);

  useEffect(() => {
    if (typeof window === "undefined" || !call.authToken) return;
    let cancelled = false;
    let activeClient: RTKClient | null = null;
    const boundPeerIds = new Set<string>();
    endedRef.current = false;

    const connectMeeting = async () => {
      try {
        setErrorMsg(null);
        setJoinedRoom(false);
        const coreMod = await import("@cloudflare/realtimekit");
        if (cancelled) return;

        const RealtimeKitClient = extractRealtimeKitClient(coreMod);
        let client: RTKClient;
        try {
          client = await RealtimeKitClient.init({
            authToken: call.authToken,
            defaults: {
              audio: true,
              video: call.callType === "VIDEO",
            },
          });
        } catch {
          try {
            client = await RealtimeKitClient.init({
              authToken: call.authToken,
              defaults: {
                audio: true,
                video: false,
              },
            });
          } catch {
            client = await RealtimeKitClient.init({
              authToken: call.authToken,
              defaults: {
                audio: false,
                video: false,
              },
            });
          }
        }
        if (cancelled) {
          safeCatch(client.leave("left"));
          return;
        }
        activeClient = client;

        const syncState = () => {
          if (cancelled) return;
          const joinedList = client.participants.joined.toArray();
          for (const peer of joinedList) {
            if (!boundPeerIds.has(peer.id)) {
              boundPeerIds.add(peer.id);
              peer.on("videoUpdate", syncState);
              peer.on("audioUpdate", syncState);
            }
          }
          if (joinedList.length > 0) {
            onConnectedRef.current?.();
          }
          setPeers(
            joinedList.map((p) => ({
              id: p.id,
              name: p.name || "Participant",
              audioEnabled: Boolean(p.audioEnabled),
              videoEnabled: Boolean(p.videoEnabled),
              audioTrackId: p.audioTrack?.id ?? null,
              audioTrack: p.audioTrack ?? null,
              participant: p,
            })),
          );
          setMuted(!client.self.audioEnabled);
          setVideoEnabled(Boolean(client.self.videoEnabled));
        };

        client.self.on("audioUpdate", syncState);
        client.self.on("videoUpdate", syncState);
        client.self.on("roomJoined", () => {
          if (!cancelled) {
            setJoinedRoom(true);
            syncState();
          }
        });
        client.self.on("autoplayError", () => {
          if (!cancelled) setNeedsAudioTap(true);
        });
        client.self.on("roomLeft", () => {
          if (!cancelled && !endedRef.current) {
            endedRef.current = true;
            onEndCallRef.current();
          }
        });
        client.participants.joined.on("participantJoined", syncState);
        client.participants.joined.on("participantLeft", (peer) => {
          boundPeerIds.delete(peer.id);
          syncState();
        });
        client.participants.joined.on("participantsUpdate", syncState);

        setMeeting(client);
        await client.join();
        if (cancelled) {
          safeCatch(client.leave("left"));
          return;
        }
        setJoinedRoom(true);
        syncState();
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error && err.message
              ? err.message
              : "Could not join Cloudflare RealtimeKit call.",
          );
        }
      }
    };

    void connectMeeting();

    return () => {
      cancelled = true;
      setMeeting(null);
      setJoinedRoom(false);
      setPeers([]);
      if (activeClient) {
        safeCatch(activeClient.leave("left"));
      }
    };
  }, [call.authToken, call.callType]);

  const bindSelf = useCallback(
    (el: HTMLVideoElement) => {
      meeting?.self.registerVideoElement(el, true);
    },
    [meeting],
  );
  const unbindSelf = useCallback(
    (el: HTMLVideoElement) => {
      meeting?.self.deregisterVideoElement(el, true);
    },
    [meeting],
  );

  const handleToggleMic = async () => {
    if (!meeting) return;
    try {
      if (meeting.self.audioEnabled) {
        await meeting.self.disableAudio();
      } else {
        await meeting.self.enableAudio();
      }
    } catch {
      // Ignore toggle error
    }
  };

  const handleToggleVideo = async () => {
    if (!meeting || call.callType !== "VIDEO") return;
    try {
      if (meeting.self.videoEnabled) {
        await meeting.self.disableVideo();
      } else {
        await meeting.self.enableVideo();
      }
    } catch {
      // Ignore toggle error
    }
  };

  const handleEnableAudio = () => {
    safeCatch(meeting?.self.playAudio?.());
    setNeedsAudioTap(false);
    setRetryTick((n) => n + 1);
  };

  const handleAutoplayBlocked = useCallback(() => {
    setNeedsAudioTap(true);
  }, []);

  const handleHangup = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    safeCatch(meeting?.leave("left"));
    onEndCallRef.current();
  };

  return (
    <div
      role="dialog"
      aria-label={`${call.callType === "VIDEO" ? "Video" : "Audio"} call with ${call.peerName}`}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 p-4 text-white backdrop-blur-md"
    >
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 rounded-2xl border border-white/15 bg-white/10 px-5 py-3 shadow-lg">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            {call.callType === "VIDEO" ? "Video Call" : "Audio Call"} • {call.phase}
          </span>
          <h3 className="truncate text-lg font-extrabold">{call.peerName}</h3>
          <p className="truncate text-xs text-white/75">
            {call.roomTitle} • {formatDuration(elapsed)} • Cloudflare Realtime
          </p>
        </div>

        <div className="flex items-center gap-2">
          {needsAudioTap ? (
            <button
              type="button"
              onClick={handleEnableAudio}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-amber-300"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Enable Audio
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleHangup}
            aria-label="End call"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-300"
          >
            <PhoneOff className="h-4 w-4" aria-hidden="true" />
            End Call
          </button>
        </div>
      </div>

      <div className="relative mx-auto mt-3 flex w-full max-w-5xl flex-1 items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-slate-900 p-4 shadow-2xl">
        {errorMsg ? (
          <div className="flex flex-col items-center gap-4 px-6 text-center">
            <p className="max-w-md text-sm font-semibold text-rose-300">{errorMsg}</p>
            <button
              type="button"
              onClick={handleHangup}
              className="rounded-xl bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25"
            >
              Close
            </button>
          </div>
        ) : !joinedRoom || !meeting ? (
          <div className="flex flex-col items-center gap-4">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-2xl font-extrabold shadow-2xl ring-4 ring-cyan-300/30">
              {getInitials(call.peerName)}
            </div>
            <p className="text-sm font-semibold text-white/80">
              {call.phase === "RINGING"
                ? "Ringing peer via Cloudflare RealtimeKit..."
                : "Joining Cloudflare RealtimeKit room..."}
            </p>
          </div>
        ) : (
          <div className="relative flex h-full w-full flex-col gap-3">
            {peers.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4">
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-2xl font-extrabold shadow-2xl ring-4 ring-cyan-300/30">
                  {getInitials(call.peerName)}
                </div>
                <p className="text-sm font-semibold text-white/80">
                  {call.phase === "RINGING"
                    ? "Ringing peer via Cloudflare RealtimeKit..."
                    : "In room — waiting for peer audio/video..."}
                </p>
              </div>
            ) : (
              <div className="flex flex-1 flex-wrap gap-3">
                {peers.map((peer) => (
                  <PeerVideoCard
                    key={peer.id}
                    peer={peer}
                    callType={call.callType}
                    speakerMuted={speakerMuted}
                    retryTick={retryTick}
                    onAutoplayBlocked={handleAutoplayBlocked}
                  />
                ))}
              </div>
            )}

            {call.callType === "VIDEO" && videoEnabled ? (
              <div className="absolute bottom-4 right-4 h-40 w-32 overflow-hidden rounded-2xl border-2 border-white/40 bg-slate-950 shadow-2xl">
                <WebCallVideoElement mirror onBind={bindSelf} onUnbind={unbindSelf} />
                <span className="absolute bottom-1.5 left-1.5 rounded-full bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-white">
                  You
                </span>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {meeting && !errorMsg ? (
        <div className="mx-auto mt-3 flex w-full max-w-5xl items-center justify-center gap-4 rounded-2xl border border-white/15 bg-white/10 px-5 py-3 shadow-lg">
          <button
            type="button"
            onClick={() => void handleToggleMic()}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white transition ${
              muted ? "bg-rose-500/40 hover:bg-rose-500/60" : "bg-white/15 hover:bg-white/25"
            }`}
          >
            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {muted ? "Unmute" : "Mute"}
          </button>

          {call.callType === "VIDEO" ? (
            <button
              type="button"
              onClick={() => void handleToggleVideo()}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white transition ${
                !videoEnabled
                  ? "bg-rose-500/40 hover:bg-rose-500/60"
                  : "bg-white/15 hover:bg-white/25"
              }`}
            >
              {videoEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
              {videoEnabled ? "Camera On" : "Camera Off"}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setSpeakerMuted((prev) => !prev)}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white transition ${
              speakerMuted ? "bg-rose-500/40 hover:bg-rose-500/60" : "bg-white/15 hover:bg-white/25"
            }`}
          >
            {speakerMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {speakerMuted ? "Speaker Off" : "Speaker"}
          </button>

          <button
            type="button"
            onClick={handleHangup}
            className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-700"
          >
            <PhoneOff className="h-4 w-4" />
            End Call
          </button>
        </div>
      ) : null}
    </div>
  );
}
