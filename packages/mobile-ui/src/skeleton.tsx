import React, { useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import {
  RADII,
  SPACING,
  getAcademicsThemeTokens,
  getAttendanceThemeTokens,
  getSubjectsThemeTokens,
  getThemeColors,
  getTransportThemeTokens,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { USE_NATIVE_DRIVER } from "./smooth-motion";

export function SkeletonBlock({
  mode,
  width = "100%",
  height = 16,
  borderRadius = 12,
  style,
}: {
  mode: ResolvedThemeMode;
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0.48)).current;
  const isDark = mode === "dark";

  useEffect(() => {
    if (Platform.OS === "web") return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.92,
          duration: 680,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 680,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  if (Platform.OS === "web") {
    return (
      <View
        style={[
          {
            width,
            height,
            borderRadius,
            backgroundColor: isDark ? "#232957" : "#DCE0FA",
            opacity: 0.72,
          },
          style,
        ]}
      />
    );
  }

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: isDark ? "#232957" : "#DCE0FA",
          opacity,
        },
        style,
      ]}
    />
  );
}

export function AppLaunchSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const colors = getThemeColors(mode);
  const tokens = getAttendanceThemeTokens(mode);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={tokens.headerGradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.heroHeader}
      >
        <SafeAreaView edges={["top"]}>
          <View style={styles.heroTopRow}>
            <SkeletonBlock mode={mode} width={150} height={22} borderRadius={10} style={styles.heroPulse} />
            <SkeletonBlock mode={mode} width={38} height={38} borderRadius={19} style={styles.heroPulse} />
          </View>
          <SkeletonBlock mode={mode} width={200} height={28} borderRadius={12} style={styles.heroPulse} />
        </SafeAreaView>
      </LinearGradient>

      <View style={styles.overlapWrap}>
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
          ]}
        >
          <View style={styles.row}>
            <SkeletonBlock mode={mode} width={48} height={48} borderRadius={24} />
            <View style={styles.flexCol}>
              <SkeletonBlock mode={mode} width="65%" height={16} borderRadius={8} />
              <SkeletonBlock mode={mode} width="45%" height={12} borderRadius={6} />
            </View>
          </View>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.gridTwo}>
          <SkeletonBlock mode={mode} width="48%" height={106} borderRadius={20} />
          <SkeletonBlock mode={mode} width="48%" height={106} borderRadius={20} />
        </View>
        <SkeletonBlock mode={mode} height={116} borderRadius={22} />
        <SkeletonBlock mode={mode} height={74} borderRadius={18} />
      </View>
    </View>
  );
}

export function DashboardSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  return <AppLaunchSkeleton mode={mode} />;
}

