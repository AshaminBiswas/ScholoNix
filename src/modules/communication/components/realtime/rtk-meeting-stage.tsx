"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRealtimeKitClient } from "@cloudflare/realtimekit-react";
import { RtkMeeting, registerAddons, type UIConfig } from "@cloudflare/realtimekit-react-ui";
import { Loader2, Phone } from "lucide-react";

export interface RtkMeetingStageProps {
  authToken: string;
  callType: "AUDIO" | "VIDEO";
  peerName: string;
  roomTitle?: string;
  phase?: "RINGING" | "CONNECTING" | "CONNECTED";
  speakerMuted?: boolean;
  onConnected?: () => void;
  onEndCall: (reason?: string) => void;
}

const BOTTOM_BAR_STYLES_OVERRIDE = {
  "rtk-header": {
    display: "none",
    height: "0px",
  },
  "rtk-header.sm": {
    display: "none",
    height: "0px",
  },
  "rtk-stage": {
    display: "flex",
    flex: "1 1 0%",
    minHeight: "0px",
    height: "100%",
    width: "100%",
  },
  "rtk-grid": {
    flex: "1 1 0%",
    height: "100%",
    width: "100%",
  },
  "rtk-controlbar": {
    marginTop: "auto",
    borderTop: "1px solid rgba(255, 255, 255, 0.16)",
    paddingTop: "10px",
    paddingBottom: "10px",
  },
  "rtk-controlbar.sm": {
    marginTop: "auto",
    borderTop: "1px solid rgba(255, 255, 255, 0.16)",
    paddingTop: "10px",
    paddingBottom: "10px",
  },
  "rtk-controlbar.md": {
    marginTop: "auto",
    borderTop: "1px solid rgba(255, 255, 255, 0.16)",
    paddingTop: "10px",
    paddingBottom: "10px",
  },
};

function applyBottomControlBarLayout(base?: UIConfig): UIConfig {
  const existingStyles = (base?.styles ?? {}) as Record<string, Record<string, string>>;
  const mergedStyles: Record<string, Record<string, string>> = { ...existingStyles };
  for (const [selector, rules] of Object.entries(BOTTOM_BAR_STYLES_OVERRIDE)) {
    mergedStyles[selector] = { ...(existingStyles[selector] ?? {}), ...rules };
  }
  return {
    ...(base ?? {}),
    styles: mergedStyles,
  } as UIConfig;
}

const BASE_BOTTOM_BAR_CONFIG = applyBottomControlBarLayout();

const DEFAULT_BACKGROUND_IMAGES = [
  "https://assets.dyte.io/backgrounds/bg_0.jpg",
  "https://assets.dyte.io/backgrounds/bg_1.jpg",
  "https://assets.dyte.io/backgrounds/bg_2.jpg",
];

function isVideoBackgroundEnvSupported(): boolean {
  if (typeof document === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  try {
    const ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/i.test(ua)) {
      return false;
    }
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2", {}) || canvas.getContext("webgl", {}));
  } catch {
    return false;
  }
}

// StrictMode-safe leave timers & once-per-meeting guard so React 19 StrictMode remounts
// or RINGING->CONNECTED transitions never disconnect, and hangup never leaves twice.
const pendingMeetingLeaveTimers = new WeakMap<object, ReturnType<typeof setTimeout>>();
const leftMeetings = new WeakSet<object>();

function cancelPendingMeetingLeave(meetingObj: unknown): void {
  if (!meetingObj || typeof meetingObj !== "object") return;
  const timer = pendingMeetingLeaveTimers.get(meetingObj);
  if (timer !== undefined) {
    clearTimeout(timer);
    pendingMeetingLeaveTimers.delete(meetingObj);
  }
}

function leaveMeetingSafely(meetingObj: { leave?: () => Promise<unknown> } | null | undefined): void {
  if (!meetingObj || typeof meetingObj !== "object") return;
  cancelPendingMeetingLeave(meetingObj);
  if (leftMeetings.has(meetingObj)) return;
  leftMeetings.add(meetingObj);
  if (typeof meetingObj.leave === "function") {
    void Promise.resolve(meetingObj.leave()).catch(() => {});
  }
}

