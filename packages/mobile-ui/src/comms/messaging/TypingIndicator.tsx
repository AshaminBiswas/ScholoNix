import React, { useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";
import type { MessagingPalette } from "./theme";
import { getInitials } from "./types";

/**
 * Lightweight Instagram/Messenger-style bouncing 3-dot typing indicator bubble.
 */
export function TypingIndicator({
  name,
  palette,
}: {
  name: string;
  palette: MessagingPalette;
}) {
  const d1 = useRef(new Animated.Value(0)).current;
  const d2 = useRef(new Animated.Value(0)).current;
  const d3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animateDot = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: -4, duration: 240, useNativeDriver: Platform.OS !== "web" }),
          Animated.timing(val, { toValue: 0, duration: 240, useNativeDriver: Platform.OS !== "web" }),
          Animated.delay(Math.max(0, 360 - delay)),
        ]),
      );
    const a1 = animateDot(d1, 0);
    const a2 = animateDot(d2, 120);
    const a3 = animateDot(d3, 240);
    a1.start();
    a2.start();
    a3.start();
    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [d1, d2, d3]);

  return (
    <View style={styles.row} accessibilityLabel={`${name} is typing`}>
      <View style={[styles.avatar, { backgroundColor: palette.avatarBg }]}>
        <Text style={[styles.avatarText, { color: palette.avatarText }]}>
          {getInitials(name)}
        </Text>
      </View>
      <View style={[styles.bubble, { backgroundColor: palette.receivedBubble }]}>
        {[d1, d2, d3].map((anim, i) => (
          <Animated.View
            key={i}
            style={[
              styles.dot,
              { backgroundColor: palette.accent, transform: [{ translateY: anim }] },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 14,
    marginTop: 6,
    marginBottom: 4,
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 10, fontWeight: "700" },
  bubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 18,
    borderBottomLeftRadius: 5,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    opacity: 0.75,
  },
});
