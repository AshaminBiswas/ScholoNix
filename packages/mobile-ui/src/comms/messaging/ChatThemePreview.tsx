import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Check, CheckCheck } from "lucide-react-native";
import { ChatBackgroundArt } from "./ChatBackgroundArt";
import type { ChatThemeDefinition } from "./config/chatThemeRegistry";
import type { MessagingPalette } from "./theme";

/**
 * Live mini conversation card showing the selected theme's sky texture & structured
 * SVG artwork ONLY inside the chat canvas — header and composer match the app theme.
 */
export const ChatThemeLivePreview = React.memo(function ChatThemeLivePreview({
  theme,
  appPalette,
}: {
  theme: ChatThemeDefinition;
  appPalette: MessagingPalette;
}) {
  return (
    <View
      style={[
        styles.liveCard,
        {
          backgroundColor: appPalette.surface,
          borderColor: appPalette.border,
        },
      ]}
    >
      <View
        style={[
          styles.liveHeader,
          {
            backgroundColor: appPalette.headerBg,
            borderBottomColor: appPalette.divider,
          },
        ]}
      >
        <View style={[styles.liveAvatar, { backgroundColor: appPalette.avatarBg }]}>
          <Text style={[styles.liveAvatarText, { color: appPalette.avatarText }]}>PS</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.liveName, { color: appPalette.text }]}>
            Ms. Priya Sharma
          </Text>
          <Text style={[styles.liveOnline, { color: appPalette.textMuted }]}>Online</Text>
        </View>
      </View>

      <View style={[styles.liveBody, { backgroundColor: theme.background }]}>
        <ChatBackgroundArt themeId={theme.id} />
        <View style={[styles.liveDatePill, { backgroundColor: theme.datePillBg }]}>
          <Text style={[styles.liveDateText, { color: theme.datePillText }]}>Today</Text>
        </View>

        <View
          style={[
            styles.liveBubbleIn,
            {
              backgroundColor: theme.incomingBubble,
              borderColor: theme.isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.05)",
            },
          ]}
        >
          <Text style={[styles.liveMsgText, { color: theme.primaryText }]}>
            Good morning! Don&apos;t forget the lesson plan for tomorrow.
          </Text>
          <Text style={[styles.liveTimeIn, { color: theme.secondaryText }]}>9:20 AM</Text>
        </View>

        <View
          style={[
            styles.liveBubbleOut,
            { backgroundColor: theme.outgoingBubble },
          ]}
        >
          <Text style={styles.liveMsgOutText}>
            Good morning, Ma&apos;am! I&apos;ve uploaded it to the portal.
          </Text>
          <View style={styles.liveOutMeta}>
            <Text style={[styles.liveTimeOut, { color: theme.sentMeta }]}>9:24 AM</Text>
            <CheckCheck size={12} color={theme.readTick} strokeWidth={2.3} />
          </View>
        </View>
      </View>

      <View
        style={[
          styles.liveComposer,
          {
            backgroundColor: appPalette.headerBg,
            borderTopColor: appPalette.divider,
          },
        ]}
      >
        <View style={[styles.liveInputPill, { backgroundColor: appPalette.inputBg }]}>
          <Text style={[styles.liveInputHint, { color: appPalette.textMuted }]}>Message...</Text>
        </View>
        <View style={[styles.liveSendDot, { backgroundColor: appPalette.sentBubble }]} />
      </View>
    </View>
  );
});

/**
 * Selectable preview card representing one of the 5 canonical ScholoNix themes.
 * Card chrome strictly follows `appPalette` so it stays cohesive with the app theme.
 */
