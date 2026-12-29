import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { useRealtimeKitClient } from "@cloudflare/realtimekit-react";
import { installWebAudioSelfPlaybackGuard } from "@scholonix/comms-contracts";
import {
  RTK_UI_CDN_ESM_URL,
  buildRtkUiScriptCandidates,
  loadRtkUiBundle,
  resetRtkUiScriptLoadCache,
  type RtkUiBundleApi,
} from "./rtk-ui-loader";

export { RTK_UI_CDN_ESM_URL, buildRtkUiScriptCandidates };

export interface RtkWebMeetingStageProps {
  authToken: string;
  callType: "AUDIO" | "VIDEO";
  title?: string;
  peerName?: string;
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  startedAtMs?: number;
  serverBaseUrl?: string;
  speakerMuted?: boolean;
  onConnected?: () => void;
  onEndCall: (reason?: string) => void;
}

interface RtkMeetingElementNode extends HTMLElement {
  meeting?: unknown;
  config?: unknown;
  mode?: "fixed" | "fill";
  showSetupScreen?: boolean;
  leaveOnUnmount?: boolean;
  applyDesignSystem?: boolean;
}

const BOTTOM_BAR_STYLES_OVERRIDE: Record<string, Record<string, string>> = {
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

function applyBottomControlBarConfig(
  baseConfig: unknown,
  uiApi: RtkUiBundleApi | null,
): unknown {
  if (baseConfig && typeof baseConfig === "object") {
    const rec = baseConfig as Record<string, unknown>;
    const existingStyles =
      rec.styles && typeof rec.styles === "object"
        ? (rec.styles as Record<string, Record<string, string>>)
        : {};
    const mergedStyles: Record<string, Record<string, string>> = { ...existingStyles };
    for (const [sel, rules] of Object.entries(BOTTOM_BAR_STYLES_OVERRIDE)) {
      mergedStyles[sel] = { ...(existingStyles[sel] ?? {}), ...rules };
    }
    return { ...rec, styles: mergedStyles };
  }
  if (typeof uiApi?.extendConfig === "function") {
    try {
      return uiApi.extendConfig({ styles: BOTTOM_BAR_STYLES_OVERRIDE });
    } catch {
      // Fall back below
    }
  }
  return undefined;
}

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

// Cancelable StrictMode-safe leave timers & once-per-meeting guard so React 19 dev
// double-effect invocation never disconnects early and hangup never calls leave() twice.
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

export function RtkWebMeetingStage({
  authToken,
  callType,
  title,
  peerName,
  phase,
  serverBaseUrl,
  speakerMuted = false,
  onConnected,
  onEndCall,
}: RtkWebMeetingStageProps) {
  const isDark = useColorScheme() === "dark";
  const displayName = title || peerName || "School Call";

  const [meeting, initMeeting] = useRealtimeKitClient();
  const [uiReady, setUiReady] = useState<boolean>(() =>
    typeof customElements !== "undefined" ? Boolean(customElements.get("rtk-meeting")) : false,
  );
  const [uiBundleApi, setUiBundleApi] = useState<RtkUiBundleApi | null>(null);
  const [customConfig, setCustomConfig] = useState<unknown>(undefined);
  const [stageError, setStageError] = useState<string | null>(null);
  const [retrySeed, setRetrySeed] = useState(0);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const rtkNodeRef = useRef<RtkMeetingElementNode | null>(null);
  const customConfigRef = useRef<unknown>(undefined);
  const initializedTokenRef = useRef<string | null>(null);
  const activatedMediaForMeetingRef = useRef<object | null>(null);
  const isMountedRef = useRef(true);
  const onConnectedRef = useRef(onConnected);
  const onEndCallRef = useRef(onEndCall);
  const phaseRef = useRef(phase);
  const speakerMutedRef = useRef(speakerMuted);
  const endedByRoomLeftRef = useRef(false);

  onConnectedRef.current = onConnected;
  onEndCallRef.current = onEndCall;
  phaseRef.current = phase;
  speakerMutedRef.current = speakerMuted;
  customConfigRef.current = customConfig;

  const theme = useMemo(
    () =>
      isDark
        ? {
            surface: "#090A1A",
            card: "#141731",
            border: "#272B4D",
            text: "#F3F5FF",
            muted: "#9EA4C8",
            accent: "#8B5CF6",
          }
        : {
            surface: "#FCFDFE",
            card: "#F5F7FD",
            border: "#D6DBF0",
            text: "#08093B",
            muted: "#4D5072",
            accent: "#6815F5",
          },
    [isDark],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Prevent browser loopback from local microphone probe elements
  useEffect(() => {
    if (typeof globalThis !== "undefined") {
      installWebAudioSelfPlaybackGuard(globalThis);
    }
  }, []);

  // Load single-file pre-bundled Cloudflare RealtimeKit Web UI + addons
  useEffect(() => {
    let cancelled = false;
    setStageError(null);

    void loadRtkUiBundle(serverBaseUrl)
      .then((api) => {
        if (!cancelled) {
          setUiBundleApi(api);
          setUiReady(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStageError(
            err instanceof Error ? err.message : "Failed to initialize call interface.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [serverBaseUrl, retrySeed]);

  // Initialize Cloudflare RealtimeKit meeting client with camera->audio-only fallback
  useEffect(() => {
    const trimmed = authToken.trim();
    if (!trimmed || initializedTokenRef.current === trimmed) {
      return;
    }

    let cancelled = false;
    initializedTokenRef.current = trimmed;
    endedByRoomLeftRef.current = false;

    const connectWithFallback = async (): Promise<unknown> => {
      try {
        return await initMeeting({
          authToken: trimmed,
          defaults: {
            audio: true,
            video: callType === "VIDEO",
          },
        });
      } catch (primaryErr) {
        if (callType === "VIDEO") {
          try {
            return await initMeeting({
              authToken: trimmed,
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
            authToken: trimmed,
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
          setStageError(
            err instanceof Error ? err.message : "Failed to connect to RealtimeKit call.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authToken, callType, initMeeting, retrySeed]);

  // StrictMode-safe meeting unmount cleanup (never kills meeting on StrictMode or phase change)
  useEffect(() => {
    if (!meeting) return;
    cancelPendingMeetingLeave(meeting);
    return () => {
      scheduleStrictModeSafeLeave(meeting);
    };
  }, [meeting]);

  // Register video background blur / virtual background addon when ready on VIDEO calls
  useEffect(() => {
    if (!meeting) {
      setCustomConfig(undefined);
      return;
    }
    const baseBottomCfg = applyBottomControlBarConfig(undefined, uiBundleApi);
    if (callType !== "VIDEO" || !isVideoBackgroundEnvSupported()) {
      setCustomConfig(baseBottomCfg);
      return;
    }
    const videoBackgroundCls = uiBundleApi?.RealtimeKitVideoBackground;
    const registerAddonsFn = uiBundleApi?.registerAddons;
    if (!videoBackgroundCls?.init || !registerAddonsFn) {
      setCustomConfig(baseBottomCfg);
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
        const instance = (await videoBackgroundCls.init({
          modes: ["blur", "virtual", "random"],
          blurStrength: 30,
          meeting,
          segmentationConfig: { pipeline: "webgl2" },
          images: DEFAULT_BACKGROUND_IMAGES,
          randomCount: 5,
        })) as typeof backgroundInstance;
        if (cancelled) {
          if (typeof document !== "undefined") {
            document.querySelectorAll("rtk-background-changer").forEach((n) => n.remove());
          }
          return;
        }
        backgroundInstance = instance;
        const nextConfig = registerAddonsFn([instance], meeting);
        if (!cancelled && nextConfig) {
          setCustomConfig(applyBottomControlBarConfig(nextConfig, uiBundleApi));
        }
      } catch {
        // Fallback: standard video call without segmentation
      }
    })();

    return () => {
      cancelled = true;
      setCustomConfig(undefined);
      // Only invoke middleware teardown if the user actually enabled an effect; calling
      // Cloudflare's unregister() when idle downloads & initializes TFLite WASM during hangup.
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
  }, [callType, meeting, uiBundleApi]);

  // Track room connection and guarantee initial mic/camera activation.
  // NOTE: `<rtk-meeting>` renders `<rtk-participants-audio>` internally for remote participant
  // audio playback — never attach a duplicate `<audio>` element to the same remote tracks.
  useEffect(() => {
    if (!meeting) return;

    const syncShadowSpeakerMute = () => {
      syncShadowParticipantAudioMuted(stageContainerRef.current, Boolean(speakerMutedRef.current));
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

    const handleRoomJoined = () => {
      ensureInitialLocalMedia();
      syncShadowSpeakerMute();
      if ((meeting.participants?.joined?.size ?? 0) > 0 || phaseRef.current !== "RINGING") {
        onConnectedRef.current?.();
      }
    };
    const handleParticipantJoined = () => {
      syncShadowSpeakerMute();
      onConnectedRef.current?.();
    };
    const handleRoomLeft = () => {
      leftMeetings.add(meeting);
      cancelPendingMeetingLeave(meeting);
      if (!endedByRoomLeftRef.current) {
        endedByRoomLeftRef.current = true;
        onEndCallRef.current("USER_HANGUP");
      }
    };

    meeting.self.on("roomJoined", handleRoomJoined);
    meeting.self.on("roomLeft", handleRoomLeft);
    meeting.participants.joined.on("participantJoined", handleParticipantJoined);
    meeting.participants.joined.on?.("audioUpdate", syncShadowSpeakerMute);

    if (meeting.self.roomJoined) {
      ensureInitialLocalMedia();
      syncShadowSpeakerMute();
      if ((meeting.participants?.joined?.size ?? 0) > 0 || phaseRef.current !== "RINGING") {
        onConnectedRef.current?.();
      }
    }

    return () => {
      meeting.self.removeListener("roomJoined", handleRoomJoined);
      meeting.self.removeListener("roomLeft", handleRoomLeft);
      meeting.participants.joined.removeListener("participantJoined", handleParticipantJoined);
      meeting.participants.joined.removeListener?.("audioUpdate", syncShadowSpeakerMute);
    };
  }, [callType, meeting]);

  // Sync Speaker Mute ("Loudspeaker") toggle across `<rtk-meeting>` shadow DOM audio
  useEffect(() => {
    syncShadowParticipantAudioMuted(stageContainerRef.current, Boolean(speakerMuted));
  }, [speakerMuted, meeting, uiReady]);

  // Mount `<rtk-meeting>` web component directly when UI registry and client are ready.
  // Properties and `meeting` MUST be assigned BEFORE `appendChild` so Stencil's non-lazy
  // `connectedCallback` immediately transitions out of `idle` instead of waiting on an async
  // watcher flag and stalling on the spinner (`rtk-idle-screen`).
  useEffect(() => {
    const container = stageContainerRef.current;
    if (!container || !uiReady || !meeting || stageError) {
      return;
    }

    container.replaceChildren();
    const meetingEl = document.createElement("rtk-meeting");
    meetingEl.setAttribute("mode", "fill");
    meetingEl.style.width = "100%";
    meetingEl.style.height = "100%";
    meetingEl.style.flex = "1 1 0%";
    meetingEl.style.display = "flex";
    meetingEl.style.flexDirection = "column";

    const rtkNode = meetingEl as RtkMeetingElementNode;
    rtkNodeRef.current = rtkNode;
    rtkNode.showSetupScreen = false;
    rtkNode.leaveOnUnmount = false;
    rtkNode.mode = "fill";
    rtkNode.applyDesignSystem = true;
    const initialCfg =
      customConfigRef.current ?? applyBottomControlBarConfig(undefined, uiBundleApi);
    if (initialCfg) {
      rtkNode.config = initialCfg;
    }
    rtkNode.meeting = meeting;

    container.appendChild(meetingEl);

    return () => {
      rtkNodeRef.current = null;
      meetingEl.remove();
    };
  }, [meeting, stageError, uiBundleApi, uiReady]);

  // Apply addon UI config updates onto the active `<rtk-meeting>` node after Stencil watchers arm
  useEffect(() => {
    const node = rtkNodeRef.current;
    if (!node || !customConfig) return;
    let cancelled = false;
    void customElements.whenDefined("rtk-meeting").then(() => {
      void Promise.resolve().then(() => {
        if (!cancelled && rtkNodeRef.current === node) {
          node.config = customConfig;
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [customConfig, meeting, uiReady]);

  const handleRetry = useCallback(() => {
    initializedTokenRef.current = null;
    resetRtkUiScriptLoadCache();
    setStageError(null);
    setRetrySeed((n) => n + 1);
  }, []);

  const handleManualHangup = useCallback(() => {
    if (!endedByRoomLeftRef.current) {
      endedByRoomLeftRef.current = true;
      leaveMeetingSafely(meeting);
      onEndCallRef.current("USER_HANGUP");
    }
  }, [meeting]);

  const statusText =
    phase === "CONNECTED"
      ? `In call with ${displayName}`
      : phase === "CONNECTING"
        ? `Joining ${callType === "VIDEO" ? "video" : "audio"} call...`
        : `Ringing ${displayName}...`;

  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]}>
      {stageError ? (
        <View
          style={[
            styles.centerBox,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.errorHeading, { color: theme.text }]}>
            Call Stage Unavailable
          </Text>
          <Text style={[styles.errorBody, { color: theme.muted }]}>{stageError}</Text>
          <View style={styles.errorActions}>
            <Pressable
              onPress={handleRetry}
              style={[styles.retryButton, { backgroundColor: theme.accent }]}
            >
              <Text style={styles.actionText}>Retry</Text>
            </Pressable>
            <Pressable onPress={handleManualHangup} style={styles.endButton}>
              <Text style={styles.actionText}>Close Call</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.stageViewport}>
          <div
            ref={stageContainerRef}
            data-testid="expo-rtk-meeting-host"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          />
          {(!uiReady || !meeting) && (
            <View
              style={[styles.loadingOverlay, { backgroundColor: theme.surface }]}
              pointerEvents="box-none"
            >
              <ActivityIndicator size="large" color={theme.accent} />
              <Text style={[styles.loadingLabel, { color: theme.text }]}>
                {statusText}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    height: "100%",
    position: "relative",
    overflow: "hidden",
  },
  stageViewport: {
    flex: 1,
    width: "100%",
    height: "100%",
    position: "relative",
    overflow: "hidden",
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  unlockAudioBanner: {
    position: "absolute",
    top: 14,
    alignSelf: "center",
    zIndex: 25,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#4F46E5",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  centerBox: {
    margin: 24,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    gap: 10,
  },
  errorHeading: {
    fontSize: 16,
    fontWeight: "700",
  },
  errorBody: {
    fontSize: 13,
    textAlign: "center",
  },
  errorActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },
  retryButton: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  endButton: {
    backgroundColor: "#EF4444",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  actionText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
