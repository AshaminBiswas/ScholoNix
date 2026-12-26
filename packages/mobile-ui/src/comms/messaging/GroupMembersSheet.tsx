import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { AtSign, Search, Users, X } from "lucide-react-native";
import type { CommsParticipantDTO } from "@scholonix/comms-contracts";
import type { MessagingPalette } from "./theme";
import { formatRoleLabel, getInitials } from "./types";

export function GroupMembersSheet({
  visible,
  title,
  participants,
  loading,
  currentUserId,
  bottomInset,
  palette,
  onClose,
  onMention,
}: {
  visible: boolean;
  title: string;
  participants: CommsParticipantDTO[];
  loading: boolean;
  currentUserId: string;
  bottomInset: number;
  palette: MessagingPalette;
  onClose: () => void;
  onMention: (participant: CommsParticipantDTO) => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter(
      (p) =>
        p.userName.toLowerCase().includes(q) ||
        (p.username || "").toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q),
    );
  }, [participants, query]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        style={[styles.overlay, { backgroundColor: palette.overlay }]}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              paddingBottom: Math.max(bottomInset, 18),
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: palette.divider }]}>
            <View style={styles.titleRow}>
              <View style={[styles.iconWrap, { backgroundColor: palette.avatarBg }]}>
                <Users size={17} color={palette.accent} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
                  {title}
                </Text>
                <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                  {participants.length} {participants.length === 1 ? "member" : "members"}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityLabel="Close group members"
              style={styles.closeBtn}
            >
              <X size={19} color={palette.textMuted} />
            </Pressable>
          </View>

          {participants.length > 5 ? (
            <View
              style={[
                styles.searchWrap,
                { backgroundColor: palette.inputBg, borderColor: palette.border },
              ]}
            >
              <Search size={15} color={palette.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search members or @username"
                placeholderTextColor={palette.textMuted}
                style={[styles.searchInput, { color: palette.text }]}
              />
            </View>
          ) : null}

          {loading && participants.length === 0 ? (
            <View style={styles.center}>
              <ActivityIndicator size="small" color={palette.accent} />
              <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                Loading members...
              </Text>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.userId}
              style={styles.list}
              contentContainerStyle={{ paddingVertical: 6 }}
              ListEmptyComponent={
                <View style={styles.center}>
                  <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                    No members match your search.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isMe = item.userId === currentUserId;
                const handle = item.username || "";
                const roomBadge =
                  item.memberRoleInRoom === "OWNER"
                    ? "Owner"
                    : item.memberRoleInRoom === "MODERATOR"
                      ? "Mod"
                      : null;

                return (
                  <View style={[styles.row, { borderBottomColor: palette.divider }]}>
                    <View style={[styles.avatar, { backgroundColor: palette.avatarBg }]}>
                      <Text style={[styles.avatarText, { color: palette.avatarText }]}>
                        {getInitials(item.userName)}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.nameLine}>
                        <Text
                          numberOfLines={1}
                          style={[styles.name, { color: palette.text }]}
                        >
                          {item.userName}
                          {isMe ? " (You)" : ""}
                        </Text>
                        {roomBadge ? (
                          <View style={[styles.badge, { backgroundColor: palette.avatarBg }]}>
                            <Text style={[styles.badgeText, { color: palette.accent }]}>
                              {roomBadge}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[styles.handle, { color: palette.textMuted }]}
                      >
                        {handle ? `@${handle} • ` : ""}
                        {formatRoleLabel(item.role)}
                      </Text>
                    </View>
                    {!isMe && handle ? (
                      <Pressable
                        onPress={() => onMention(item)}
                        accessibilityLabel={`Mention ${item.userName}`}
                        style={({ pressed }) => [
                          styles.mentionBtn,
                          {
                            backgroundColor: palette.inputBg,
                            borderColor: palette.border,
                            opacity: pressed ? 0.72 : 1,
                          },
                        ]}
                      >
                        <AtSign size={13} color={palette.accent} />
                        <Text style={[styles.mentionBtnText, { color: palette.accent }]}>
                          Mention
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              }}
            />
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "75%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    padding: 0,
  },
  list: {
    maxHeight: 380,
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 30,
  },
  emptyText: {
    fontSize: 13,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 13,
    fontWeight: "700",
  },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  name: {
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },
  badge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  handle: {
    fontSize: 12,
    marginTop: 1.5,
  },
  mentionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  mentionBtnText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
});
