import React, { useEffect, useMemo, useRef } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { ArrowUp } from "lucide-react-native";
import { ChatMessagesSkeleton } from "../../skeleton";
import { resolveCommsAssetUrl } from "../media-picker";
import { MessageBubble } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";
import type { MessagingPalette } from "./theme";
import { formatDateSeparator, type MessageListRow, type UiMessage } from "./types";

const GROUP_WINDOW_MS = 3 * 60_000;

export const MessageList = React.memo(function MessageList({
  roomId,
  messages,
  loading,
  loadingOlder = false,
  hasMoreOlder = false,
  currentUserId,
  isGroup,
  firstUnreadMessageId,
  typingName,
  baseUrl,
  authToken,
  palette,
  onLoadOlder,
  onReply,
  onPressFailed,
  onLongPressMessage,
  onOpenAttachment,
  onToggleReaction,
}: {
  roomId?: string;
  messages: UiMessage[];
  loading: boolean;
  loadingOlder?: boolean;
  hasMoreOlder?: boolean;
  currentUserId: string;
  isGroup: boolean;
  firstUnreadMessageId: string | null;
  typingName: string | null;
  baseUrl: string;
  authToken?: string;
  palette: MessagingPalette;
  onLoadOlder?: () => void;
  onReply?: (msg: UiMessage) => void;
  onPressFailed: (msg: UiMessage) => void;
  onLongPressMessage: (msg: UiMessage) => void;
  onOpenAttachment: (url: string, fileName: string) => void;
  onToggleReaction: (msg: UiMessage, emoji: string) => void;
}) {
  const listRef = useRef<FlatList<MessageListRow> | null>(null);
  const nearBottomRef = useRef(true);
  const needsInitialSnapRef = useRef(true);
  const prevRoomIdRef = useRef<string | undefined>(undefined);
  const prevFirstMsgIdRef = useRef<string | undefined>(undefined);
  const prevLastMsgIdRef = useRef<string | undefined>(undefined);
  const snapTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearSnapTimers = () => {
    for (const t of snapTimersRef.current) clearTimeout(t);
    snapTimersRef.current = [];
  };

  const scheduleSnapToBottom = (animated = false) => {
    clearSnapTimers();
    const run = () => {
      listRef.current?.scrollToEnd({ animated });
    };
    requestAnimationFrame(run);
    snapTimersRef.current.push(setTimeout(run, 60));
    snapTimersRef.current.push(setTimeout(run, 180));
    snapTimersRef.current.push(setTimeout(run, 340));
  };

  useEffect(() => {
    if (prevRoomIdRef.current !== roomId) {
      prevRoomIdRef.current = roomId;
      nearBottomRef.current = true;
      needsInitialSnapRef.current = true;
      prevFirstMsgIdRef.current = undefined;
      prevLastMsgIdRef.current = undefined;
      if (messages.length > 0) {
        scheduleSnapToBottom(false);
      }
    }
    return () => {
      clearSnapTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  useEffect(() => {
    if (messages.length > 0 && needsInitialSnapRef.current && !loadingOlder) {
      scheduleSnapToBottom(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, loading, loadingOlder]);

  useEffect(() => {
    if (typingName && nearBottomRef.current) {
      const id = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 40);
      return () => clearTimeout(id);
    }
  }, [typingName]);

  const rows = useMemo<MessageListRow[]>(() => {
    const out: MessageListRow[] = [];
    let lastDateLabel = "";

    for (let i = 0; i < messages.length; i += 1) {
      const msg = messages[i]!;
      const prev = i > 0 ? messages[i - 1]! : null;
      const next = i < messages.length - 1 ? messages[i + 1]! : null;

      const dateLabel = formatDateSeparator(msg.createdAt);
      if (dateLabel && dateLabel !== lastDateLabel) {
        out.push({ kind: "date", key: `d:${dateLabel}:${i}`, label: dateLabel });
        lastDateLabel = dateLabel;
      }

      if (firstUnreadMessageId && msg.id === firstUnreadMessageId) {
        out.push({ kind: "unread", key: `u:${msg.id}` });
      }

      const isMine = msg.senderId === currentUserId;
      const sameDayAsPrev = prev ? formatDateSeparator(prev.createdAt) === dateLabel : false;
      const sameDayAsNext = next ? formatDateSeparator(next.createdAt) === dateLabel : false;
      const closeToPrev =
        prev && sameDayAsPrev && prev.messageType !== "CALL_EVENT" && msg.messageType !== "CALL_EVENT"
          ? Math.abs(new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime()) <
            GROUP_WINDOW_MS
          : false;
      const closeToNext =
        next && sameDayAsNext && next.messageType !== "CALL_EVENT" && msg.messageType !== "CALL_EVENT"
          ? Math.abs(new Date(next.createdAt).getTime() - new Date(msg.createdAt).getTime()) <
            GROUP_WINDOW_MS
          : false;

      const isFirstInGroup =
        !prev || prev.senderId !== msg.senderId || !closeToPrev || msg.id === firstUnreadMessageId;
      const isLastInGroup =
        !next || next.senderId !== msg.senderId || !closeToNext || next.id === firstUnreadMessageId;

      out.push({
        kind: "message",
        key: msg.clientTempId || msg.id,
        message: msg,
        isMine,
        isFirstInGroup,
        isLastInGroup,
        showAvatar: !isMine && isLastInGroup,
        showTime: isLastInGroup,
      });
    }
    return out;
  }, [currentUserId, firstUnreadMessageId, messages]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    nearBottomRef.current = distanceFromBottom < 140;
  };

  if (loading && messages.length === 0) {
    return <ChatMessagesSkeleton mode={palette.isDark ? "dark" : "light"} />;
  }

  return (
    <FlatList
      ref={listRef}
      data={rows}
      keyExtractor={(item) => item.key}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={
        Platform.OS === "web"
          ? ({ scrollbarWidth: "none", msOverflowStyle: "none" } as object)
          : undefined
      }
      initialNumToRender={16}
      maxToRenderPerBatch={10}
      windowSize={7}
      removeClippedSubviews={Platform.OS !== "web"}
      maintainVisibleContentPosition={loadingOlder ? { minIndexForVisible: 0 } : undefined}
      onScroll={handleScroll}
      onScrollBeginDrag={() => {
        needsInitialSnapRef.current = false;
        clearSnapTimers();
      }}
      onLayout={() => {
        if (needsInitialSnapRef.current && messages.length > 0 && !loadingOlder) {
          requestAnimationFrame(() => {
            listRef.current?.scrollToEnd({ animated: false });
          });
        }
      }}
      scrollEventThrottle={100}
      onContentSizeChange={() => {
        const firstId = messages[0]?.id;
        const lastId = messages[messages.length - 1]?.id;
        const prependedOlder =
          Boolean(prevFirstMsgIdRef.current) &&
          Boolean(firstId) &&
          firstId !== prevFirstMsgIdRef.current &&
          lastId === prevLastMsgIdRef.current;
        prevFirstMsgIdRef.current = firstId;
        prevLastMsgIdRef.current = lastId;
        if (
          !prependedOlder &&
          !loadingOlder &&
          (needsInitialSnapRef.current || nearBottomRef.current)
        ) {
          listRef.current?.scrollToEnd({ animated: false });
        }
      }}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        hasMoreOlder && onLoadOlder ? (
          <View style={styles.olderWrap}>
            <Pressable
              onPress={onLoadOlder}
              disabled={loadingOlder}
              accessibilityLabel="Load older messages"
              style={({ pressed }) => [
                styles.olderBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  opacity: loadingOlder || pressed ? 0.72 : 1,
                },
              ]}
            >
              {loadingOlder ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : (
                <ArrowUp size={13} color={palette.accent} strokeWidth={2.2} />
              )}
              <Text style={[styles.olderText, { color: palette.accent }]}>
                {loadingOlder ? "Loading older..." : "Load older messages"}
              </Text>
            </Pressable>
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyText, { color: palette.textMuted }]}>
            No messages yet. Say hello!
          </Text>
        </View>
      }
      ListFooterComponent={
        typingName ? <TypingIndicator name={typingName} palette={palette} /> : undefined
      }
      renderItem={({ item }) => {
        if (item.kind === "date") {
          return (
            <View style={styles.dateWrap}>
              <View style={[styles.datePill, { backgroundColor: palette.datePillBg }]}>
                <Text style={[styles.dateText, { color: palette.datePillText }]}>
                  {item.label}
                </Text>
              </View>
            </View>
          );
        }
        if (item.kind === "unread") {
          return (
            <View style={styles.unreadRow}>
              <View style={[styles.unreadLine, { backgroundColor: palette.divider }]} />
              <Text style={[styles.unreadLabel, { color: palette.accent }]}>Unread messages</Text>
              <View style={[styles.unreadLine, { backgroundColor: palette.divider }]} />
            </View>
          );
        }
        const url = item.message.attachment?.downloadUrl
          ? resolveCommsAssetUrl(baseUrl, item.message.attachment.downloadUrl)
          : null;
        return (
          <MessageBubble
            message={item.message}
            isMine={item.isMine}
            isFirstInGroup={item.isFirstInGroup}
            isLastInGroup={item.isLastInGroup}
            showAvatar={item.showAvatar}
            showTime={item.showTime}
            showSenderName={isGroup}
            palette={palette}
            resolvedAttachmentUrl={url}
            authToken={authToken}
            onReply={onReply}
            onPressFailed={onPressFailed}
            onLongPress={onLongPressMessage}
            onOpenAttachment={onOpenAttachment}
            onToggleReaction={onToggleReaction}
          />
        );
      }}
    />
  );
});

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingTop: 10,
    paddingBottom: 18,
    flexGrow: 1,
  },
  olderWrap: {
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 8,
  },
  olderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  olderText: {
    fontSize: 12,
    fontWeight: "600",
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 13.5,
  },
  dateWrap: {
    alignItems: "center",
    marginVertical: 12,
  },
  datePill: {
    paddingHorizontal: 13,
    paddingVertical: 4,
    borderRadius: 999,
  },
  dateText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  unreadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    marginVertical: 10,
  },
  unreadLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  unreadLabel: {
    fontSize: 11.5,
    fontWeight: "700",
  },
});
