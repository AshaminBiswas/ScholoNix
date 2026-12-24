"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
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
  startedAtMs: number;
  mediaStatus?: string;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Generates a gentle synthetic ringtone using Web Audio API (no external audio assets required).
 */
function useRingtone(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let stopped = false;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
    } catch {
      return;
    }

    const playPulse = () => {
      if (stopped || !ctx) return;
      try {
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        const note = (
          freq: number,
          offset: number,
          dur: number,
          type: OscillatorType = "triangle",
          peak = 0.17,
        ) => {
          if (!ctx || stopped) return;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, ctx.currentTime + offset);
          gain.gain.setValueAtTime(0.001, ctx.currentTime + offset);
          gain.gain.exponentialRampToValueAtTime(peak, ctx.currentTime + offset + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + offset);
          osc.stop(ctx.currentTime + offset + dur + 0.02);
        };
        // Upbeat major-pentatonic incoming ringtone hook
        note(523.25, 0.0, 0.16, "triangle", 0.18);
        note(659.25, 0.14, 0.16, "triangle", 0.18);
        note(783.99, 0.28, 0.16, "triangle", 0.19);
        note(1046.5, 0.42, 0.28, "sine", 0.2);
        note(783.99, 0.72, 0.16, "triangle", 0.17);
        note(1046.5, 0.88, 0.34, "sine", 0.21);
        note(130.81, 0.0, 0.22, "sine", 0.12);
        note(196.0, 0.42, 0.22, "sine", 0.12);
        note(130.81, 0.72, 0.22, "sine", 0.12);
      } catch {
        // Ignore autoplay restrictions
      }
    };

    playPulse();
    const timer = window.setInterval(playPulse, 1750);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      void ctx?.close().catch(() => {});
    };
  }, [active]);
}

/**
 * Classic outgoing ringing callertune (dual-tone 440 + 480 Hz ringback) heard while waiting
 * for the callee to answer.
 */
