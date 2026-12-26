import type { ClientToServerEvents, ServerToClientEvents } from "./events";

export type CommsRealtimeTransport = "socketio" | "cloudflare-ws";

export interface CommsLifecycleEvents {
  connect: () => void;
  disconnect: (reason?: string) => void;
  connect_error: (err: Error) => void;
}

export type CommsAllIncomingEvents = ServerToClientEvents & CommsLifecycleEvents;

/**
 * Shared transport-agnostic interface implemented by both `socket.io-client`
 * and our zero-dependency Cloudflare Workers + Durable Objects WebSocket client.
 */
export interface CommsRealtimeClient {
  readonly connected: boolean;
  emit: <K extends keyof ClientToServerEvents>(
    event: K,
    ...args: Parameters<ClientToServerEvents[K]>
  ) => void;
  on: <K extends keyof CommsAllIncomingEvents>(
    event: K,
    listener: CommsAllIncomingEvents[K],
  ) => void;
  off: <K extends keyof CommsAllIncomingEvents>(
    event: K,
    listener: CommsAllIncomingEvents[K],
  ) => void;
  disconnect: () => void;
  reconnect?: () => void;
}

export function resolveCommsWsUrl(baseUrl: string, token: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  let wsBase: string;
  if (trimmed.startsWith("wss://") || trimmed.startsWith("ws://")) {
    wsBase = trimmed;
  } else if (trimmed.startsWith("https://")) {
    wsBase = `wss://${trimmed.slice("https://".length)}`;
  } else if (trimmed.startsWith("http://")) {
    wsBase = `ws://${trimmed.slice("http://".length)}`;
  } else {
    wsBase = `wss://${trimmed}`;
  }
  const path = wsBase.endsWith("/ws") ? wsBase : `${wsBase}/ws`;
  return `${path}?token=${encodeURIComponent(token)}`;
}

