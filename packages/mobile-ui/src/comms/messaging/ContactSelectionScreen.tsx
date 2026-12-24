import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { ContactListSkeleton } from "../../skeleton";
import { ConversationSearch } from "./ConversationSearch";
import type { MessagingPalette } from "./theme";
import { formatRoleLabel, getInitials, type CommsContactItem } from "./types";

/**
 * Clean Instagram-style full-screen New Message contact picker.
 * No category tabs, no unnecessary filters — just search and tap to open/create a DM.
 */
export function ContactSelectionScreen({
  contacts,
  search,
  onSearchChange,
  loading,
  creatingUserId,
  topInset,
  bottomInset,
  palette,
  onBack,
  onSelectContact,
}: {
  contacts: CommsContactItem[];
  search: string;
  onSearchChange: (text: string) => void;
  loading: boolean;
  creatingUserId: string | null;
  topInset: number;
  bottomInset: number;
  palette: MessagingPalette;
  onBack: () => void;
  onSelectContact: (contact: CommsContactItem) => void;
}) {
  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <View
        style={[
          styles.header,
          { paddingTop: topInset + 6, borderBottomColor: palette.divider },
        ]}
      >
        <Pressable
          onPress={onBack}
          hitSlop={10}
          accessibilityLabel="Back to messages"
          style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]}
        >
          <ArrowLeft size={23} color={palette.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.title, { color: palette.text }]}>New message</Text>
        <View style={{ width: 36 }} />
      </View>

      <ConversationSearch
        value={search}
        onChangeText={onSearchChange}
        placeholder="Search people"
        palette={palette}
      />

      {loading && contacts.length === 0 ? (
        <ContactListSkeleton mode={palette.isDark ? "dark" : "light"} />
      ) : (
        <FlatList
          data={contacts}
          keyExtractor={(item) => item.userId}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={
            Platform.OS === "web"
              ? ({ scrollbarWidth: "none", msOverflowStyle: "none" } as object)
              : undefined
          }
          contentContainerStyle={{ paddingBottom: Math.max(bottomInset, 16) + 12 }}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                {search.trim()
                  ? `No contacts matched "${search.trim()}".`
                  : "No available contacts found."}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const busy = creatingUserId === item.userId;
            return (
              <Pressable
                onPress={() => onSelectContact(item)}
                disabled={Boolean(creatingUserId)}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: pressed ? palette.inputBg : palette.bg },
                ]}
              >
                {item.avatarUrl ? (
                  <Image source={{ uri: item.avatarUrl }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: palette.avatarBg }]}>
                    <Text style={[styles.initials, { color: palette.avatarText }]}>
                      {getInitials(item.name)}
                    </Text>
                  </View>
                )}
                <View style={styles.meta}>
                  <Text numberOfLines={1} style={[styles.name, { color: palette.text }]}>
                    {item.name}
                  </Text>
                  <Text numberOfLines={1} style={[styles.subtitle, { color: palette.textMuted }]}>
                    {formatRoleLabel(item.role)}
                  </Text>
                </View>
                {busy ? <ActivityIndicator size="small" color={palette.accent} /> : null}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyWrap: {
    paddingVertical: 48,
    paddingHorizontal: 28,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 14,
    textAlign: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 13,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontSize: 15,
    fontWeight: "700",
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 15,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 12.5,
    marginTop: 1,
  },
});