function useCallertune(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let stopped = false;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    } catch {
      return;
    }

    const playRingback = () => {
      if (stopped || !ctx) return;
      try {
        if (ctx.state === "suspended") void ctx.resume().catch(() => {});
        const start = ctx.currentTime;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.09, start + 0.04);
        gain.gain.setValueAtTime(0.09, start + 1.15);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 1.25);
        gain.connect(ctx.destination);
        for (const freq of [440, 480]) {
          const osc = ctx.createOscillator();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, start);
          osc.connect(gain);
          osc.start(start);
          osc.stop(start + 1.28);
        }
      } catch {
        // Ignore autoplay restrictions
      }
    };

    playRingback();
    const timer = window.setInterval(playRingback, 3200);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      void ctx?.close().catch(() => {});
    };
  }, [active]);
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
  localStream,
  remoteStream,
  audioMuted,
  videoEnabled,
  screenSharing,
  speakerMuted,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onToggleSpeaker,
  onSwitchCamera,
  onEndCall,
}: {
  call: ActiveCallUiState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  audioMuted: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  speakerMuted: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onToggleSpeaker: () => void;
  onSwitchCamera: () => void;
  onEndCall: () => void;
}) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  useCallertune(call.direction === "OUTGOING" && call.phase === "RINGING");

  useEffect(() => {
    const el = localVideoRef.current;
    if (el && localStream && el.srcObject !== localStream) {
      el.srcObject = localStream;
      el.muted = true;
      void el.play().catch(() => {});
    }
  }, [localStream]);

  useEffect(() => {
    const vid = remoteVideoRef.current;
    if (vid && remoteStream) {
      if (vid.srcObject !== remoteStream) vid.srcObject = remoteStream;
      // Mute the <video> element itself; dedicated <audio> plays voice cleanly without double-audio
      vid.muted = true;
      void vid.play().catch(() => {});
    }
    const aud = remoteAudioRef.current;
    if (!aud || !remoteStream) return;
    for (const t of remoteStream.getAudioTracks()) {
      t.enabled = true;
    }
    if (aud.srcObject !== remoteStream) {
      aud.srcObject = remoteStream;
    }
    aud.volume = 0.9;
    aud.muted = speakerMuted;
    const tryPlay = () => {
      void aud
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch((err: unknown) => {
          const name = err instanceof Error ? err.name : "";
          // Ignore AbortError caused when video track arrives right after audio track
          if (name !== "AbortError" && !speakerMuted) setAutoplayBlocked(true);
        });
    };
    tryPlay();
    aud.oncanplay = tryPlay;
    return () => {
      aud.oncanplay = null;
    };
  }, [remoteStream, speakerMuted]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsed(Math.max(0, Math.floor((Date.now() - call.startedAtMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [call.startedAtMs]);

  return (
    <div
      role="dialog"
      aria-label="Active call"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-br from-[#070922] via-[#11153A] to-[#23104C] p-6 text-white"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            {call.callType === "VIDEO" ? "Video Call" : "Audio Call"} • {call.phase}
          </p>
          <h2 className="truncate text-xl font-extrabold">{call.peerName}</h2>
          <p className="text-xs text-white/75">
            {call.peerRole} • {formatDuration(elapsed)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-200">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Encrypted WebRTC
          </span>
          {call.mediaStatus ? (
            <span className="text-[10px] font-medium text-white/60">{call.mediaStatus}</span>
          ) : null}
        </div>
      </div>

      <div className="relative my-6 flex flex-1 items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-black/40">
        {/* Dedicated visually-hidden (not display:none) remote audio element for reliable Chrome/Safari playback */}
        {remoteStream && (
          <audio
            ref={remoteAudioRef}
            autoPlay
            playsInline
            className="sr-only"
          />
        )}
        {autoplayBlocked && (
          <button
            type="button"
            onClick={() => {
              const aud = remoteAudioRef.current;
              if (aud) {
                aud.muted = false;
                aud.volume = 0.9;
                void aud.play().then(() => setAutoplayBlocked(false)).catch(() => {});
              }
            }}
            className="absolute top-4 z-20 inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg hover:bg-amber-300"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            Tap to enable call audio
          </button>
        )}
        {call.callType === "VIDEO" && remoteStream ? (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-3xl font-extrabold shadow-2xl ring-4 ring-cyan-300/30">
              {call.peerName.slice(0, 2).toUpperCase()}
            </div>
            <p className="text-sm font-semibold text-white/80">
              {call.phase === "CONNECTED" ? "Connected" : "Calling..."}
            </p>
          </div>
        )}

        {call.callType === "VIDEO" && localStream && (
          <div className="absolute bottom-4 right-4 h-36 w-28 overflow-hidden rounded-2xl border border-white/25 bg-slate-900 shadow-xl sm:h-40 sm:w-52">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
          </div>
        )}
      </div>

      <div className="mx-auto flex flex-wrap items-center justify-center gap-3 rounded-full border border-white/15 bg-white/10 px-5 py-3 backdrop-blur-xl">
        <button
          type="button"
          onClick={onToggleAudio}
          aria-label={audioMuted ? "Unmute microphone" : "Mute microphone"}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            audioMuted ? "bg-rose-500 text-white" : "bg-white/15 text-white hover:bg-white/25"
          }`}
        >
          {audioMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        {call.callType === "VIDEO" && (
          <>
            <button
              type="button"
              onClick={onToggleVideo}
              aria-label={videoEnabled ? "Turn off camera" : "Turn on camera"}
              className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                !videoEnabled ? "bg-rose-500 text-white" : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {videoEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={onToggleScreenShare}
              aria-label={screenSharing ? "Stop screen share" : "Share screen"}
              className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                screenSharing ? "bg-cyan-500 text-slate-950" : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <MonitorUp className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={onSwitchCamera}
              aria-label="Switch camera"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
            >
              <RefreshCw className="h-5 w-5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onToggleSpeaker}
          aria-label={speakerMuted ? "Unmute speaker" : "Mute speaker"}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            speakerMuted ? "bg-amber-500 text-slate-950" : "bg-white/15 text-white hover:bg-white/25"
          }`}
        >
          {speakerMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={onEndCall}
          aria-label="End call"
          className="flex h-12 items-center gap-2 rounded-full bg-rose-600 px-5 text-xs font-bold text-white shadow-lg transition hover:bg-rose-700"
        >
          <PhoneOff className="h-5 w-5" />
          End
        </button>
      </div>
    </div>
  );
}