export function isCloudflareWsHint(url: string, explicitTransport?: string | null): boolean {
  const norm = (explicitTransport || "").trim().toLowerCase();
  if (norm === "cloudflare-ws" || norm === "cf-ws" || norm === "ws") return true;
  // A workers.dev endpoint only speaks the custom Worker WebSocket protocol.
  // Mobile builds may replace a localhost URL with their EXPO_PUBLIC_REALTIME_URL
  // fallback while retaining the API's socketio hint, so the endpoint must win.
  if (/workers\.dev(?:[/:?#]|$)/i.test(url.trim())) return true;
  if (norm === "socketio" || norm === "socket.io") return false;
  return /workers\.dev|\/ws(\?|$)|^wss?:\/\//i.test(url.trim());
}

interface WireEnvelope {
  type: "event" | "ack";
  event?: string;
  payload?: unknown;
  ackId?: string;
  res?: unknown;
}

/**
 * Lightweight native WebSocket client targeting `apps/realtime-cf` (Cloudflare Workers +
 * SQLite Durable Objects with WebSocket Hibernation). Zero Node dependencies; works on
 * browsers, Next.js client components, React Native, and Expo Web.
 */
export function createCommsWsClient(
  baseUrl: string,
  token: string,
  options?: {
    pingIntervalMs?: number;
    maxReconnectDelayMs?: number;
    ackTimeoutMs?: number;
    /** Fetches a fresh short-lived socket ticket before every reconnect so expired 60s JWTs never stall. */
    refreshTicket?: () => Promise<{ ticket: string; realtimeUrl?: string } | null>;
  },
): CommsRealtimeClient {
  const pingIntervalMs = options?.pingIntervalMs ?? 25_000;
  const maxReconnectDelayMs = options?.maxReconnectDelayMs ?? 6_000;
  const ackTimeoutMs = options?.ackTimeoutMs ?? 10_000;

  let currentUrl = baseUrl;
  let currentToken = token;
  let socket: WebSocket | null = null;
  let closedByUser = false;
  let isOpen = false;
  let opening = false;
  let hasConnectedOnce = false;
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let ackSeq = 0;

  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const pendingAcks = new Map<
    string,
    { cb: (res: unknown) => void; timer: ReturnType<typeof setTimeout> }
  >();

  const dispatch = (event: string, ...args: unknown[]) => {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(...args);
      } catch {
        // Isolate subscriber errors
      }
    }
  };

  const clearTimers = () => {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const flushPendingAcks = (reason: string) => {
    for (const [id, entry] of pendingAcks) {
      clearTimeout(entry.timer);
      entry.cb({ ok: false, code: "DISCONNECTED", error: reason });
      pendingAcks.delete(id);
    }
  };

  const openSocket = async (needsRefresh = false) => {
    if (closedByUser || opening) return;
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    opening = true;
    try {
      if ((needsRefresh || hasConnectedOnce) && options?.refreshTicket) {
        const refreshed = await options.refreshTicket().catch(() => null);
        if (closedByUser) return;
        if (!refreshed?.ticket) {
          dispatch("connect_error", new Error("Unable to refresh realtime ticket"));
          scheduleReconnect();
          return;
        }
        currentToken = refreshed.ticket;
        if (refreshed.realtimeUrl) {
          currentUrl = refreshed.realtimeUrl;
        }
      }
      if (closedByUser) return;
      const wsUrl = resolveCommsWsUrl(currentUrl, currentToken);
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch (err) {
        dispatch("connect_error", err instanceof Error ? err : new Error("WebSocket init failed"));
        scheduleReconnect();
        return;
      }
      socket = ws;

      ws.onopen = () => {
        if (closedByUser) {
          ws.close(1000, "client_closed");
          return;
        }
        isOpen = true;
        hasConnectedOnce = true;
        reconnectAttempts = 0;
        if (pingTimer) clearInterval(pingTimer);
        // Plain "ping" triggers Cloudflare DO auto-response ("pong") with 0 GB-s wake cost
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, pingIntervalMs);
        dispatch("connect");
      };

      ws.onmessage = (ev: MessageEvent) => {
        if (typeof ev.data !== "string" || ev.data === "pong") return;
        let msg: WireEnvelope;
        try {
          msg = JSON.parse(ev.data) as WireEnvelope;
        } catch {
          return;
        }
        if (msg.type === "ack" && msg.ackId) {
          const entry = pendingAcks.get(msg.ackId);
          if (entry) {
            clearTimeout(entry.timer);
            pendingAcks.delete(msg.ackId);
            entry.cb(msg.res);
          }
          return;
        }
        if (msg.type === "event" && msg.event) {
          dispatch(msg.event, msg.payload);
        }
      };

      ws.onerror = () => {
        dispatch("connect_error", new Error("WebSocket connection error"));
      };

      ws.onclose = (ev: { reason?: string }) => {
        const wasOpen = isOpen;
        isOpen = false;
        if (socket === ws) socket = null;
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        flushPendingAcks("Connection closed");
        if (wasOpen) {
          dispatch("disconnect", ev.reason || "closed");
        }
        if (!closedByUser) {
          scheduleReconnect();
        }
      };
    } finally {
      opening = false;
    }
  };

  const scheduleReconnect = () => {
    if (closedByUser || reconnectTimer) return;
    const delay = Math.min(maxReconnectDelayMs, 500 * Math.pow(2, reconnectAttempts));
    reconnectAttempts += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!closedByUser) void openSocket(true);
    }, delay);
  };

  void openSocket(false);

  return {
    get connected() {
      return isOpen && socket?.readyState === WebSocket.OPEN;
    },
    emit(event, ...args) {
      const payload = args[0];
      const maybeAck = args.length > 1 && typeof args[1] === "function" ? args[1] : undefined;
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        if (maybeAck) {
          (maybeAck as (res: unknown) => void)({
            ok: false,
            code: "DISCONNECTED",
            error: "Realtime connection is offline.",
          });
        }
        return;
      }
      let ackId: string | undefined;
      if (maybeAck) {
        ackSeq += 1;
        ackId = `a_${ackSeq}_${Date.now().toString(36)}`;
        const timer = setTimeout(() => {
          const entry = pendingAcks.get(ackId!);
          if (entry) {
            pendingAcks.delete(ackId!);
            entry.cb({ ok: false, code: "TIMEOUT", error: "Server acknowledgement timed out." });
          }
        }, ackTimeoutMs);
        pendingAcks.set(ackId, { cb: maybeAck as (res: unknown) => void, timer });
      }
      socket.send(
        JSON.stringify({
          type: "event",
          event,
          payload,
          ...(ackId ? { ackId } : {}),
        }),
      );
    },
    on(event, listener) {
      let set = listeners.get(String(event));
      if (!set) {
        set = new Set();
        listeners.set(String(event), set);
      }
      set.add(listener as (...args: unknown[]) => void);
    },
    off(event, listener) {
      listeners.get(String(event))?.delete(listener as (...args: unknown[]) => void);
    },
    disconnect() {
      closedByUser = true;
      isOpen = false;
      clearTimers();
      flushPendingAcks("Disconnected");
      try {
        socket?.close(1000, "client_disconnect");
      } catch {
        // Ignore close errors
      }
      socket = null;
      listeners.clear();
    },
    reconnect() {
      if (closedByUser || (isOpen && socket?.readyState === WebSocket.OPEN)) return;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      reconnectAttempts = 0;
      void openSocket(true);
    },
  };
}