function scheduleStrictModeSafeLeave(meetingObj: { leave: () => Promise<unknown> }): void {
  cancelPendingMeetingLeave(meetingObj);
  if (leftMeetings.has(meetingObj)) return;
  const timer = setTimeout(() => {
    pendingMeetingLeaveTimers.delete(meetingObj);
    leaveMeetingSafely(meetingObj);
  }, 100);
  pendingMeetingLeaveTimers.set(meetingObj, timer);
}

function syncShadowParticipantAudioMuted(root: Element | null | undefined, muted: boolean): void {
  if (!root) return;
  const visit = (node: Element | ShadowRoot) => {
    const elements = node.querySelectorAll("*");
    for (const child of Array.from(elements)) {
      if (child.tagName.toLowerCase() === "rtk-participants-audio") {
        const audioObj = (child as { audio?: { audio?: HTMLAudioElement } }).audio;
        if (audioObj?.audio) {
          audioObj.audio.muted = muted;
        }
      }
      if (child instanceof HTMLAudioElement) {
        child.muted = muted;
      }
      if (child.shadowRoot) {
        visit(child.shadowRoot);
      }
    }
  };
  visit(root);
}

/**
 * Browser-only Cloudflare RealtimeKit `<RtkMeeting>` integration modeled on `learnly-main`,
 * handling WebRTC audio/video playback, device switching, camera->audio fallback, and
 * video background effects natively inside Cloudflare's official React UI Kit.
 */
