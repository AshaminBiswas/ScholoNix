import type {
  CommsCallIncomingPayload,
  CommsCallMediaStatePayload,
  CommsMessageDTO,
  CommsPresencePayload,
  CommsReceiptPayload,
  CommsRtcProvider,
  CommsTypingPayload,
} from "./types";
import type { CommsIceServerDTO, CommsWebRtcSignalData } from "./webrtc-ice";

export interface SocketAck<T = Record<string, never>> {
  ok: boolean;
  error?: string;
  code?: string;
  data?: T;
}

export interface ClientToServerEvents {
  "conversation:join": (
    payload: { roomId: string },
    ack?: (res: SocketAck<{ roomId: string; joined: boolean }>) => void,
  ) => void;
  "conversation:leave": (payload: { roomId: string }) => void;
  "message:send": (
    payload: {
      roomId: string;
      body: string;
      messageType?: CommsMessageDTO["messageType"];
      clientTempId?: string;
      replyToMessageId?: string | null;
      replyToSnippet?: string | null;
      attachmentId?: string | null;
      metadata?: Record<string, unknown> | null;
    },
    ack?: (res: SocketAck<{ message: CommsMessageDTO; duplicate?: boolean }>) => void,
  ) => void;
  "message:edit": (
    payload: { roomId: string; messageId: string; body: string },
    ack?: (res: SocketAck<{ message: CommsMessageDTO }>) => void,
  ) => void;
  "message:delete": (
    payload: { roomId: string; messageId: string },
    ack?: (res: SocketAck<{ messageId: string }>) => void,
  ) => void;
  "message:react": (
    payload: { roomId: string; messageId: string; emoji: string },
    ack?: (res: SocketAck<{ added: boolean }>) => void,
  ) => void;
  "receipt:delivered": (payload: { roomId: string; messageIds: string[] }) => void;
  "receipt:read": (payload: { roomId: string; messageIds: string[] }) => void;
  "typing:start": (payload: { roomId: string }) => void;
  "typing:stop": (payload: { roomId: string }) => void;
  "presence:set": (payload: { status: "online" | "away" }) => void;
  "sync:catchup": (
    payload: { rooms: Array<{ roomId: string; since?: string | null }> },
    ack?: (res: SocketAck<{ messagesByRoom: Record<string, CommsMessageDTO[]> }>) => void,
  ) => void;
  "call:initiate": (
    payload: {
      roomId: string;
      callType: "AUDIO" | "VIDEO";
      targetUserIds: string[];
      scope?: "DM" | "GROUP" | "CLASS" | "TRIP" | "SUPPORT" | "INTERNAL";
      tripId?: string | null;
    },
    ack?: (
      res: SocketAck<{
        callId: string;
        rtcProvider: CommsRtcProvider;
        meetingId: string;
        authToken: string;
        iceServers?: CommsIceServerDTO[];
      }>,
    ) => void,
  ) => void;
  "call:ringing": (payload: { callId: string; roomId?: string }) => void;
  "call:accept": (
    payload: { callId: string; roomId?: string },
    ack?: (
      res: SocketAck<{
        callId: string;
        rtcProvider: CommsRtcProvider;
        meetingId: string;
        authToken: string;
        iceServers?: CommsIceServerDTO[];
      }>,
    ) => void,
  ) => void;
  "call:signal": (payload: {
    callId: string;
    roomId?: string;
    targetUserId?: string;
    signal: CommsWebRtcSignalData;
  }) => void;
  "call:decline": (payload: { callId: string; roomId?: string; reason?: string }) => void;
  "call:media-state": (payload: {
    callId: string;
    roomId: string;
    userId?: string;
    audioMuted: boolean;
    videoEnabled: boolean;
    screenSharing?: boolean;
  }) => void;
  "call:end": (payload: { callId: string; roomId?: string; reason?: string }) => void;
  "call:sync": (
    payload: Record<string, never>,
    ack?: (res: SocketAck<{ calls: CommsCallIncomingPayload[] }>) => void,
  ) => void;
}

export interface ServerToClientEvents {
  "message:new": (payload: { roomId: string; message: CommsMessageDTO }) => void;
  "message:updated": (payload: { roomId: string; message: CommsMessageDTO }) => void;
  "message:deleted": (payload: {
    roomId: string;
    messageId: string;
    deletedByUserId: string;
  }) => void;
  "message:reaction": (payload: {
    roomId: string;
    messageId: string;
    userId: string;
    emoji: string;
    added: boolean;
  }) => void;
  "receipt:update": (payload: CommsReceiptPayload) => void;
  "typing:update": (payload: CommsTypingPayload) => void;
  "presence:update": (payload: CommsPresencePayload) => void;
  "conversation:locked": (payload: { roomId: string; isLocked: boolean; reason?: string }) => void;
  "auth:revoked": (payload: { reason: string }) => void;
  "call:incoming": (payload: CommsCallIncomingPayload) => void;
  "call:ringing": (payload: { callId: string; roomId: string; peerUserId: string }) => void;
  "call:accepted": (payload: { callId: string; roomId: string; peerUserId: string }) => void;
  "call:signal": (payload: {
    callId: string;
    roomId: string;
    fromUserId: string;
    signal: CommsWebRtcSignalData;
  }) => void;
  "call:declined": (payload: {
    callId: string;
    roomId: string;
    peerUserId: string;
    reason?: string;
  }) => void;
  "call:media-state": (payload: CommsCallMediaStatePayload) => void;
  "call:ended": (payload: {
    callId: string;
    roomId: string;
    endedByUserId: string | null;
    reason: string;
    durationSeconds: number;
  }) => void;
  "call:missed": (payload: { callId: string; roomId: string; callerUserId: string }) => void;
  "monitor:call_stats": (payload: {
    activeCallsCount: number;
    onlineUsersCount: number;
    bySchool: Record<string, { activeCalls: number; onlineUsers: number }>;
  }) => void;
}
