import React, { useMemo, useRef } from "react";
import {
  Animated,
  Image,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from "react-native";
import { Download, FileText, Mic, PhoneCall, PhoneMissed, Reply } from "lucide-react-native";
import { MessageStatus } from "./MessageStatus";
import type { MessagingPalette } from "./theme";
import { formatTimeShort, getInitials, type UiMessage } from "./types";

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const SWIPE_REPLY_THRESHOLD = 52;
const SWIPE_MAX_DRAG = 78;

export const MessageBubble = React.memo(function MessageBubble({
  message,
  isMine,
  isFirstInGroup,
  isLastInGroup,
  showAvatar,
  showTime,
  showSenderName,
  palette,
  resolvedAttachmentUrl,
  onReply,
  onPressFailed,
  onLongPress,
  onOpenAttachment,
  onToggleReaction,
}: {
  message: UiMessage;
  isMine: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  showAvatar: boolean;
  showTime: boolean;
  showSenderName: boolean;
  palette: MessagingPalette;
  resolvedAttachmentUrl: string | null;
  onReply?: (msg: UiMessage) => void;
  onPressFailed: (msg: UiMessage) => void;
  onLongPress: (msg: UiMessage) => void;
  onOpenAttachment: (url: string, fileName: string) => void;
  onToggleReaction: (msg: UiMessage, emoji: string) => void;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const triggeredHapticRef = useRef(false);
  const canSwipeReply =
    Boolean(onReply) && message.messageType !== "CALL_EVENT" && !message.deletedAt;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gs) =>
          canSwipeReply && gs.dx > 12 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.4,
        onPanResponderMove: (_, gs) => {
          if (!canSwipeReply) return;
          const clamped = Math.max(0, Math.min(SWIPE_MAX_DRAG, gs.dx));
          translateX.setValue(clamped);
          if (clamped >= SWIPE_REPLY_THRESHOLD && !triggeredHapticRef.current) {
            triggeredHapticRef.current = true;
            if (Platform.OS !== "web") {
              try {
                Vibration.vibrate(10);
              } catch {
                // Ignore vibration failures
              }
            }
          } else if (clamped < SWIPE_REPLY_THRESHOLD - 8) {
            triggeredHapticRef.current = false;
          }
        },
        onPanResponderRelease: (_, gs) => {
          const shouldReply = canSwipeReply && gs.dx >= SWIPE_REPLY_THRESHOLD;
          triggeredHapticRef.current = false;
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: Platform.OS !== "web",
            friction: 7,
            tension: 70,
          }).start();
          if (shouldReply && onReply) {
            onReply(message);
          }
        },
        onPanResponderTerminate: () => {
          triggeredHapticRef.current = false;
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: Platform.OS !== "web",
            friction: 7,
            tension: 70,
          }).start();
        },
      }),
    [canSwipeReply, message, onReply, translateX],
  );

  const replyIconOpacity = translateX.interpolate({
    inputRange: [0, 18, SWIPE_REPLY_THRESHOLD],
    outputRange: [0, 0.45, 1],
    extrapolate: "clamp",
  });
  const replyIconScale = translateX.interpolate({
    inputRange: [0, SWIPE_REPLY_THRESHOLD, SWIPE_MAX_DRAG],
    outputRange: [0.5, 1.08, 1.15],
    extrapolate: "clamp",
  });
  if (message.messageType === "CALL_EVENT") {
    const isMissed = /missed|declined/i.test(message.body);
    return (
      <View style={styles.callEventWrap}>
        <View
          style={[
            styles.callEventPill,
            {
              backgroundColor: isMissed
                ? palette.isDark
                  ? "rgba(239,68,68,0.18)"
                  : "#FEF2F2"
                : palette.inputBg,
            },
          ]}
        >
          {isMissed ? (
            <PhoneMissed size={13} color={palette.danger} />
          ) : (
            <PhoneCall size={12} color={palette.textMuted} />
          )}
          <Text
            style={[
              styles.callEventText,
              { color: isMissed ? palette.danger : palette.textMuted },
            ]}
          >
            {message.body} • {formatTimeShort(message.createdAt)}
          </Text>
        </View>
      </View>
    );
  }

  const isDeleted = Boolean(message.deletedAt);
  const isImage = message.messageType === "IMAGE" && Boolean(resolvedAttachmentUrl);
  const isAudio = message.messageType === "AUDIO" && Boolean(resolvedAttachmentUrl);
  const hasFileAtt = Boolean(message.attachment && !isImage && !isAudio && !isDeleted);
  const bodyMatchesFileName =
    Boolean(message.attachment?.fileName) && message.body === message.attachment?.fileName;

  const bubbleRadius = {
    borderTopLeftRadius: !isMine && !isFirstInGroup ? 6 : 20,
    borderBottomLeftRadius: !isMine && !isLastInGroup ? 6 : 20,
    borderTopRightRadius: isMine && !isFirstInGroup ? 6 : 20,
    borderBottomRightRadius: isMine && !isLastInGroup ? 6 : 20,
  };

  return (
    <View style={styles.swipeContainer} {...(canSwipeReply ? panResponder.panHandlers : {})}>
      {canSwipeReply ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.replySwipeBadge,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              opacity: replyIconOpacity,
              transform: [{ scale: replyIconScale }],
            },
          ]}
        >
          <Reply size={16} color={palette.accent} strokeWidth={2.4} />
        </Animated.View>
      ) : null}

      <Animated.View
        style={[
          styles.row,
          {
            justifyContent: isMine ? "flex-end" : "flex-start",
            marginTop: isFirstInGroup ? 10 : 2,
            transform: [{ translateX }],
          },
        ]}
      >
      {!isMine ? (
        <View style={styles.avatarSlot}>
          {showAvatar ? (
            <View style={[styles.miniAvatar, { backgroundColor: palette.avatarBg }]}>
              <Text style={[styles.miniAvatarText, { color: palette.avatarText }]}>
                {getInitials(message.senderName)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.bubbleCol, { alignItems: isMine ? "flex-end" : "flex-start" }]}>
        {showSenderName && !isMine && isFirstInGroup ? (
          <Text style={[styles.senderName, { color: palette.textMuted }]}>
            {message.senderName}
          </Text>
        ) : null}

        <Pressable
          onPress={() => {
            if (message._localState === "FAILED") {
              onPressFailed(message);
            }
          }}
          onLongPress={() => {
            if (!isDeleted) onLongPress(message);
          }}
          delayLongPress={280}
          style={[
            styles.bubble,
            styles.luxuryBubbleShadow,
            bubbleRadius,
            isImage && bodyMatchesFileName ? styles.imageBubble : null,
            {
              backgroundColor: isMine ? palette.sentBubble : palette.receivedBubble,
              borderWidth: isMine ? StyleSheet.hairlineWidth : palette.isDark ? StyleSheet.hairlineWidth : StyleSheet.hairlineWidth,
              borderColor: isMine ? palette.sentBubbleBorder : palette.border,
              opacity: message._localState === "SENDING" ? 0.78 : 1,
            },
          ]}
        >
          {message.replyToSnippet && !isDeleted ? (
            <View
              style={[
                styles.replyBox,
                {
                  borderLeftColor: isMine ? "rgba(255,255,255,0.65)" : palette.accent,
                  backgroundColor: isMine ? "rgba(255,255,255,0.14)" : palette.surface,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.replyText,
                  { color: isMine ? "rgba(255,255,255,0.9)" : palette.textSecondary },
                ]}
              >
                {message.replyToSnippet}
              </Text>
            </View>
          ) : null}

          {isImage && resolvedAttachmentUrl && !isDeleted ? (
            <Pressable
              onPress={() =>
                onOpenAttachment(resolvedAttachmentUrl, message.attachment?.fileName || "image.jpg")
              }
            >
              <Image source={{ uri: resolvedAttachmentUrl }} style={styles.msgImage} />
            </Pressable>
          ) : null}

          {isAudio && resolvedAttachmentUrl && !isDeleted ? (
            Platform.OS === "web" ? (
              <View style={styles.audioWebWrap}>
                {React.createElement("audio", {
                  controls: true,
                  src: resolvedAttachmentUrl,
                  style: { height: 32, maxWidth: 210 },
                })}
              </View>
            ) : (
              <Pressable
                onPress={() =>
                  onOpenAttachment(resolvedAttachmentUrl, message.attachment?.fileName || "voice.m4a")
                }
                style={styles.fileRow}
              >
                <View
                  style={[
                    styles.fileIcon,
                    { backgroundColor: isMine ? "rgba(255,255,255,0.2)" : palette.avatarBg },
                  ]}
                >
                  <Mic size={16} color={isMine ? "#FFFFFF" : palette.accent} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    style={[styles.fileName, { color: isMine ? palette.sentText : palette.receivedText }]}
                  >
                    Voice message
                  </Text>
                  <Text style={[styles.fileMeta, { color: isMine ? palette.sentMeta : palette.receivedMeta }]}>
                    Tap to play
                  </Text>
                </View>
              </Pressable>
            )
          ) : null}

          {hasFileAtt && message.attachment ? (
            <Pressable
              onPress={() => {
                if (resolvedAttachmentUrl) {
                  onOpenAttachment(resolvedAttachmentUrl, message.attachment!.fileName);
                }
              }}
              style={[
                styles.fileRow,
                {
                  backgroundColor: isMine ? "rgba(255,255,255,0.14)" : palette.surface,
                  borderRadius: 12,
                  padding: 8,
                },
              ]}
            >
              <View
                style={[
                  styles.fileIcon,
                  { backgroundColor: isMine ? "rgba(255,255,255,0.2)" : palette.avatarBg },
                ]}
              >
                <FileText size={16} color={isMine ? "#FFFFFF" : palette.accent} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  numberOfLines={1}
                  style={[styles.fileName, { color: isMine ? palette.sentText : palette.receivedText }]}
                >
                  {message.attachment.fileName}
                </Text>
                {message.attachment.fileSizeBytes > 0 ? (
                  <Text
                    style={[styles.fileMeta, { color: isMine ? palette.sentMeta : palette.receivedMeta }]}
                  >
                    {formatFileSize(message.attachment.fileSizeBytes)}
                  </Text>
                ) : null}
              </View>
              {resolvedAttachmentUrl ? (
                <Download size={15} color={isMine ? "#FFFFFF" : palette.textMuted} />
              ) : null}
            </Pressable>
          ) : null}

          {!((isImage || isAudio || hasFileAtt) && bodyMatchesFileName) || isDeleted ? (
            <Text
              style={[
                styles.bodyText,
                {
                  color: isMine ? palette.sentText : palette.receivedText,
                  fontStyle: isDeleted ? "italic" : "normal",
                  opacity: isDeleted ? 0.72 : 1,
                },
              ]}
            >
              {message.body}
            </Text>
          ) : null}

          {message._localState === "FAILED" ? (
            <Text style={styles.failedHint}>Tap to retry</Text>
          ) : null}

          {showTime || isMine ? (
            <View style={[styles.metaRow, { justifyContent: isMine ? "flex-end" : "flex-start" }]}>
              {message.editedAt && !isDeleted ? (
                <Text
                  style={[styles.metaText, { color: isMine ? palette.sentMeta : palette.receivedMeta }]}
                >
                  edited
                </Text>
              ) : null}
              {showTime ? (
                <Text
                  style={[styles.metaText, { color: isMine ? palette.sentMeta : palette.receivedMeta }]}
                >
                  {formatTimeShort(message.createdAt)}
                </Text>
              ) : null}
              {isMine ? (
                <MessageStatus
                  localState={message._localState}
                  receiptStatus={message.receiptStatus}
                  palette={palette}
                />
              ) : null}
            </View>
          ) : null}
        </Pressable>

        {message.reactions.length > 0 ? (
          <View
            style={[
              styles.reactionsRow,
              { justifyContent: isMine ? "flex-end" : "flex-start" },
            ]}
          >
            {message.reactions.map((r) => (
              <Pressable
                key={r.emoji}
                onPress={() => onToggleReaction(message, r.emoji)}
                style={[
                  styles.reactionPill,
                  {
                    backgroundColor: palette.surface,
                    borderColor: r.reactedByMe ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text style={[styles.reactionText, { color: palette.text }]}>
                  {r.emoji}
                  {r.count > 1 ? ` ${r.count}` : ""}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  swipeContainer: {
    position: "relative",
    justifyContent: "center",
  },
  replySwipeBadge: {
    position: "absolute",
    left: 16,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0F172A",
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 14,
  },
  luxuryBubbleShadow: {
    shadowColor: "#0F172A",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  avatarSlot: {
    width: 32,
    marginRight: 6,
    alignItems: "center",
  },
  miniAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  miniAvatarText: {
    fontSize: 10,
    fontWeight: "700",
  },
  bubbleCol: {
    flex: 1,
    maxWidth: "78%",
  },
  senderName: {
    fontSize: 11,
    fontWeight: "600",
    marginLeft: 10,
    marginBottom: 3,
  },
  bubble: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    maxWidth: "100%",
  },
  imageBubble: {
    padding: 3,
    overflow: "hidden",
  },
  msgImage: {
    width: 220,
    height: 180,
    borderRadius: 16,
  },
  audioWebWrap: {
    paddingVertical: 2,
  },
  replyBox: {
    borderLeftWidth: 2.5,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 5,
  },
  replyText: {
    fontSize: 11.5,
  },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minWidth: 185,
  },
  fileIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  fileName: {
    fontSize: 13,
    fontWeight: "600",
  },
  fileMeta: {
    fontSize: 10.5,
    marginTop: 1,
  },
  bodyText: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  failedHint: {
    color: "#FECACA",
    fontSize: 10.5,
    fontWeight: "600",
    marginTop: 3,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  metaText: {
    fontSize: 10,
  },
  reactionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: -6,
    marginHorizontal: 6,
  },
  reactionPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  reactionText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  callEventWrap: {
    alignItems: "center",
    marginVertical: 10,
  },
  callEventPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  callEventText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
});
