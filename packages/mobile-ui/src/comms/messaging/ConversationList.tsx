import React from "react";
import {
  FlatList,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MessageCircle, Search } from "lucide-react-native";
import type { CommsConversationDTO } from "@scholonix/comms-contracts";
import { ConversationListSkeleton } from "../../skeleton";
import { ConversationItem } from "./ConversationItem";
import type { MessagingPalette } from "./theme";
import { formatRoleLabel, getInitials, type CommsContactItem } from "./types";

type ListEntry =
  | { kind: "conversation"; key: string; data: CommsConversationDTO }
  | { kind: "contact-header"; key: string }
  | { kind: "contact"; key: string; data: CommsContactItem };

export const ConversationList = React.memo(function ConversationList({
  conversations,
  matchingContacts,
  searchQuery,
  loading,
  refreshing,
  bottomInset,
  palette,
  onRefresh,
  onSelectConversation,
  onLongPressConversation,
  onSelectContact,
  onNewMessage,
}: {
  conversations: CommsConversationDTO[];
  matchingContacts: CommsContactItem[];
  searchQuery: string;
  loading: boolean;
  refreshing: boolean;
  bottomInset: number;
  palette: MessagingPalette;
  onRefresh: () => void;
  onSelectConversation: (conv: CommsConversationDTO) => void;
  onLongPressConversation: (conv: CommsConversationDTO) => void;
  onSelectContact: (contact: CommsContactItem) => void;
  onNewMessage: () => void;
}) {
  const isSearching = searchQuery.trim().length > 0;

  const entries: ListEntry[] = [];
  for (const conv of conversations) {
    entries.push({ kind: "conversation", key: `c:${conv.id}`, data: conv });
  }
  if (isSearching && matchingContacts.length > 0) {
    entries.push({ kind: "contact-header", key: "contact-header" });
    for (const contact of matchingContacts) {
      entries.push({ kind: "contact", key: `u:${contact.userId}`, data: contact });
    }
  }

  if (loading && conversations.length === 0) {
    return <ConversationListSkeleton mode={palette.isDark ? "dark" : "light"} />;
  }

  return (
    <FlatList
      data={entries}
      keyExtractor={(item) => item.key}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={
        Platform.OS === "web"
          ? ({ scrollbarWidth: "none", msOverflowStyle: "none" } as object)
          : undefined
      }
      contentContainerStyle={[
        styles.listContent,
        { paddingBottom: Math.max(bottomInset, 16) + 12 },
        entries.length === 0 ? styles.emptyContainer : null,
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={palette.accent}
          colors={[palette.accent]}
        />
      }
      ListEmptyComponent={
        <View style={styles.emptyState}>
          <View style={[styles.emptyIcon, { backgroundColor: palette.inputBg }]}>
            {isSearching ? (
              <Search size={24} color={palette.textMuted} />
            ) : (
              <MessageCircle size={26} color={palette.textMuted} />
            )}
          </View>
          <Text style={[styles.emptyTitle, { color: palette.text }]}>
            {isSearching ? "No results found" : "No messages yet"}
          </Text>
          <Text style={[styles.emptySub, { color: palette.textMuted }]}>
            {isSearching
              ? `No conversations or contacts matched "${searchQuery.trim()}".`
              : "Start a conversation with a teacher, student, or admin."}
          </Text>
          {!isSearching ? (
            <Pressable
              onPress={onNewMessage}
              style={({ pressed }) => [
                styles.emptyBtn,
                { backgroundColor: palette.sentBubble, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.emptyBtnText}>Send message</Text>
            </Pressable>
          ) : null}
        </View>
      }
      renderItem={({ item }) => {
        if (item.kind === "conversation") {
          return (
            <ConversationItem
              conversation={item.data}
              palette={palette}
              onPress={onSelectConversation}
              onLongPress={onLongPressConversation}
            />
          );
        }
        if (item.kind === "contact-header") {
          return (
            <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>
              More contacts
            </Text>
          );
        }
        const c = item.data;
        return (
          <Pressable
            onPress={() => onSelectContact(c)}
            style={({ pressed }) => [
              styles.contactRow,
              { backgroundColor: pressed ? palette.inputBg : palette.bg },
            ]}
          >
            {c.avatarUrl ? (
              <Image source={{ uri: c.avatarUrl }} style={styles.contactAvatar} />
            ) : (
              <View style={[styles.contactAvatar, { backgroundColor: palette.avatarBg }]}>
                <Text style={[styles.contactInitials, { color: palette.avatarText }]}>
                  {getInitials(c.name)}
                </Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[styles.contactName, { color: palette.text }]}>
                {c.name}
              </Text>
              <Text numberOfLines={1} style={[styles.contactRole, { color: palette.textMuted }]}>
                {formatRoleLabel(c.role)}
              </Text>
            </View>
          </Pressable>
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
  listContent: {
    paddingTop: 2,
  },
  emptyContainer: {
    flexGrow: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingBottom: 60,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13.5,
    textAlign: "center",
    lineHeight: 19,
  },
  emptyBtn: {
    marginTop: 18,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  emptyBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 13,
  },
  contactAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  contactInitials: {
    fontSize: 15,
    fontWeight: "700",
  },
  contactName: {
    fontSize: 15,
    fontWeight: "600",
  },
  contactRole: {
    fontSize: 12.5,
    marginTop: 1,
  },
});
