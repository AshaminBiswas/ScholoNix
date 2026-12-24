import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowLeft, SquarePen } from "lucide-react-native";
import type { MessagingPalette } from "./theme";

/**
 * Minimal Instagram Direct Messages-style inbox header.
 * No subtitles, no decorative cards, no gradient banners.
 */
export function MessagingHeader({
  title = "Messages",
  palette,
  topInset,
  onBack,
  onNewMessage,
}: {
  title?: string;
  palette: MessagingPalette;
  topInset: number;
  onBack: () => void;
  onNewMessage: () => void;
}) {
  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: topInset + 6,
          backgroundColor: palette.headerBg,
        },
      ]}
    >
      <View style={styles.left}>
        <Pressable
          onPress={onBack}
          hitSlop={10}
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
        >
          <ArrowLeft size={23} color={palette.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
          {title}
        </Text>
      </View>

      <Pressable
        onPress={onNewMessage}
        hitSlop={10}
        accessibilityLabel="New message"
        style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
      >
        <SquarePen size={22} color={palette.text} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
