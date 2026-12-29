"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  createCommsWsClient,
  isCloudflareWsHint,
  type CommsCallIncomingPayload,
  type CommsCallMediaStatePayload,
  type CommsMessageDTO,
  type CommsPresencePayload,
  type CommsRealtimeClient,
  type CommsRealtimeTransport,
  type CommsReceiptPayload,
  type CommsTypingPayload,
  type CommsWebRtcSignalData,
} from "@scholonix/comms-contracts";

export type CommsSocketStatus = "disconnected" | "connecting" | "connected" | "error";

export interface UseCommsSocketOptions {
  surface: "school" | "platform";
  enabled?: boolean;
  onMessageNew?: (payload: { roomId: string; message: CommsMessageDTO }) => void;
  onMessageUpdated?: (payload: { roomId: string; message: CommsMessageDTO }) => void;
  onMessageDeleted?: (payload: { roomId: string; messageId: string; deletedByUserId: string }) => void;
  onReaction?: (payload: { roomId: string; messageId: string; userId: string; emoji: string; added: boolean }) => void;
  onReceipt?: (payload: CommsReceiptPayload) => void;
  onTyping?: (payload: CommsTypingPayload) => void;
  onPresence?: (payload: CommsPresencePayload) => void;
  onRoomLocked?: (payload: { roomId: string; isLocked: boolean; reason?: string }) => void;
  onIncomingCall?: (payload: CommsCallIncomingPayload) => void;
  onCallAccepted?: (payload: { callId: string; roomId: string; peerUserId: string }) => void;
  onCallDeclined?: (payload: { callId: string; roomId: string; peerUserId: string; reason?: string }) => void;
  onCallSignal?: (payload: {
    callId: string;
    roomId: string;
    fromUserId: string;
    signal: CommsWebRtcSignalData;
  }) => void;
  onCallMediaState?: (payload: CommsCallMediaStatePayload) => void;
  onCallEnded?: (payload: { callId: string; roomId: string; endedByUserId: string | null; reason: string; durationSeconds: number }) => void;
  onCallMissed?: (payload: { callId: string; roomId: string; callerUserId: string }) => void;
  onMonitorStats?: (payload: {
    activeCallsCount: number;
    onlineUsersCount: number;
    bySchool: Record<string, { activeCalls: number; onlineUsers: number }>;
  }) => void;
}

