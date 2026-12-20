import "server-only";
import type { ChatMessageRecord } from "@/modules/communication/chat-video-types";
import {
  isCrossInstancePubSubEnabled,
  publishRealtimeChannel,
  subscribeRealtimeChannel,
} from "@/server/integrations/redis/pubsub";

type ChatMessageListener = (message: ChatMessageRecord) => void;

const globalForChatRt = globalThis as unknown as {
  __scholonixChatRoomListeners?: Map<string, Set<ChatMessageListener>>;
  __scholonixChatRoomUnsub?: Map<string, () => void>;
};

function roomKey(schoolId: string, roomId: string): string {
  return `${schoolId}:${roomId}`;
}

function redisRoomChannel(schoolId: string, roomId: string): string {
  return `scholonix:rt:chat:${schoolId}:${roomId}`;
}

function getRoomListenersMap(): Map<string, Set<ChatMessageListener>> {
  if (!globalForChatRt.__scholonixChatRoomListeners) {
    globalForChatRt.__scholonixChatRoomListeners = new Map();
  }
  return globalForChatRt.__scholonixChatRoomListeners;
}

function getRoomPubSubUnsubMap(): Map<string, () => void> {
  if (!globalForChatRt.__scholonixChatRoomUnsub) {
    globalForChatRt.__scholonixChatRoomUnsub = new Map();
  }
  return globalForChatRt.__scholonixChatRoomUnsub;
}

function deliverLocally(schoolId: string, roomId: string, message: ChatMessageRecord): number {
  const listeners = getRoomListenersMap().get(roomKey(schoolId, roomId));
  if (!listeners || listeners.size === 0) return 0;
  for (const listener of listeners) {
    try {
      listener(message);
    } catch {
      // Isolate individual viewer stream errors
    }
  }
  return listeners.size;
}

export const chatRealtimeGateway = {
  isCrossInstanceEnabled(): boolean {
    return isCrossInstancePubSubEnabled();
  },

  getActiveRoomViewerCount(schoolId: string, roomId: string): number {
    return getRoomListenersMap().get(roomKey(schoolId, roomId))?.size ?? 0;
  },

  subscribeRoomMessages(
    schoolId: string,
    roomId: string,
    listener: ChatMessageListener,
  ): () => void {
    const key = roomKey(schoolId, roomId);
    const map = getRoomListenersMap();
    const unsubMap = getRoomPubSubUnsubMap();

    let set = map.get(key);
    const isFirst = !set || set.size === 0;
    if (!set) {
      set = new Set();
      map.set(key, set);
    }
    set.add(listener);

    if (isFirst && isCrossInstancePubSubEnabled()) {
      const channel = redisRoomChannel(schoolId, roomId);
      const unsubRemote = subscribeRealtimeChannel(channel, (payload) => {
        if (payload && typeof payload === "object" && "id" in payload && "roomId" in payload) {
          deliverLocally(schoolId, roomId, payload as ChatMessageRecord);
        }
      });
      unsubMap.set(key, unsubRemote);
    }

    let cleaned = false;
    return () => {
      if (cleaned) return;
      cleaned = true;
      const current = map.get(key);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        map.delete(key);
        const unsubRemote = unsubMap.get(key);
        if (unsubRemote) {
          unsubMap.delete(key);
          unsubRemote();
        }
      }
    };
  },

  publishRoomMessage(
    schoolId: string,
    roomId: string,
    message: ChatMessageRecord,
  ): number {
    const localCount = deliverLocally(schoolId, roomId, message);
    if (isCrossInstancePubSubEnabled()) {
      void publishRealtimeChannel(redisRoomChannel(schoolId, roomId), message);
    }
    return localCount;
  },
};
