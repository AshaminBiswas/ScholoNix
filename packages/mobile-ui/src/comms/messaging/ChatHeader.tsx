import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowLeft, MoreVertical, Phone, Users, Video } from "lucide-react-native";
import type { CommsConversationDTO } from "@scholonix/comms-contracts";
import type { MessagingPalette } from "./theme";
import {
  formatListTimestamp,
  getConversationAvatarUrl,
  getConversationDisplayName,
  getInitials,
} from "./types";

/**
 * Compact Instagram/Messenger individual chat header.
 * Shows Voice / Video call icons ONLY when permitted and supported.
 */
export function ChatHeader({
  conversation,
  typingName,
  showAudioCall,
  showVideoCall,
  topInset,
  palette,
  onBack,
  onOpenChatSettings,
  onOpenMembers,
  onOpenThemes,
  onAudioCall,
  onVideoCall,
}: {
  conversation: CommsConversationDTO;
  typingName: string | null;
  showAudioCall: boolean;
  showVideoCall: boolean;
  topInset: number;
  palette: MessagingPalette;
  onBack: () => void;
  onOpenChatSettings?: () => void;
  onOpenMembers?: () => void;
  onOpenThemes?: () => void;
  onAudioCall: () => void;
  onVideoCall: () => void;
}) {
  const displayName = getConversationDisplayName(conversation);
  const avatarUrl = getConversationAvatarUrl(conversation);
  const isOnline = conversation.otherParticipant?.presence === "online";
  const isGroup = conversation.type === "GROUP" || conversation.type === "CLASS";

  let statusText = "";
  if (typingName) {
    statusText = "typing...";
  } else if (isOnline) {
    statusText = "Active now";
  } else if (conversation.otherParticipant?.lastSeenAt) {
    statusText = `Active ${formatListTimestamp(conversation.otherParticipant.lastSeenAt)}`;
  } else if (isGroup) {
    statusText = `${conversation.memberCount} members • Tap to view`;
  }

  return (
    <View
      style={[
        styles.header,
        {
          paddingTop: topInset + 6,
          backgroundColor: palette.headerBg,
          borderBottomColor: palette.divider,
        },
      ]}
    >
      <Pressable
        onPress={onBack}
        hitSlop={10}
        accessibilityLabel="Back to conversations"
        style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
      >
        <ArrowLeft size={23} color={palette.iconColor} strokeWidth={2.2} />
      </Pressable>

      <Pressable
        onPress={isGroup && onOpenMembers ? onOpenMembers : onOpenChatSettings ?? onOpenThemes}
        accessibilityRole="button"
        accessibilityLabel={
          isGroup && onOpenMembers
            ? `View members of ${displayName}`
            : `Open chat settings for ${displayName}`
        }
        style={({ pressed }) => [styles.identity, { opacity: pressed ? 0.72 : 1 }]}
      >
        <View style={styles.avatarWrap}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: palette.avatarBg }]}>
              <Text style={[styles.initials, { color: palette.avatarText }]}>
                {getInitials(displayName)}
              </Text>
            </View>
          )}
          {isOnline ? (
            <View
              style={[
                styles.onlineDot,
                { backgroundColor: palette.online, borderColor: palette.headerBg },
              ]}
            />
          ) : null}
        </View>
        <View style={styles.nameWrap}>
          <Text numberOfLines={1} style={[styles.name, { color: palette.text }]}>
            {displayName}
          </Text>
          {statusText ? (
            <Text
              numberOfLines={1}
              style={[
                styles.status,
                { color: typingName || isOnline ? palette.online : palette.textMuted },
              ]}
            >
              {statusText}
            </Text>
          ) : null}
        </View>
      </Pressable>

      <View style={styles.actions}>
        {isGroup && onOpenMembers ? (
          <Pressable
            onPress={onOpenMembers}
            hitSlop={8}
            accessibilityLabel="View group members"
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Users size={19} color={palette.iconColor} strokeWidth={2} />
          </Pressable>
        ) : null}
        {showAudioCall ? (
          <Pressable
            onPress={onAudioCall}
            hitSlop={8}
            accessibilityLabel="Start audio call"
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Phone size={20} color={palette.iconColor} strokeWidth={2} />
          </Pressable>
        ) : null}
        {showVideoCall ? (
          <Pressable
            onPress={onVideoCall}
            hitSlop={8}
            accessibilityLabel="Start video call"
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Video size={22} color={palette.iconColor} strokeWidth={2} />
          </Pressable>
        ) : null}
        {onOpenChatSettings || onOpenThemes ? (
          <Pressable
            onPress={onOpenChatSettings ?? onOpenThemes}
            hitSlop={8}
            accessibilityLabel="Chat settings"
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <MoreVertical size={20} color={palette.iconColor} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 6,
    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    zIndex: 2,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnChip: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  avatarWrap: {
    position: "relative",
    width: 36,
    height: 36,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontSize: 13,
    fontWeight: "700",
  },
  onlineDot: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
  },
  nameWrap: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 15.5,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  status: {
    fontSize: 11.5,
    fontWeight: "500",
    marginTop: 1,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
});