export const ChatThemePreview = React.memo(function ChatThemePreview({
  theme,
  appPalette,
  selected,
  isApplied,
  onSelect,
}: {
  theme: ChatThemeDefinition;
  appPalette: MessagingPalette;
  selected: boolean;
  isApplied: boolean;
  onSelect: (theme: ChatThemeDefinition) => void;
}) {
  return (
    <Pressable
      onPress={() => onSelect(theme)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${theme.name} theme. ${theme.description}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: appPalette.surface,
          borderColor: selected ? appPalette.accent : appPalette.border,
          borderWidth: selected ? 2 : 1,
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      {/* Left mini swatch circle matching uploaded reference */}
      <View
        style={[
          styles.swatchOuter,
          {
            borderColor: theme.swatchOutline ?? (selected ? appPalette.accent : "transparent"),
            borderWidth: theme.swatchOutline ? 2 : selected ? 2 : 0,
          },
        ]}
      >
        <LinearGradient
          colors={[theme.swatchColors[0], theme.swatchColors[1]]}
          start={{ x: 0.15, y: 0.1 }}
          end={{ x: 0.85, y: 0.9 }}
          style={styles.swatchCircle}
        >
          {selected ? (
            <Check
              size={15}
              color={theme.id === "classic-light" ? "#6335E8" : "#FFFFFF"}
              strokeWidth={2.8}
            />
          ) : null}
        </LinearGradient>
      </View>

      {/* Center name & description */}
      <View style={styles.metaCol}>
        <View style={styles.nameRow}>
          <Text numberOfLines={1} style={[styles.name, { color: appPalette.text }]}>
            {theme.name}
          </Text>
          {isApplied ? (
            <View style={[styles.activePill, { backgroundColor: appPalette.halo }]}>
              <Text style={[styles.activePillText, { color: appPalette.accent }]}>
                Active
              </Text>
            </View>
          ) : null}
        </View>
        <Text numberOfLines={2} style={[styles.desc, { color: appPalette.textMuted }]}>
          {theme.description}
        </Text>
      </View>

      {/* Right mini incoming/outgoing bubble preview over sky-textured SVG art */}
      <View
        style={[
          styles.miniRoom,
          {
            backgroundColor: theme.background,
            borderColor: theme.border,
          },
        ]}
      >
        <ChatBackgroundArt themeId={theme.id} />
        <View style={[styles.miniBubbleIn, { backgroundColor: theme.incomingBubble }]} />
        <View style={[styles.miniBubbleOut, { backgroundColor: theme.outgoingBubble }]} />
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  liveCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  liveHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  liveAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  liveAvatarText: {
    fontSize: 11,
    fontWeight: "700",
  },
  liveName: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  liveOnline: {
    fontSize: 10,
    fontWeight: "500",
  },
  liveBody: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
    overflow: "hidden",
    position: "relative",
  },
  liveDatePill: {
    alignSelf: "center",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 2,
  },
  liveDateText: {
    fontSize: 10,
    fontWeight: "600",
  },
  liveBubbleIn: {
    alignSelf: "flex-start",
    maxWidth: "78%",
    borderRadius: 16,
    borderBottomLeftRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  liveMsgText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  liveTimeIn: {
    fontSize: 9,
    alignSelf: "flex-end",
    marginTop: 2,
  },
  liveBubbleOut: {
    alignSelf: "flex-end",
    maxWidth: "78%",
    borderRadius: 16,
    borderBottomRightRadius: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  liveMsgOutText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    lineHeight: 16,
  },
  liveOutMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 3,
    marginTop: 2,
  },
  liveTimeOut: {
    fontSize: 9,
  },
  liveComposer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  liveInputPill: {
    flex: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  liveInputHint: {
    fontSize: 11,
  },
  liveSendDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 12,
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  swatchOuter: {
    width: 40,
    height: 40,
    borderRadius: 20,
    padding: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchCircle: {
    width: "100%",
    height: "100%",
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  metaCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  name: {
    fontSize: 14.5,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  activePill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 999,
  },
  activePillText: {
    fontSize: 10,
    fontWeight: "700",
  },
  desc: {
    fontSize: 12,
    lineHeight: 16,
  },
  miniRoom: {
    width: 58,
    height: 46,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    justifyContent: "center",
    paddingHorizontal: 6,
    gap: 5,
  },
  miniBubbleIn: {
    width: "68%",
    height: 9,
    borderRadius: 5,
    alignSelf: "flex-start",
  },
  miniBubbleOut: {
    width: "72%",
    height: 9,
    borderRadius: 5,
    alignSelf: "flex-end",
  },
});
