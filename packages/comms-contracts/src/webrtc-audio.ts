/**
 * Shared WebRTC voice-clarity and echo-suppression configuration for ScholoNix
 * Web, Expo Web, and native Android/iOS P2P calling.
 */

export const REMOTE_AUDIO_SAFE_VOLUME = 0.85;

/**
 * Browser/WebView `getUserMedia` audio constraints tuned for speech clarity and
 * acoustic echo cancellation without throwing `OverconstrainedError` on devices
 * that lack optional hardware DSP hints.
 */
export const WEBRTC_VOICE_AUDIO_CONSTRAINTS: Record<string, unknown> = {
  echoCancellation: { ideal: true },
  noiseSuppression: { ideal: true },
  autoGainControl: { ideal: true },
  channelCount: { ideal: 1 },
};

/**
 * Explicit audio constraints for `@cloudflare/react-native-webrtc` on Android/iOS
 * so hardware/software AEC3, NS, and AGC are actively requested instead of bare `audio: true`.
 */
export const NATIVE_WEBRTC_AUDIO_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
} as const;

const OPUS_VOICE_PARAMS: ReadonlyArray<readonly [string, string]> = [
  ["stereo", "0"],
  ["sprop-stereo", "0"],
  ["useinbandfec", "1"],
  ["usedtx", "1"],
  ["maxaveragebitrate", "32000"],
];

/**
 * Tunes Opus `a=fmtp:<pt>` lines inside an SDP offer or answer for clear, mono,
 * echo-resistant speech:
 * - `stereo=0;sprop-stereo=0`: disables stereo phase mismatch / unnecessary bitrate
 * - `useinbandfec=1`: recovers lost speech frames on mobile cellular/Wi-Fi
 * - `usedtx=1`: stops transmitting background noise & speaker bleed during silence
 * - `maxaveragebitrate=32000`: crisp wideband speech without congestion spikes
 *
 * Preserves original line endings (`\r\n` per RFC 4566) and existing parameters (e.g. `minptime`).
 */
export function tuneOpusSdpForVoice(sdp: string): string {
  if (!sdp || !/opus\/48000/i.test(sdp)) return sdp;

  const lineBreak = sdp.includes("\r\n") ? "\r\n" : "\n";
  const lines = sdp.split(lineBreak);

  // Discover all Opus payload types (usually 111, sometimes dynamic)
  const opusPts = new Set<string>();
  for (const line of lines) {
    const match = /^a=rtpmap:(\d+)\s+opus\/48000(?:\/\d+)?/i.exec(line.trim());
    if (match?.[1]) {
      opusPts.add(match[1]);
    }
  }
  if (opusPts.size === 0) return sdp;

  const updatedLines = lines.map((line) => {
    const fmtpMatch = /^a=fmtp:(\d+)\s+(.*)$/i.exec(line);
    if (!fmtpMatch?.[1] || !opusPts.has(fmtpMatch[1])) {
      return line;
    }
    const pt = fmtpMatch[1];
    const existingRaw = (fmtpMatch[2] ?? "").trim();
    const paramOrder: string[] = [];
    const paramMap = new Map<string, string>();

    if (existingRaw) {
      for (const part of existingRaw.split(";")) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const eq = trimmed.indexOf("=");
        if (eq > 0) {
          const key = trimmed.slice(0, eq).trim().toLowerCase();
          const val = trimmed.slice(eq + 1).trim();
          if (!paramMap.has(key)) paramOrder.push(key);
          paramMap.set(key, val);
        }
      }
    }

    for (const [key, val] of OPUS_VOICE_PARAMS) {
      if (!paramMap.has(key)) paramOrder.push(key);
      paramMap.set(key, val);
    }

    const serialized = paramOrder.map((k) => `${k}=${paramMap.get(k) ?? ""}`).join(";");
    return `a=fmtp:${pt} ${serialized}`;
  });

  return updatedLines.join(lineBreak);
}