export function AttendanceSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const tokens = getAttendanceThemeTokens(mode);

  return (
    <View style={styles.bodyNoPad}>
      {/* Segmented pill bar skeleton */}
      <View
        style={[
          styles.pillCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <SkeletonBlock mode={mode} width="48%" height={36} borderRadius={999} />
        <SkeletonBlock mode={mode} width="48%" height={36} borderRadius={999} />
      </View>

      {/* Section title + month chip */}
      <View style={styles.betweenRow}>
        <SkeletonBlock mode={mode} width={160} height={18} borderRadius={8} />
        <SkeletonBlock mode={mode} width={96} height={30} borderRadius={999} />
      </View>

      {/* Summary donut card skeleton */}
      <View
        style={[
          styles.card,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <View style={styles.row}>
          <SkeletonBlock mode={mode} width={116} height={116} borderRadius={58} />
          <View style={styles.flexCol}>
            <SkeletonBlock mode={mode} width="90%" height={14} borderRadius={7} />
            <SkeletonBlock mode={mode} width="82%" height={14} borderRadius={7} />
            <SkeletonBlock mode={mode} width="74%" height={14} borderRadius={7} />
            <SkeletonBlock mode={mode} width="88%" height={14} borderRadius={7} />
          </View>
        </View>
        <SkeletonBlock mode={mode} height={58} borderRadius={16} />
      </View>

      {/* Recent attendance rows skeleton */}
      <View style={styles.betweenRow}>
        <SkeletonBlock mode={mode} width={150} height={18} borderRadius={8} />
        <SkeletonBlock mode={mode} width={70} height={14} borderRadius={7} />
      </View>
      <SkeletonBlock mode={mode} height={52} borderRadius={16} />
      <SkeletonBlock mode={mode} height={52} borderRadius={16} />
      <SkeletonBlock mode={mode} height={52} borderRadius={16} />
    </View>
  );
}

export function NotificationsSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const tokens = getAttendanceThemeTokens(mode);

  return (
    <View style={styles.bodyNoPad}>
      <View style={styles.filterRow}>
        <SkeletonBlock mode={mode} width={72} height={34} borderRadius={999} />
        <SkeletonBlock mode={mode} width={86} height={34} borderRadius={999} />
        <SkeletonBlock mode={mode} width={82} height={34} borderRadius={999} />
      </View>
      {[0, 1, 2, 3].map((idx) => (
        <View
          key={idx}
          style={[
            styles.card,
            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
          ]}
        >
          <View style={styles.row}>
            <SkeletonBlock mode={mode} width={42} height={42} borderRadius={14} />
            <View style={styles.flexCol}>
              <SkeletonBlock mode={mode} width="76%" height={15} borderRadius={7} />
              <SkeletonBlock mode={mode} width="92%" height={12} borderRadius={6} />
              <SkeletonBlock mode={mode} width="40%" height={10} borderRadius={5} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function ResultsSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const tokens = getAttendanceThemeTokens(mode);

  return (
    <View style={styles.bodyNoPad}>
      <View
        style={[
          styles.pillCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <SkeletonBlock mode={mode} width="48%" height={36} borderRadius={999} />
        <SkeletonBlock mode={mode} width="48%" height={36} borderRadius={999} />
      </View>

      <View style={styles.betweenRow}>
        <SkeletonBlock mode={mode} width="60%" height={34} borderRadius={999} />
        <SkeletonBlock mode={mode} width="34%" height={34} borderRadius={999} />
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <View style={styles.row}>
          <SkeletonBlock mode={mode} width={116} height={116} borderRadius={58} />
          <View style={styles.flexCol}>
            <SkeletonBlock mode={mode} height={38} borderRadius={12} />
            <SkeletonBlock mode={mode} height={38} borderRadius={12} />
            <SkeletonBlock mode={mode} height={38} borderRadius={12} />
          </View>
        </View>
        <SkeletonBlock mode={mode} height={54} borderRadius={16} />
      </View>

      <SkeletonBlock mode={mode} height={220} borderRadius={22} />
    </View>
  );
}

export function FeesSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const tokens = getAttendanceThemeTokens(mode);

  return (
    <View style={styles.bodyNoPad}>
      <View
        style={[
          styles.pillCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <SkeletonBlock mode={mode} width="31%" height={36} borderRadius={999} />
        <SkeletonBlock mode={mode} width="33%" height={36} borderRadius={999} />
        <SkeletonBlock mode={mode} width="31%" height={36} borderRadius={999} />
      </View>

      <View style={styles.betweenRow}>
        <SkeletonBlock mode={mode} width="60%" height={34} borderRadius={999} />
        <SkeletonBlock mode={mode} width="34%" height={34} borderRadius={999} />
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <View style={styles.row}>
          <SkeletonBlock mode={mode} width={116} height={116} borderRadius={58} />
          <View style={styles.flexCol}>
            <SkeletonBlock mode={mode} height={38} borderRadius={12} />
            <SkeletonBlock mode={mode} height={38} borderRadius={12} />
            <SkeletonBlock mode={mode} height={38} borderRadius={12} />
          </View>
        </View>
      </View>

      <SkeletonBlock mode={mode} height={220} borderRadius={22} />
    </View>
  );
}

export function HomeworkSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const tokens = getAttendanceThemeTokens(mode);

  return (
    <View style={styles.bodyNoPad}>
      <View
        style={[
          styles.pillCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <SkeletonBlock mode={mode} width="35%" height={36} borderRadius={999} />
        <SkeletonBlock mode={mode} width="30%" height={36} borderRadius={999} />
        <SkeletonBlock mode={mode} width="30%" height={36} borderRadius={999} />
      </View>

      {[0, 1, 2].map((idx) => (
        <View
          key={idx}
          style={[
            styles.card,
            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
          ]}
        >
          <View style={styles.row}>
            <SkeletonBlock mode={mode} width={48} height={48} borderRadius={14} />
            <View style={styles.flexCol}>
              <SkeletonBlock mode={mode} width="45%" height={16} borderRadius={8} />
              <SkeletonBlock mode={mode} width="92%" height={13} borderRadius={6} />
              <SkeletonBlock mode={mode} width="70%" height={11} borderRadius={6} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function EventsSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const tokens = getAttendanceThemeTokens(mode);

  return (
    <View style={styles.bodyNoPad}>
      <View
        style={[
          styles.pillCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <SkeletonBlock mode={mode} width="24%" height={34} borderRadius={999} />
        <SkeletonBlock mode={mode} width="24%" height={34} borderRadius={999} />
        <SkeletonBlock mode={mode} width="24%" height={34} borderRadius={999} />
        <SkeletonBlock mode={mode} width="20%" height={34} borderRadius={999} />
      </View>

      <SkeletonBlock mode={mode} height={162} borderRadius={22} />

      {[0, 1, 2].map((idx) => (
        <View
          key={idx}
          style={[
            styles.card,
            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
          ]}
        >
          <View style={styles.row}>
            <SkeletonBlock mode={mode} width={48} height={60} borderRadius={12} />
            <SkeletonBlock mode={mode} width={48} height={48} borderRadius={12} />
            <View style={styles.flexCol}>
              <SkeletonBlock mode={mode} width="65%" height={15} borderRadius={8} />
              <SkeletonBlock mode={mode} width="85%" height={12} borderRadius={6} />
              <SkeletonBlock mode={mode} width="55%" height={12} borderRadius={6} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function ResourcesSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const tokens = getAttendanceThemeTokens(mode);

  return (
    <View style={styles.bodyNoPad}>
      <View style={styles.betweenRow}>
        <SkeletonBlock mode={mode} width="82%" height={40} borderRadius={999} />
        <SkeletonBlock mode={mode} width={40} height={40} borderRadius={999} />
      </View>

      <View style={styles.filterRow}>
        <SkeletonBlock mode={mode} width={54} height={32} borderRadius={999} />
        <SkeletonBlock mode={mode} width={58} height={32} borderRadius={999} />
        <SkeletonBlock mode={mode} width={66} height={32} borderRadius={999} />
        <SkeletonBlock mode={mode} width={72} height={32} borderRadius={999} />
        <SkeletonBlock mode={mode} width={86} height={32} borderRadius={999} />
      </View>

      <View style={styles.filterRow}>
        {[0, 1, 2, 3].map((idx) => (
          <SkeletonBlock key={idx} mode={mode} width={82} height={82} borderRadius={16} />
        ))}
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <View style={styles.betweenRow}>
          <SkeletonBlock mode={mode} width={140} height={16} borderRadius={8} />
          <SkeletonBlock mode={mode} width={68} height={14} borderRadius={7} />
        </View>
        {[0, 1, 2].map((idx) => (
          <View key={idx} style={styles.row}>
            <SkeletonBlock mode={mode} width={44} height={48} borderRadius={10} />
            <View style={styles.flexCol}>
              <SkeletonBlock mode={mode} width="76%" height={14} borderRadius={7} />
              <SkeletonBlock mode={mode} width="54%" height={11} borderRadius={6} />
            </View>
            <SkeletonBlock mode={mode} width={32} height={32} borderRadius={16} />
          </View>
        ))}
      </View>
    </View>
  );
}

export function TransportSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const tokens = getTransportThemeTokens(mode);

  return (
    <View style={styles.bodyNoPad}>
      <View style={styles.betweenRow}>
        <SkeletonBlock mode={mode} width={140} height={18} borderRadius={8} />
        <SkeletonBlock mode={mode} width={86} height={26} borderRadius={999} />
      </View>

      {/* 5 shortcut cards skeleton */}
      <View style={styles.filterRow}>
        {[0, 1, 2, 3, 4].map((idx) => (
          <View
            key={idx}
            style={[
              styles.card,
              {
                flex: 1,
                padding: 10,
                alignItems: "center",
                borderRadius: 16,
                backgroundColor: tokens.cardBg,
                borderColor: tokens.cardBorder,
              },
            ]}
          >
            <SkeletonBlock mode={mode} width={34} height={34} borderRadius={10} />
            <SkeletonBlock mode={mode} width="90%" height={10} borderRadius={5} />
          </View>
        ))}
      </View>

      {/* Live Tracking Card Skeleton */}
      <View
        style={[
          styles.card,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <View style={styles.betweenRow}>
          <SkeletonBlock mode={mode} width={150} height={16} borderRadius={8} />
          <SkeletonBlock mode={mode} width={82} height={24} borderRadius={999} />
        </View>
        <SkeletonBlock mode={mode} height={64} borderRadius={16} />
        <SkeletonBlock mode={mode} height={168} borderRadius={18} />
        <View style={styles.betweenRow}>
          <SkeletonBlock mode={mode} width={58} height={28} borderRadius={8} />
          <SkeletonBlock mode={mode} width={58} height={28} borderRadius={8} />
          <SkeletonBlock mode={mode} width={58} height={28} borderRadius={8} />
          <SkeletonBlock mode={mode} width={58} height={28} borderRadius={8} />
        </View>
      </View>

      {/* Today Info Skeleton */}
      <View
        style={[
          styles.card,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <SkeletonBlock mode={mode} width={170} height={16} borderRadius={8} />
        <View style={styles.gridTwo}>
          <SkeletonBlock mode={mode} width="48%" height={64} borderRadius={14} />
          <SkeletonBlock mode={mode} width="48%" height={64} borderRadius={14} />
        </View>
        <View style={styles.gridTwo}>
          <SkeletonBlock mode={mode} width="48%" height={64} borderRadius={14} />
          <SkeletonBlock mode={mode} width="48%" height={64} borderRadius={14} />
        </View>
      </View>
    </View>
  );
}

export function SubjectsSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const colors = getThemeColors(mode);
  const tokens = getSubjectsThemeTokens(mode);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={tokens.headerGradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.heroHeader}
      >
        <SafeAreaView edges={["top"]}>
          <SkeletonBlock mode={mode} width={110} height={14} borderRadius={7} style={styles.heroPulse} />
          <View style={{ marginTop: 6 }}>
            <SkeletonBlock mode={mode} width={185} height={24} borderRadius={10} style={styles.heroPulse} />
          </View>
          <View style={{ marginTop: 8 }}>
            <SkeletonBlock mode={mode} width={74} height={22} borderRadius={999} style={styles.heroPulse} />
          </View>
        </SafeAreaView>
      </LinearGradient>

      <View style={styles.overlapWrap}>
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.glassCardBg, borderColor: tokens.glassCardBorder },
          ]}
        >
          <View style={styles.row}>
            <SkeletonBlock mode={mode} width={46} height={46} borderRadius={23} />
            <View style={styles.flexCol}>
              <SkeletonBlock mode={mode} width={150} height={16} borderRadius={8} />
              <SkeletonBlock mode={mode} width={105} height={12} borderRadius={6} />
            </View>
          </View>
        </View>
      </View>

      <View style={styles.body}>
        {/* Back + Title */}
        <View style={styles.row}>
          <SkeletonBlock mode={mode} width={36} height={36} borderRadius={18} />
          <SkeletonBlock mode={mode} width={120} height={22} borderRadius={10} />
        </View>

        {/* Category Pills */}
        <View style={styles.filterRow}>
          <SkeletonBlock mode={mode} width={58} height={34} borderRadius={999} />
          <SkeletonBlock mode={mode} width={68} height={34} borderRadius={999} />
          <SkeletonBlock mode={mode} width={86} height={34} borderRadius={999} />
          <SkeletonBlock mode={mode} width={82} height={34} borderRadius={999} />
        </View>

        {/* Search + View Toggle */}
        <View style={styles.betweenRow}>
          <SkeletonBlock mode={mode} width="72%" height={42} borderRadius={999} />
          <SkeletonBlock mode={mode} width="24%" height={42} borderRadius={999} />
        </View>

        {/* 3x2 Subject Grid Cards */}
        {[0, 1].map((rowIdx) => (
          <View key={rowIdx} style={{ flexDirection: "row", gap: 8 }}>
            {[0, 1, 2].map((colIdx) => (
              <View
                key={colIdx}
                style={[
                  styles.card,
                  {
                    flex: 1,
                    padding: 12,
                    borderRadius: 16,
                    backgroundColor: tokens.cardBg,
                    borderColor: tokens.cardBorder,
                  },
                ]}
              >
                <View style={styles.betweenRow}>
                  <SkeletonBlock mode={mode} width={34} height={34} borderRadius={10} />
                  <SkeletonBlock mode={mode} width={22} height={22} borderRadius={11} />
                </View>
                <SkeletonBlock mode={mode} width="82%" height={13} borderRadius={6} />
                <SkeletonBlock mode={mode} width="64%" height={10} borderRadius={5} />
                <SkeletonBlock mode={mode} width="100%" height={6} borderRadius={3} />
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

export function AcademicsSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const colors = getThemeColors(mode);
  const tokens = getAcademicsThemeTokens(mode);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={tokens.headerGradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.heroHeader}
      >
        <SafeAreaView edges={["top"]}>
          <SkeletonBlock mode={mode} width={110} height={14} borderRadius={7} style={styles.heroPulse} />
          <View style={{ marginTop: 6 }}>
            <SkeletonBlock mode={mode} width={185} height={24} borderRadius={10} style={styles.heroPulse} />
          </View>
          <View style={{ marginTop: 8 }}>
            <SkeletonBlock mode={mode} width={74} height={22} borderRadius={999} style={styles.heroPulse} />
          </View>
        </SafeAreaView>
      </LinearGradient>

      <View style={styles.overlapWrap}>
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.glassCardBg, borderColor: tokens.glassCardBorder },
          ]}
        >
          <View style={styles.row}>
            <SkeletonBlock mode={mode} width={46} height={46} borderRadius={23} />
            <View style={styles.flexCol}>
              <SkeletonBlock mode={mode} width={150} height={16} borderRadius={8} />
              <SkeletonBlock mode={mode} width={105} height={12} borderRadius={6} />
            </View>
          </View>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.row}>
          <SkeletonBlock mode={mode} width={44} height={44} borderRadius={22} />
          <SkeletonBlock mode={mode} width={135} height={24} borderRadius={10} />
        </View>

        {[0, 1].map((idx) => (
          <View
            key={idx}
            style={[
              styles.card,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.row}>
              <SkeletonBlock mode={mode} width={44} height={44} borderRadius={12} />
              <View style={styles.flexCol}>
                <SkeletonBlock mode={mode} width="65%" height={16} borderRadius={8} />
                <SkeletonBlock mode={mode} width="92%" height={12} borderRadius={6} />
              </View>
              <SkeletonBlock mode={mode} width={28} height={28} borderRadius={14} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function ConversationListSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const isDark = mode === "dark";
  const rowBg = isDark ? "#141830" : "#FFFFFF";
  const border = isDark ? "#1E2340" : "#F1F5F9";
  return (
    <View style={{ paddingTop: 4 }}>
      {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
        <View
          key={idx}
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 16,
            paddingVertical: 11,
            gap: 13,
            backgroundColor: rowBg,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: border,
          }}
        >
          <SkeletonBlock mode={mode} width={54} height={54} borderRadius={27} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.betweenRow}>
              <SkeletonBlock mode={mode} width={idx % 2 === 0 ? "52%" : "64%"} height={14} borderRadius={7} />
              <SkeletonBlock mode={mode} width={38} height={10} borderRadius={5} />
            </View>
            <SkeletonBlock mode={mode} width={idx % 3 === 0 ? "78%" : "60%"} height={12} borderRadius={6} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ChatMessagesSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const bubbles = [
    { mine: false, width: "62%" as DimensionValue, h: 44 },
    { mine: true, width: "54%" as DimensionValue, h: 40 },
    { mine: false, width: "74%" as DimensionValue, h: 62 },
    { mine: true, width: "42%" as DimensionValue, h: 38 },
    { mine: true, width: "68%" as DimensionValue, h: 54 },
    { mine: false, width: "48%" as DimensionValue, h: 42 },
  ];
  return (
    <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: 14, paddingVertical: 18, gap: 12 }}>
      <View style={{ alignItems: "center", marginBottom: 6 }}>
        <SkeletonBlock mode={mode} width={78} height={22} borderRadius={999} />
      </View>
      {bubbles.map((b, idx) => (
        <View
          key={idx}
          style={{
            flexDirection: "row",
            justifyContent: b.mine ? "flex-end" : "flex-start",
            alignItems: "flex-end",
            gap: 8,
          }}
        >
          {!b.mine ? <SkeletonBlock mode={mode} width={26} height={26} borderRadius={13} /> : null}
          <SkeletonBlock mode={mode} width={b.width} height={b.h} borderRadius={18} />
        </View>
      ))}
    </View>
  );
}

export function ContactListSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 14 }}>
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <View key={idx} style={styles.row}>
          <SkeletonBlock mode={mode} width={48} height={48} borderRadius={24} />
          <View style={styles.flexCol}>
            <SkeletonBlock mode={mode} width={idx % 2 === 0 ? "58%" : "44%"} height={14} borderRadius={7} />
            <SkeletonBlock mode={mode} width="32%" height={11} borderRadius={5} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function TeacherDashboardSkeleton({ mode }: { mode: ResolvedThemeMode }) {
  const colors = getThemeColors(mode);
  const tokens = getAttendanceThemeTokens(mode);
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={tokens.headerGradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.heroHeader}
      >
        <SafeAreaView edges={["top"]}>
          <View style={styles.heroTopRow}>
            <View style={{ gap: 8 }}>
              <SkeletonBlock mode={mode} width={110} height={12} borderRadius={6} style={styles.heroPulse} />
              <SkeletonBlock mode={mode} width={185} height={22} borderRadius={9} style={styles.heroPulse} />
            </View>
            <SkeletonBlock mode={mode} width={42} height={42} borderRadius={21} style={styles.heroPulse} />
          </View>
        </SafeAreaView>
      </LinearGradient>
      <View style={[styles.overlapWrap, { gap: SPACING.md }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
          ]}
        >
          <View style={styles.gridTwo}>
            <SkeletonBlock mode={mode} width="48%" height={78} borderRadius={16} />
            <SkeletonBlock mode={mode} width="48%" height={78} borderRadius={16} />
          </View>
          <View style={styles.gridTwo}>
            <SkeletonBlock mode={mode} width="48%" height={78} borderRadius={16} />
            <SkeletonBlock mode={mode} width="48%" height={78} borderRadius={16} />
          </View>
        </View>
        <SkeletonBlock mode={mode} height={128} borderRadius={22} />
        <SkeletonBlock mode={mode} height={88} borderRadius={20} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  heroHeader: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: 46,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: SPACING.md,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.sm,
  },
  heroPulse: {
    backgroundColor: "rgba(255, 255, 255, 0.24)",
  },
  overlapWrap: {
    paddingHorizontal: SPACING.lg,
    marginTop: -26,
  },
  body: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.md,
  },
  bodyNoPad: {
    gap: SPACING.md,
  },
  card: {
    borderRadius: RADII.card + 8,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  pillCard: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  betweenRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  gridTwo: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
  },
  flexCol: {
    flex: 1,
    gap: 8,
  },
});
