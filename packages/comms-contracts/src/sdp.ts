/**
 * Tunes the negotiated Opus audio codec parameters inside a WebRTC SDP offer/answer
 * for crisp, low-latency, packet-loss-resilient voice across Wi-Fi and 4G/5G networks:
 * - `useinbandfec=1`   : in-band forward error correction (smoothly masks dropped packets)
 * - `usedtx=0`         : disables choppy silence gating / static clipping
 * - `stereo=0`         : full bitrate dedicated to clean mono voice
 * - `maxaveragebitrate=48000` : 48 kbps wideband speech quality
 * - `minptime=10`      : smooth real-time frame sizing
 *
 * Non-Opus SDPs or malformed inputs are returned unchanged.
 */
export function optimizeOpusSdp(sdp: string | undefined): string | undefined {
  if (!sdp || typeof sdp !== "string") return sdp;
  const lineBreak = sdp.includes("\r\n") ? "\r\n" : "\n";
  const lines = sdp.split(/\r?\n/);

  const opusPayloadTypes: string[] = [];
  for (const line of lines) {
    const m = line.match(/^a=rtpmap:(\d+)\s+opus\/48000(?:\/2)?/i);
    if (m?.[1]) opusPayloadTypes.push(m[1]);
  }
  if (opusPayloadTypes.length === 0) return sdp;

  const desired: Record<string, string> = {
    minptime: "10",
    useinbandfec: "1",
    usedtx: "0",
    stereo: "0",
    "sprop-stereo": "0",
    maxaveragebitrate: "48000",
  };

  for (const pt of opusPayloadTypes) {
    const fmtpPrefix = `a=fmtp:${pt} `;
    const idx = lines.findIndex((l) => l.startsWith(fmtpPrefix));
    if (idx >= 0) {
      const existingRaw = lines[idx]!.slice(fmtpPrefix.length).trim();
      const params = new Map<string, string>();
      for (const pair of existingRaw.split(";")) {
        const trimmed = pair.trim();
        if (!trimmed) continue;
        const eq = trimmed.indexOf("=");
        if (eq > 0) {
          params.set(trimmed.slice(0, eq).trim().toLowerCase(), trimmed.slice(eq + 1).trim());
        } else {
          params.set(trimmed.toLowerCase(), "");
        }
      }
      for (const [k, v] of Object.entries(desired)) {
        params.set(k, v);
      }
      const serialized = Array.from(params.entries())
        .map(([k, v]) => (v ? `${k}=${v}` : k))
        .join(";");
      lines[idx] = `${fmtpPrefix}${serialized}`;
    } else {
      const rtpmapIdx = lines.findIndex((l) =>
        new RegExp(`^a=rtpmap:${pt}\\s+opus/`, "i").test(l),
      );
      if (rtpmapIdx >= 0) {
        const serialized = Object.entries(desired)
          .map(([k, v]) => `${k}=${v}`)
          .join(";");
        lines.splice(rtpmapIdx + 1, 0, `${fmtpPrefix}${serialized}`);
      }
    }
  }

  return lines.join(lineBreak);
}
