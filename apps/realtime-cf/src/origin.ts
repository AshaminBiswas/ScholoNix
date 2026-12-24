/**
 * Evaluates whether a WebSocket `/ws` Origin header is permitted.
 *
 * Security note: `/ws` authenticates strictly via short-lived (60s) HS256 JWT tickets
 * (`?token=...` or `Authorization: Bearer ...`) — never ambient cookies — so same-host
 * origins sent automatically by React Native OkHttp (`https://<worker-host>`) and
 * absent/`null` origins used by native mobile runtimes/WebViews cannot trigger CSRF.
 * Untrusted third-party browser origins remain rejected with HTTP 403.
 */
export function isOriginAllowed(
  origin: string | null,
  corsOriginsRaw: string | undefined,
  requestUrl?: URL,
): boolean {
  if (!origin) return true; // Native mobile clients without Origin header
  const trimmed = origin.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") return true;

  // React Native OkHttp WebSocketModule automatically sends the target wss:// host
  // as `Origin: https://<worker-host>` (or `http://`). Always allow same-host.
  if (requestUrl) {
    try {
      const parsed = new URL(trimmed);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        parsed.host.toLowerCase() === requestUrl.host.toLowerCase()
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }

  const configured = (corsOriginsRaw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes(trimmed)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) return true;
  if (/^https:\/\/([a-z0-9-]+\.)?scholonix\.com$/i.test(trimmed)) return true;
  return false;
}