export function useCommsSocket(options: UseCommsSocketOptions) {
  const { surface, enabled = true } = options;
  const socketRef = useRef<CommsRealtimeClient | null>(null);
  const cbRef = useRef(options);
  cbRef.current = options;

  const [status, setStatus] = useState<CommsSocketStatus>("disconnected");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let activeSocket: CommsRealtimeClient | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;
    let authRejected = false;

    const endpoint =
      surface === "platform"
        ? "/api/platform/comms/socket-token"
        : "/api/school/comms/socket-token";

    const fetchFreshTicket = async (): Promise<{
      ticket: string;
      realtimeUrl: string;
      transport?: CommsRealtimeTransport;
    } | null> => {
      try {
        const res = await fetch(endpoint, { method: "POST", credentials: "include" });
        if (res.status === 401 || res.status === 403) {
          authRejected = true;
          return null;
        }
        if (!res.ok) return null;
        return (await res.json()) as {
          ticket: string;
          realtimeUrl: string;
          transport?: CommsRealtimeTransport;
        };
      } catch {
        return null;
      }
    };

    const connect = async () => {
      if (cancelled || authRejected) return;
      setStatus("connecting");
      setError(null);
      const json = await fetchFreshTicket();
      if (cancelled) return;
      if (!json?.ticket || !json?.realtimeUrl) {
        setStatus("error");
        setError(authRejected ? "Session expired — please sign in again." : "Realtime server unavailable");
        if (authRejected) return;
        const delay = Math.min(10_000, 1500 * Math.pow(2, retryAttempt));
        retryAttempt += 1;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (!cancelled && !authRejected) void connect();
        }, delay);
        return;
      }
      retryAttempt = 0;

      const useCfWs = isCloudflareWsHint(json.realtimeUrl, json.transport);
      let initialTicketUsed = false;
      activeSocket = useCfWs
        ? createCommsWsClient(json.realtimeUrl, json.ticket, {
            refreshTicket: async () => {
              const next = await fetchFreshTicket();
              return next ? { ticket: next.ticket, realtimeUrl: next.realtimeUrl } : null;
            },
          })
        : (io(json.realtimeUrl, {
            auth: (cb) => {
              if (!initialTicketUsed) {
                initialTicketUsed = true;
                cb({ token: json.ticket });
                return;
              }
              void fetchFreshTicket().then((next) =>
                cb({ token: next?.ticket ?? json.ticket }),
              );
            },
            transports: ["websocket", "polling"],
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 10000,
            timeout: 8000,
          }) as unknown as CommsRealtimeClient);
      socketRef.current = activeSocket;

      activeSocket.on("connect", () => {
        if (!cancelled) {
          setStatus("connected");
          setError(null);
          activeSocket?.emit("call:sync", {}, (res) => {
            if (cancelled || !res?.ok || !res.data?.calls?.length) return;
            const liveIncoming = res.data.calls[0];
            if (liveIncoming) {
              cbRef.current.onIncomingCall?.(liveIncoming);
            }
          });
        }
      });
      activeSocket.on("disconnect", () => {
        if (!cancelled) setStatus("disconnected");
      });
      activeSocket.on("connect_error", (err) => {
        if (!cancelled) {
          setStatus("error");
          setError(err.message);
        }
      });

      activeSocket.on("message:new", (p) => cbRef.current.onMessageNew?.(p));
      activeSocket.on("message:updated", (p) => cbRef.current.onMessageUpdated?.(p));
      activeSocket.on("message:deleted", (p) => cbRef.current.onMessageDeleted?.(p));
      activeSocket.on("message:reaction", (p) => cbRef.current.onReaction?.(p));
      activeSocket.on("receipt:update", (p) => cbRef.current.onReceipt?.(p));
      activeSocket.on("typing:update", (p) => cbRef.current.onTyping?.(p));
      activeSocket.on("presence:update", (p) => cbRef.current.onPresence?.(p));
      activeSocket.on("conversation:locked", (p) => cbRef.current.onRoomLocked?.(p));
      activeSocket.on("call:incoming", (p) => cbRef.current.onIncomingCall?.(p));
      activeSocket.on("call:accepted", (p) => cbRef.current.onCallAccepted?.(p));
      activeSocket.on("call:declined", (p) => cbRef.current.onCallDeclined?.(p));
      activeSocket.on("call:signal", (p) => cbRef.current.onCallSignal?.(p));
      activeSocket.on("call:media-state", (p) => cbRef.current.onCallMediaState?.(p));
      activeSocket.on("call:ended", (p) => cbRef.current.onCallEnded?.(p));
      activeSocket.on("call:missed", (p) => cbRef.current.onCallMissed?.(p));
      activeSocket.on("monitor:call_stats", (p) => cbRef.current.onMonitorStats?.(p));
    };

    const onVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible" && !authRejected) {
        if (activeSocket && !activeSocket.connected) {
          activeSocket.reconnect?.();
        } else if (!activeSocket && !retryTimer) {
          void connect();
        }
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }

    void connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      if (activeSocket) {
        activeSocket.disconnect();
        activeSocket = null;
      }
      socketRef.current = null;
    };
  }, [surface, enabled]);

  const joinRoom = useCallback((roomId: string) => {
    socketRef.current?.emit("conversation:join", { roomId });
  }, []);

  const leaveRoom = useCallback((roomId: string) => {
    socketRef.current?.emit("conversation:leave", { roomId });
  }, []);

  const emitTyping = useCallback((roomId: string, isTyping: boolean) => {
    if (isTyping) {
      socketRef.current?.emit("typing:start", { roomId });
    } else {
      socketRef.current?.emit("typing:stop", { roomId });
    }
  }, []);

  const emitReceipt = useCallback(
    (roomId: string, messageIds: string[], kind: "DELIVERED" | "READ") => {
      if (messageIds.length === 0) return;
      socketRef.current?.emit(
        kind === "READ" ? "receipt:read" : "receipt:delivered",
        { roomId, messageIds },
      );
    },
    [],
  );

  return {
    socketRef,
    status,
    error,
    joinRoom,
    leaveRoom,
    emitTyping,
    emitReceipt,
  };
}
