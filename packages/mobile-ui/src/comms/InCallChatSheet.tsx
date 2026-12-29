import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Send, X } from "lucide-react-native";
import type { CommsMessageDTO, CommsRealtimeClient } from "@scholonix/comms-contracts";

export interface InCallChatMessage {
  id: string;
  clientTempId?: string | null;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  messageType?: string;
}

/**
 * Pure merge helper used by both mobile & web in-call chat drawers:
 * - Excludes CALL_EVENT rows so the floating chat stays focused on real messages
 * - Deduplicates by server `id` and optimistic `clientTempId`
 * - Preserves chronological order
 */
export function mergeInCallChatMessages(
  base: ReadonlyArray<InCallChatMessage>,
  extra: ReadonlyArray<InCallChatMessage>,
): InCallChatMessage[] {
  const byId = new Map<string, InCallChatMessage>();
  const byTemp = new Map<string, string>();
  const insert = (m: InCallChatMessage) => {
    if (!m || m.messageType === "CALL_EVENT") return;
    if (m.clientTempId && byTemp.has(m.clientTempId)) {
      const oldId = byTemp.get(m.clientTempId)!;
      if (oldId !== m.id) byId.delete(oldId);
    }
    byId.set(m.id, m);
    if (m.clientTempId) byTemp.set(m.clientTempId, m.id);
  };
  for (const m of base) insert(m);
  for (const m of extra) insert(m);
  return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function useLiveInCallMessages({
  roomId,
  initialMessages = [],
  socket,
  currentUserId = "",
  chatOpen,
  onSendMessage,
}: {
  roomId: string;
  initialMessages?: ReadonlyArray<CommsMessageDTO>;
  socket?: CommsRealtimeClient | null;
  currentUserId?: string;
  chatOpen: boolean;
  onSendMessage?: (text: string) => void;
}) {
  const [liveExtra, setLiveExtra] = useState<InCallChatMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;

  useEffect(() => {
    if (chatOpen) {
      setUnreadCount(0);
    }
  }, [chatOpen]);

  useEffect(() => {
    setLiveExtra([]);
    setUnreadCount(0);
  }, [roomId]);

  useEffect(() => {
    if (!socket || !roomId) return;
    // Ensure we are subscribed to the active call's room even if the user answered from another tab/screen
    socket.emit("conversation:join", { roomId });

    const handleNew = (payload: { roomId: string; message: CommsMessageDTO }) => {
      if (payload.roomId !== roomId) return;
      const msg = payload.message;
      if (!msg || msg.messageType === "CALL_EVENT") return;
      setLiveExtra((prev) => mergeInCallChatMessages(prev, [msg]));
      if (!chatOpenRef.current && (!currentUserId || msg.senderId !== currentUserId)) {
        setUnreadCount((c) => Math.min(99, c + 1));
      }
    };

    socket.on("message:new", handleNew);
    return () => {
      socket.off("message:new", handleNew);
    };
  }, [currentUserId, roomId, socket]);

  const combinedMessages = useMemo(
    () => mergeInCallChatMessages(initialMessages, liveExtra).slice(-60),
    [initialMessages, liveExtra],
  );

  const sendMessage = useCallback(
    (rawText: string) => {
      const body = rawText.trim();
      if (!body || !roomId) return;
      if (onSendMessage) {
        onSendMessage(body);
        return;
      }
      const clientTempId = `incall_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const optimistic: InCallChatMessage = {
        id: clientTempId,
        clientTempId,
        senderId: currentUserId || "me",
        senderName: "You",
        body,
        messageType: "TEXT",
        createdAt: new Date().toISOString(),
      };
      setLiveExtra((prev) => mergeInCallChatMessages(prev, [optimistic]));
      socket?.emit(
        "message:send",
        {
          roomId,
          messageType: "TEXT",
          body,
          clientTempId,
        },
        (res) => {
          if (res?.ok && res.data?.message) {
            setLiveExtra((prev) => mergeInCallChatMessages(prev, [res.data!.message]));
          }
        },
      );
    },
    [currentUserId, onSendMessage, roomId, socket],
  );

  return {
    messages: combinedMessages,
    unreadCount,
    sendMessage,
  };
}

export function InCallChatSheet({
  title,
  messages,
  currentUserId = "",
  onSend,
  onClose,
}: {
  title: string;
  messages: ReadonlyArray<InCallChatMessage>;
  currentUserId?: string;
  onSend: (text: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 60);
    return () => clearTimeout(t);
  }, [messages.length]);

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    onSend(text);
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>IN-CALL CHAT</Text>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close in-call chat"
        >
          <X size={18} color="#CBD5E1" />
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        {messages.length === 0 ? (
          <Text style={styles.hint}>
            Send a message to {title} without leaving the call.
          </Text>
        ) : (
          messages.map((m) => {
            const mine = Boolean(
              (currentUserId && m.senderId === currentUserId) || m.senderId === "me",
            );
            return (
              <View
                key={m.id}
                style={[styles.row, mine ? styles.rowMine : styles.rowPeer]}
              >
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubblePeer]}>
                  {!mine ? (
                    <Text style={styles.senderLabel} numberOfLines={1}>
                      {m.senderName}
                    </Text>
                  ) : null}
                  <Text style={styles.bubbleText}>{m.body}</Text>
                  <Text style={styles.timeText}>{formatTime(m.createdAt)}</Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Type message..."
          placeholderTextColor="#94A3B8"
          onSubmitEditing={submit}
          returnKeyType="send"
          style={styles.input}
        />
        <Pressable
          onPress={submit}
          accessibilityRole="button"
          accessibilityLabel="Send in-call message"
          style={styles.sendBtn}
        >
          <Send size={16} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12,
    height: 290,
    maxHeight: "65%",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    backgroundColor: "rgba(13,16,54,0.97)",
    overflow: "hidden",
    zIndex: 35,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.12)",
  },
  headerTitle: {
    color: "#22D3EE",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 12,
    gap: 7,
    flexGrow: 1,
    justifyContent: "flex-end",
  },
  hint: {
    color: "#94A3B8",
    fontSize: 12,
    textAlign: "center",
    marginVertical: 18,
  },
  row: {
    flexDirection: "row",
    width: "100%",
  },
  rowMine: {
    justifyContent: "flex-end",
  },
  rowPeer: {
    justifyContent: "flex-start",
  },
  bubble: {
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: "85%",
    gap: 2,
  },
  bubbleMine: {
    backgroundColor: "#6815F5",
  },
  bubblePeer: {
    backgroundColor: "#1E293B",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  senderLabel: {
    color: "#67E8F9",
    fontSize: 10,
    fontWeight: "800",
  },
  bubbleText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    lineHeight: 17,
  },
  timeText: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 9.5,
    alignSelf: "flex-end",
  },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
  },
  input: {
    flex: 1,
    backgroundColor: "#090A1A",
    color: "#FFFFFF",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12.5,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#6815F5",
    alignItems: "center",
    justifyContent: "center",
  },
});
