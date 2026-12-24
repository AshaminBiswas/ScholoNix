import React, { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { ChatThemeLivePreview, ChatThemePreview } from "./ChatThemePreview";
import {
  CHAT_THEME_LIST,
  getChatThemeDefinition,
  type ChatThemeId,
} from "./config/chatThemeRegistry";
import type { MessagingPalette } from "./theme";

/**
 * Dedicated Chat Theme selector screen opened from inside individual chat settings.
 * Chrome strictly follows `appPalette` (matching the app's Light/Dark theme); only the
 * chat background artwork & bubbles inside the preview reflect the chosen chat wallpaper.
 */
export function ChatThemeSelector({
  currentThemeId,
  appPalette,
  topInset,
  bottomInset,
  onBack,
  onApply,
}: {
  currentThemeId: ChatThemeId;
  appPalette: MessagingPalette;
  topInset: number;
  bottomInset: number;
  onBack: () => void;
  onApply: (themeId: ChatThemeId) => void;
}) {
  const [previewId, setPreviewId] = useState<ChatThemeId>(currentThemeId);

  useEffect(() => {
    setPreviewId(currentThemeId);
  }, [currentThemeId]);

  const previewTheme = getChatThemeDefinition(previewId);
  const hasChange = previewId !== currentThemeId;

  return (
    <View style={[styles.root, { backgroundColor: appPalette.bg }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: topInset + 8,
            backgroundColor: appPalette.headerBg,
            borderBottomColor: appPalette.divider,
          },
        ]}
      >
        <Pressable
          onPress={onBack}
          hitSlop={10}
          accessibilityLabel="Back to conversation"
          style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.6 : 1 }]}
        >
          <ArrowLeft size={23} color={appPalette.iconColor} strokeWidth={2.2} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: appPalette.text }]}>Chat Theme</Text>
          <Text style={[styles.subtitle, { color: appPalette.textMuted }]}>
            Personalize your chat background
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        style={
          Platform.OS === "web"
            ? ({ scrollbarWidth: "none", msOverflowStyle: "none" } as object)
            : undefined
        }
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(bottomInset, 16) + 92 },
        ]}
      >
        <Text style={[styles.sectionLabel, { color: appPalette.textMuted }]}>
          LIVE PREVIEW
        </Text>
        <ChatThemeLivePreview theme={previewTheme} appPalette={appPalette} />

        <Text style={[styles.sectionLabel, { color: appPalette.textMuted, marginTop: 8 }]}>
          CHOOSE A BACKGROUND
        </Text>
        <View style={styles.list}>
          {CHAT_THEME_LIST.map((theme) => (
            <ChatThemePreview
              key={theme.id}
              theme={theme}
              appPalette={appPalette}
              selected={theme.id === previewId}
              isApplied={theme.id === currentThemeId}
              onSelect={(t) => setPreviewId(t.id)}
            />
          ))}
        </View>

        <Text style={[styles.privacyNote, { color: appPalette.textMuted }]}>
          Applies only to your chat background. Header, input bar, and other sections stay matched to your app theme.
        </Text>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingBottom: Math.max(bottomInset, 14),
            backgroundColor: appPalette.headerBg,
            borderTopColor: appPalette.divider,
          },
        ]}
      >
        <Pressable
          onPress={() => onApply(previewId)}
          accessibilityRole="button"
          accessibilityLabel={`Apply ${previewTheme.name} theme`}
          style={({ pressed }) => [
            styles.applyBtn,
            {
              backgroundColor: appPalette.sentBubble,
              opacity: pressed ? 0.88 : hasChange ? 1 : 0.78,
            },
          ]}
        >
          <Text style={styles.applyText}>
            {hasChange ? `Apply ${previewTheme.name}` : "Keep Current Theme"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 17.5,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  list: {
    gap: 10,
  },
  privacyNote: {
    fontSize: 11.5,
    textAlign: "center",
    lineHeight: 16,
    marginTop: 4,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  applyBtn: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  applyText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