export function RtkMeetingStage({
  authToken,
  callType,
  peerName,
  phase = "CONNECTED",
  speakerMuted = false,
  onConnected,
  onEndCall,
}: RtkMeetingStageProps) {
  const [meeting, initMeeting] = useRealtimeKitClient();
  const [customConfig, setCustomConfig] = useState<UIConfig>(BASE_BOTTOM_BAR_CONFIG);
  const [initError, setInitError] = useState<string | null>(null);

  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const initializedTokenRef = useRef<string | null>(null);
  const activatedMediaForMeetingRef = useRef<object | null>(null);
  const isMountedRef = useRef(true);

  const onConnectedRef = useRef(onConnected);
  const onEndCallRef = useRef(onEndCall);
  const phaseRef = useRef(phase);
  const speakerMutedRef = useRef(speakerMuted);
  const endedRef = useRef(false);

  onConnectedRef.current = onConnected;
  onEndCallRef.current = onEndCall;
  phaseRef.current = phase;
  speakerMutedRef.current = speakerMuted;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const trimmedToken = authToken.trim();
    if (!trimmedToken || initializedTokenRef.current === trimmedToken) return;

    let cancelled = false;
    initializedTokenRef.current = trimmedToken;
    endedRef.current = false;
    setInitError(null);

    const connectWithFallback = async (): Promise<unknown> => {
      try {
        return await initMeeting({
          authToken: trimmedToken,
          defaults: {
            audio: true,
            video: callType === "VIDEO",
          },
        });
      } catch (primaryErr) {
        if (callType === "VIDEO") {
          try {
            return await initMeeting({
              authToken: trimmedToken,
              defaults: {
                audio: true,
                video: false,
              },
            });
          } catch {
            // Continue to audio-muted join fallback
          }
        }
        try {
          return await initMeeting({
            authToken: trimmedToken,
            defaults: {
              audio: false,
              video: false,
            },
          });
        } catch {
          throw primaryErr;
        }
      }
    };

    void connectWithFallback()
      .then((resolved) => {
        if (resolved && typeof resolved === "object") {
          setTimeout(() => {
            if (!isMountedRef.current) {
              leaveMeetingSafely(resolved as { leave?: () => Promise<unknown> });
            }
          }, 120);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          initializedTokenRef.current = null;
          setInitError(
            err instanceof Error && err.message
              ? err.message
              : "Could not initialize Cloudflare RealtimeKit meeting.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authToken, callType, initMeeting]);

  // Leave cleanly only on actual meeting teardown (never on phase changes or StrictMode remounts)
  useEffect(() => {
    if (!meeting) return;
    cancelPendingMeetingLeave(meeting);
    return () => {
      scheduleStrictModeSafeLeave(meeting);
    };
  }, [meeting]);

  // Attach lifecycle listeners and guarantee initial media tracks.
  // NOTE: `<rtk-meeting>` internally mounts `<rtk-participants-audio>` for remote participant
  // playback. Never attach a second `<audio>` sink to the same tracks or phase-offset echo occurs.
  useEffect(() => {
    if (!meeting) return;

    const syncShadowSpeakerMute = () => {
      syncShadowParticipantAudioMuted(stageWrapperRef.current, Boolean(speakerMutedRef.current));
    };

    const ensureInitialLocalMedia = () => {
      if (activatedMediaForMeetingRef.current === meeting) return;
      activatedMediaForMeetingRef.current = meeting;
      if (!meeting.self.audioEnabled && typeof meeting.self.enableAudio === "function") {
        void Promise.resolve(meeting.self.enableAudio()).catch(() => {});
      }
      if (
        callType === "VIDEO" &&
        !meeting.self.videoEnabled &&
        typeof meeting.self.enableVideo === "function"
      ) {
        void Promise.resolve(meeting.self.enableVideo()).catch(() => {});
      }
    };

    const handleRoomLeft = () => {
      leftMeetings.add(meeting);
      cancelPendingMeetingLeave(meeting);
      if (!endedRef.current) {
        endedRef.current = true;
        onEndCallRef.current("USER_HANGUP");
      }
    };
    const handleRoomJoined = () => {
      ensureInitialLocalMedia();
      syncShadowSpeakerMute();
      if ((meeting.participants?.joined?.size ?? 0) > 0 || phaseRef.current !== "RINGING") {
        onConnectedRef.current?.();
      }
    };
    const handlePeerJoined = () => {
      syncShadowSpeakerMute();
      onConnectedRef.current?.();
    };

    meeting.self.on("roomLeft", handleRoomLeft);
    meeting.self.on("roomJoined", handleRoomJoined);
    meeting.participants.joined.on("participantJoined", handlePeerJoined);
    meeting.participants.joined.on?.("audioUpdate", syncShadowSpeakerMute);

    if (meeting.self.roomJoined) {
      ensureInitialLocalMedia();
      syncShadowSpeakerMute();
      if ((meeting.participants?.joined?.size ?? 0) > 0 || phaseRef.current !== "RINGING") {
        onConnectedRef.current?.();
      }
    }

    return () => {
      try {
        meeting.self.removeListener("roomLeft", handleRoomLeft);
        meeting.self.removeListener("roomJoined", handleRoomJoined);
        meeting.participants.joined.removeListener("participantJoined", handlePeerJoined);
        meeting.participants.joined.removeListener?.("audioUpdate", syncShadowSpeakerMute);
      } catch {
        // Ignore teardown listener removal errors
      }
    };
  }, [callType, meeting]);

  // Register video background blur / virtual backgrounds addon when VIDEO call is active
  useEffect(() => {
    if (!meeting || callType !== "VIDEO" || !isVideoBackgroundEnvSupported()) {
      setCustomConfig((prev) => (prev === BASE_BOTTOM_BAR_CONFIG ? prev : BASE_BOTTOM_BAR_CONFIG));
      return;
    }

    let cancelled = false;
    let backgroundInstance: {
      middleware?: unknown;
      transform?: { destruct?: () => void } | null;
      removeCurrentMiddleware?: () => Promise<void>;
      unregister?: () => Promise<void>;
    } | null = null;

    void (async () => {
      try {
        const { default: RealtimeKitVideoBackground } = await import(
          "@cloudflare/realtimekit-ui-addons/video-background"
        );
        const videoBackground = (await RealtimeKitVideoBackground.init({
          modes: ["blur", "virtual", "random"],
          blurStrength: 30,
          meeting: meeting as unknown as NonNullable<
            Parameters<typeof RealtimeKitVideoBackground.init>[0]
          >["meeting"],
          segmentationConfig: { pipeline: "webgl2" },
          images: DEFAULT_BACKGROUND_IMAGES,
          randomCount: 5,
        })) as unknown as typeof backgroundInstance;
        if (cancelled) {
          if (typeof document !== "undefined") {
            document.querySelectorAll("rtk-background-changer").forEach((n) => n.remove());
          }
          return;
        }
        backgroundInstance = videoBackground;
        const nextConfig = registerAddons(
          [videoBackground as unknown as Parameters<typeof registerAddons>[0][number]],
          meeting as unknown as Parameters<typeof registerAddons>[1],
        );
        if (!cancelled) {
          setCustomConfig(applyBottomControlBarLayout(nextConfig));
        }
      } catch {
        // Graceful fallback: video call continues without background segmentation addon
      }
    })();

    return () => {
      cancelled = true;
      setCustomConfig((prev) => (prev === BASE_BOTTOM_BAR_CONFIG ? prev : BASE_BOTTOM_BAR_CONFIG));
      if (backgroundInstance && (backgroundInstance.middleware || backgroundInstance.transform)) {
        const cleanupFn =
          backgroundInstance.removeCurrentMiddleware ?? backgroundInstance.unregister;
        if (typeof cleanupFn === "function" && meeting.self?.roomJoined) {
          void Promise.resolve(cleanupFn.call(backgroundInstance)).catch(() => {});
        }
        try {
          backgroundInstance.transform?.destruct?.();
        } catch {
          // Ignore transformer cleanup failure
        }
      }
      if (typeof document !== "undefined") {
        document.querySelectorAll("rtk-background-changer").forEach((n) => n.remove());
      }
    };
  }, [callType, meeting]);

  // Sync loudspeaker mute onto `<rtk-meeting>` shadow participant audio element
  useEffect(() => {
    syncShadowParticipantAudioMuted(stageWrapperRef.current, Boolean(speakerMuted));
  }, [speakerMuted, meeting]);

  if (initError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#090C1D] p-6 text-center text-white">
        <p className="text-sm font-bold text-rose-300">{initError}</p>
        <p className="max-w-md text-xs text-slate-300">
          Ensure camera/microphone access is allowed in your browser and try reconnecting.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090C1D]">
      {(!authToken.trim() || !meeting) && (
        <div className="absolute inset-0 z-10 flex h-full w-full flex-col items-center justify-center gap-3 bg-[#090C1D] p-6 text-center text-white">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" aria-hidden="true" />
          <p className="text-sm font-bold">Connecting to {peerName}...</p>
          <p className="text-xs text-slate-300">Starting encrypted Cloudflare RealtimeKit call</p>
        </div>
      )}
      {phase === "RINGING" && (
        <div
          role="status"
          className="pointer-events-none absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-400/40 bg-[#0F172A]/90 px-4 py-1.5 text-xs font-bold text-emerald-200 shadow-lg backdrop-blur-xs"
        >
          <Phone className="h-3.5 w-3.5 animate-pulse text-emerald-400" aria-hidden="true" />
          <span>Ringing {peerName}...</span>
        </div>
      )}
      {meeting && (
        <div
          id="realtimekit-integration-wrapper"
          ref={stageWrapperRef}
          className="flex h-full min-h-0 w-full flex-1 flex-col"
        >
          <RtkMeeting
            meeting={meeting}
            config={customConfig}
            mode="fill"
            showSetupScreen={false}
            leaveOnUnmount={false}
            style={{ height: "100%", width: "100%", flex: 1 }}
          />
        </div>
      )}
    </div>
  );
}
