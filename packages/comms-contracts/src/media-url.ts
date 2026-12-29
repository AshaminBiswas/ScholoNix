/**
 * Normalizes a ScholoNix communication asset URL for inline audio/video/image playback
 * by removing forced-attachment query flags (`download=1`) without disturbing any
 * other query parameters (`key`, `provider`, signed tokens).
 */
export function toInlineCommsMediaUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";

  if (/^(blob|data|file):/i.test(trimmed)) {
    return trimmed;
  }

  try {
    const isAbsolute = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
    const base = "https://scholonix.local";
    const parsed = new URL(trimmed, isAbsolute ? undefined : base);
    if (parsed.searchParams.has("download")) {
      parsed.searchParams.delete("download");
    }
    if (isAbsolute) {
      return parsed.toString();
    }
    const qs = parsed.searchParams.toString();
    return `${parsed.pathname}${qs ? `?${qs}` : ""}${parsed.hash}`;
  } catch {
    return trimmed
      .replace(/([?&])download=1(&|$)/g, (_, prefix: string, suffix: string) =>
        prefix === "?" && suffix ? "?" : prefix === "&" && suffix ? "&" : "",
      )
      .replace(/[?&]$/, "");
  }
}
