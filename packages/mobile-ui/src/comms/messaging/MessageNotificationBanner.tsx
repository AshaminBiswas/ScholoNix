import React, { useEffect, useRef } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { X } from "lucide-react-native";
import type { MessagingPalette } from "./theme";
import { getInitials } from "./types";

export interface IncomingMessagePopup {
  id: string;
  roomId: string;
  senderName: string;
  preview: string;
}

/**
 * Sleek Instagram/Messenger-style top floating in-app message notification popup.
 * Tapping jumps directly to the conversation; auto-dismisses after 4 seconds.
 */
export function MessageNotificationBanner({
  popup,
  topInset,
  palette,
  onPress,
  onDismiss,
}: {
  popup: IncomingMessagePopup | null;
  topInset: number;
  palette: MessagingPalette;
  onPress: (roomId: string) => void;
  onDismiss: () => void;
}) {
  const slideY = useRef(new Animated.Value(-96)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!popup) return;
    slideY.setValue(-96);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(slideY, {
        toValue: 0,
        damping: 18,
        stiffness: 210,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(slideY, { toValue: -96, duration: 180, useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: Platform.OS !== "web" }),
      ]).start(() => onDismiss());
    }, 4200);
    return () => clearTimeout(timer);
  }, [onDismiss, opacity, popup, slideY]);

  if (!popup) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.outer,
        {
          top: topInset + 8,
          opacity,
          transform: [{ translateY: slideY }],
        },
      ]}
    >
      <Pressable
        onPress={() => {
          onDismiss();
          onPress(popup.roomId);
        }}
        accessibilityRole="button"
        accessibilityLabel={`New message from ${popup.senderName}: ${popup.preview}`}
        style={[
          styles.card,
          {
            backgroundColor: palette.surface,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={[styles.avatar, { backgroundColor: palette.sentBubble }]}>
          <Text style={styles.initials}>{getInitials(popup.senderName)}</Text>
        </View>
        <View style={styles.body}>
          <Text numberOfLines={1} style={[styles.sender, { color: palette.text }]}>
            {popup.senderName}
          </Text>
          <Text numberOfLines={1} style={[styles.preview, { color: palette.textSecondary }]}>
            {popup.preview}
          </Text>
        </View>
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          hitSlop={10}
          accessibilityLabel="Dismiss notification"
          style={styles.closeBtn}
        >
          <X size={16} color={palette.textMuted} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 999,
    alignItems: "center",
  },
  card: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: "#0F172A",
    shadowOpacity: 0.16,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 10,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  sender: {
    fontSize: 14,
    fontWeight: "700",
  },
  preview: {
    fontSize: 12.5,
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
});
