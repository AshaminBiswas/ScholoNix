import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { BellOff, PhoneMissed } from "lucide-react-native";
import type { CommsConversationDTO } from "@scholonix/comms-contracts";
import type { MessagingPalette } from "./theme";
import {
  formatListTimestamp,
  getConversationAvatarUrl,
  getConversationDisplayName,
  getInitials,
} from "./types";

export const ConversationItem = React.memo(function ConversationItem({
  conversation,
  palette,
  onPress,
  onLongPress,
}: {
  conversation: CommsConversationDTO;
  palette: MessagingPalette;
  onPress: (conv: CommsConversationDTO) => void;
  onLongPress: (conv: CommsConversationDTO) => void;
}) {
  const displayName = getConversationDisplayName(conversation);
  const avatarUrl = getConversationAvatarUrl(conversation);
  const isOnline = conversation.otherParticipant?.presence === "online";
  const hasUnread = conversation.unreadCount > 0;
  const preview =
    conversation.lastMessagePreview ||
    (conversation.type === "GROUP" || conversation.type === "CLASS"
      ? `${conversation.memberCount} members`
      : "Start a conversation");
  const ts = formatListTimestamp(conversation.lastMessageAt);

  return (
    <Pressable
      onPress={() => onPress(conversation)}
      onLongPress={() => onLongPress(conversation)}
      delayLongPress={320}
      accessibilityRole="button"
      accessibilityLabel={`${displayName}${hasUnread ? `, ${conversation.unreadCount} unread` : ""}`}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? palette.inputBg : palette.bg,
        },
      ]}
    >
      <View style={styles.avatarWrap}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
        ) : (
          <View style={[styles.avatarFallback, { backgroundColor: palette.avatarBg }]}>
            <Text style={[styles.avatarText, { color: palette.avatarText }]}>
              {getInitials(displayName)}
            </Text>
          </View>
        )}
        {isOnline ? (
          <View
            style={[
              styles.onlineDot,
              { backgroundColor: palette.online, borderColor: palette.bg },
            ]}
          />
        ) : null}
      </View>

      <View style={styles.content}>
        <View style={styles.topLine}>
          <Text
            numberOfLines={1}
            style={[
              styles.name,
              {
                color: palette.text,
                fontWeight: hasUnread ? "700" : "500",
              },
            ]}
          >
            {displayName}
          </Text>
          <View style={styles.timeRow}>
            {conversation.isMutedByMe ? (
              <BellOff size={13} color={palette.textMuted} />
            ) : null}
            {ts ? (
              <Text
                style={[
                  styles.time,
                  {
                    color: hasUnread ? palette.accent : palette.textMuted,
                    fontWeight: hasUnread ? "700" : "400",
                  },
                ]}
              >
                {ts}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.bottomLine}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 }}>
            {/^missed\s/i.test(preview) ? (
              <PhoneMissed size={13} color={palette.danger} />
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.preview,
                {
                  color: /^missed\s/i.test(preview)
                    ? palette.danger
                    : hasUnread
                      ? palette.text
                      : palette.textMuted,
                  fontWeight: hasUnread ? "600" : "400",
                },
              ]}
            >
              {preview}
            </Text>
          </View>
          {hasUnread ? (
            <View style={styles.unreadGroup}>
              {conversation.unreadCount > 1 ? (
                <View style={[styles.badge, { backgroundColor: palette.unreadBadge }]}>
                  <Text style={styles.badgeText}>
                    {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
                  </Text>
                </View>
              ) : (
                <View style={[styles.unreadDot, { backgroundColor: palette.unreadBadge }]} />
              )}
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 13,
  },
  avatarWrap: {
    position: "relative",
    width: 54,
    height: 54,
  },
  avatarImg: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  avatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 17,
    fontWeight: "700",
  },
  onlineDot: {
    position: "absolute",
    right: 1,
    bottom: 1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  name: {
    flex: 1,
    fontSize: 15,
    letterSpacing: -0.1,
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  time: {
    fontSize: 12,
  },
  bottomLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  preview: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 18,
  },
  unreadGroup: {
    flexDirection: "row",
    alignItems: "center",
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
});
