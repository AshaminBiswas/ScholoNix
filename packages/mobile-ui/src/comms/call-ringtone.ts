import { Platform, Vibration } from "react-native";

type AudioCtxCtor = new () => AudioContext;

function getWebAudioContextCtor(): AudioCtxCtor | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: AudioCtxCtor;
    webkitAudioContext?: AudioCtxCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Starts an energetic incoming call ringtone:
 * - If `customAudioUrl` is provided on Web (e.g. `/sounds/ringtone.mp3`), loops that track.
 * - Otherwise plays an upbeat Web Audio synth-arpeggio ringtone on Web/PWA + repeating haptic
 *   vibration on native Android/iOS. Returns a stop() cleanup function.
 */
export function startIncomingRingtone(customAudioUrl?: string): () => void {
  let stopped = false;

  if (Platform.OS !== "web") {
    try {
      // Energetic double-pulse vibration pattern
      Vibration.vibrate([0, 420, 140, 420, 750], true);
    } catch {
      // Ignore if vibration unsupported
    }
    return () => {
      stopped = true;
      try {
        Vibration.cancel();
      } catch {
        // Ignore
      }
    };
  }

  // Optional custom MP3/WAV/M4A track (e.g. user-supplied ringtone)
  if (customAudioUrl && typeof Audio !== "undefined") {
    try {
      const audio = new Audio(customAudioUrl);
      audio.loop = true;
      audio.volume = 0.85;
      void audio.play().catch(() => {});
      return () => {
        stopped = true;
        audio.pause();
        audio.currentTime = 0;
      };
    } catch {
      // Fall through to synthesized energetic ringtone
    }
  }

  const Ctor = getWebAudioContextCtor();
  if (!Ctor) return () => {};

  let ctx: AudioContext | null = null;
  try {
    ctx = new Ctor();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  } catch {
    return () => {};
  }

  const playEnergeticBar = () => {
    if (stopped || !ctx) return;
    try {
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      const note = (
        freq: number,
        startOffset: number,
        duration: number,
        type: OscillatorType = "triangle",
        peak = 0.16,
      ) => {
        if (!ctx || stopped) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
        gain.gain.exponentialRampToValueAtTime(peak, ctx.currentTime + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + startOffset);
        osc.stop(ctx.currentTime + startOffset + duration + 0.02);
      };
      // Upbeat bright major-pentatonic hook (C5-E5-G5-C6 groove)
      note(523.25, 0.0, 0.16, "triangle", 0.18);
      note(659.25, 0.14, 0.16, "triangle", 0.18);
      note(783.99, 0.28, 0.16, "triangle", 0.19);
      note(1046.5, 0.42, 0.28, "sine", 0.2);
      note(783.99, 0.72, 0.16, "triangle", 0.17);
      note(1046.5, 0.88, 0.34, "sine", 0.21);
      // Punchy soft bass pulse underneath
      note(130.81, 0.0, 0.22, "sine", 0.12);
      note(196.0, 0.42, 0.22, "sine", 0.12);
      note(130.81, 0.72, 0.22, "sine", 0.12);
    } catch {
      // Ignore autoplay errors
    }
  };

  playEnergeticBar();
  const interval = setInterval(playEnergeticBar, 1750);
  return () => {
    stopped = true;
    clearInterval(interval);
    void ctx?.close().catch(() => {});
  };
}

/**
 * Starts the outgoing ringing callertune (ringback tone) heard by the caller while
 * waiting for the callee to answer (`phase === "RINGING"`).
 */
export function startOutgoingCallertune(customAudioUrl?: string): () => void {
  let stopped = false;

  if (Platform.OS !== "web") {
    return () => {
      stopped = true;
    };
  }

  if (customAudioUrl && typeof Audio !== "undefined") {
    try {
      const audio = new Audio(customAudioUrl);
      audio.loop = true;
      audio.volume = 0.45;
      void audio.play().catch(() => {});
      return () => {
        stopped = true;
        audio.pause();
        audio.currentTime = 0;
      };
    } catch {
      // Fall through to synthesized ringback tone
    }
  }

  const Ctor = getWebAudioContextCtor();
  if (!Ctor) return () => {};

  let ctx: AudioContext | null = null;
  try {
    ctx = new Ctor();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  } catch {
    return () => {};
  }

  const playRingback = () => {
    if (stopped || !ctx) return;
    try {
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      // Classic gentle dual-tone ringback (440 Hz + 480 Hz) for 1.2s every 3.2s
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
      // Ignore autoplay errors
    }
  };

  playRingback();
  const interval = setInterval(playRingback, 3200);
  return () => {
    stopped = true;
    clearInterval(interval);
    void ctx?.close().catch(() => {});
  };
}

/**
 * Plays a soft, pleasant notification chime for an incoming message.
 */
export function playMessageChime(): void {
  if (Platform.OS !== "web") {
    try {
      Vibration.vibrate(70);
    } catch {
      // Ignore
    }
    return;
  }
  const Ctor = getWebAudioContextCtor();
  if (!Ctor) return;
  try {
    const ctx = new Ctor();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const ping = (freq: number, offset: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.11, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };
    ping(587.33, 0, 0.16); // D5
    ping(880.0, 0.11, 0.22); // A5
    setTimeout(() => void ctx.close().catch(() => {}), 600);
  } catch {
    // Ignore autoplay errors
  }
}

/**
 * Shows a native/browser OS notification when a new message arrives while the app/tab is hidden.
 * Safe no-op if permissions are not granted.
 */
export async function showSystemMessageNotification(params: {
  title: string;
  body: string;
  roomId: string;
}): Promise<void> {
  if (Platform.OS === "web") {
    if (
      typeof document !== "undefined" &&
      document.hidden &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification(params.title, {
          body: params.body.slice(0, 120),
          tag: `scholonix-msg-${params.roomId}`,
        });
      } catch {
        // Ignore
      }
    }
    return;
  }
  try {
    const Notifications = await import("expo-notifications");
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== "granted") return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body.slice(0, 120),
        data: { roomId: params.roomId, kind: "NEW_MESSAGE" },
        sound: "default",
      },
      trigger: null,
    });
  } catch {
    // Ignore when notifications module unavailable
  }
}
