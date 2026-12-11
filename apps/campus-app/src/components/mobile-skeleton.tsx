import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View, type ViewStyle } from "react-native";

export function MobileSkeletonBox({
  isDark,
  width = "100%",
  height = 16,
  borderRadius = 12,
  style,
}: {
  isDark?: boolean;
  width?: ViewStyle["width"];
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}) {
  const opacity = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.65,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: isDark ? "rgba(255, 255, 255, 0.28)" : "#EEF2FF",
          opacity,
        },
        style,
      ]}
    />
  );
}

export function MobileDashboardSkeleton({ isDark = false }: { isDark?: boolean }) {
  const card = isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.9)";
  const border = isDark ? "rgba(255, 255, 255, 0.24)" : "rgba(255, 255, 255, 0.98)";

  return (
    <View style={styles.wrap}>
      {/* Hero Banner Skeleton */}
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <View style={styles.row}>
          <MobileSkeletonBox isDark={isDark} width={44} height={44} borderRadius={16} />
          <View style={{ flex: 1, gap: 8 }}>
            <MobileSkeletonBox isDark={isDark} width="65%" height={16} borderRadius={8} />
            <MobileSkeletonBox isDark={isDark} width="45%" height={12} borderRadius={6} />
          </View>
        </View>
      </View>

      {/* 3x3 Grid Skeleton */}
      <View style={styles.grid}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <View key={i} style={[styles.gridTile, { backgroundColor: card, borderColor: border }]}>
            <MobileSkeletonBox isDark={isDark} width={38} height={38} borderRadius={12} />
            <MobileSkeletonBox isDark={isDark} width="70%" height={10} borderRadius={6} />
          </View>
        ))}
      </View>

      {/* Bottom Cards Skeleton */}
      <View style={[styles.card, { backgroundColor: card, borderColor: border, gap: 8 }]}>
        <MobileSkeletonBox isDark={isDark} width="45%" height={14} borderRadius={8} />
        <MobileSkeletonBox isDark={isDark} width="100%" height={42} borderRadius={12} />
        <MobileSkeletonBox isDark={isDark} width="100%" height={42} borderRadius={12} />
      </View>
    </View>
  );
}

export function MobileListSkeleton({
  isDark = false,
  rows = 4,
}: {
  isDark?: boolean;
  rows?: number;
}) {
  const card = isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.9)";
  const border = isDark ? "rgba(255, 255, 255, 0.24)" : "rgba(255, 255, 255, 0.98)";

  return (
    <View style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: card, borderColor: border, gap: 8 }]}>
        <MobileSkeletonBox isDark={isDark} width="55%" height={16} borderRadius={8} />
        <MobileSkeletonBox isDark={isDark} width="80%" height={12} borderRadius={6} />
      </View>
      {Array.from({ length: rows }).map((_, idx) => (
        <View
          key={idx}
          style={[styles.card, { backgroundColor: card, borderColor: border }]}
        >
          <View style={styles.row}>
            <MobileSkeletonBox isDark={isDark} width={40} height={40} borderRadius={12} />
            <View style={{ flex: 1, gap: 8 }}>
              <MobileSkeletonBox isDark={isDark} width="70%" height={14} borderRadius={6} />
              <MobileSkeletonBox isDark={isDark} width="45%" height={11} borderRadius={6} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, width: "100%" },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
  },
  gridTile: {
    width: "31%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 8,
  },
});
