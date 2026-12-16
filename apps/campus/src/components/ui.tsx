import React, { useEffect, useRef } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useIsFocused } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { RefreshCw, WifiOff } from "lucide-react-native";
import { RADII, SPACING, TYPOGRAPHY } from "@scholonix/mobile-shared";
import { SkeletonBlock, useSmoothFocusEntrance, useTabBarScrollVisibility } from "@scholonix/mobile-ui";
import { useAppTheme } from "../providers/app-providers";
import { useCampusSessionStore } from "../stores/session-store";

export function ScreenScaffold({
  children,
  scroll = true,
}: {
  children: React.ReactNode;
  scroll?: boolean;
}) {
  const { colors } = useAppTheme();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const isFocused = useIsFocused();
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);

  useEffect(() => {
    if (isFocused && scroll) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [isFocused, scroll]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top", "left", "right"]}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onScroll={handleTabBarScroll}
          scrollEventThrottle={16}
        >
          <Animated.View style={[{ gap: SPACING.md }, focusEntrance]}>{children}</Animated.View>
        </ScrollView>
      ) : (
        <Animated.View style={[styles.flexContent, focusEntrance]}>
          {children}
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

export function TopHeaderBar({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.headerRow, { borderBottomColor: colors.border }]}>
      <View style={styles.headerTitleBox}>
        <Text style={[styles.headerTitle, { color: colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.headerSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function AppCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function StatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "brand" | "success" | "warning" | "danger" | "info" | "neutral";
}) {
  const { colors } = useAppTheme();
  const palette = {
    brand: { bg: colors.brandSoftBg, fg: colors.brandAccent },
    success: { bg: colors.successBg, fg: colors.successText },
    warning: { bg: colors.warningBg, fg: colors.warningText },
    danger: { bg: colors.dangerBg, fg: colors.dangerText },
    info: { bg: colors.infoBg, fg: colors.infoText },
    neutral: { bg: colors.backgroundSecondary, fg: colors.textSecondary },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = "primary",
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "danger" | "secondary";
}) {
  const { colors } = useAppTheme();
  const bg =
    variant === "danger"
      ? colors.dangerSolidBg
      : variant === "secondary"
        ? colors.surfaceElevated
        : colors.brandPrimary;
  const fg = variant === "secondary" ? colors.textPrimary : colors.brandOnPrimary;
  const border = variant === "secondary" ? colors.border : bg;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: border,
          opacity: disabled || loading ? 0.68 : pressed ? 0.88 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function OfflineBanner() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const isOnline = useCampusSessionStore((s) => s.isOnline);
  const pendingCount = useCampusSessionStore((s) => s.pendingSyncCount);
  const flushOfflineQueue = useCampusSessionStore((s) => s.flushOfflineQueue);

  if (isOnline && pendingCount === 0) return null;

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: isOnline ? colors.infoBg : colors.warningBg,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.bannerLeft}>
        <WifiOff size={15} color={isOnline ? colors.infoText : colors.warningText} />
        <Text
          style={[
            styles.bannerText,
            { color: isOnline ? colors.infoText : colors.warningText },
          ]}
        >
          {!isOnline
            ? t("common.offlineBanner")
            : t("common.pendingQueue", { count: pendingCount })}
        </Text>
      </View>
      {isOnline && pendingCount > 0 ? (
        <Pressable
          onPress={() => void flushOfflineQueue()}
          style={styles.syncLink}
          accessibilityRole="button"
        >
          <RefreshCw size={13} color={colors.infoText} />
          <Text style={[styles.syncLinkText, { color: colors.infoText }]}>
            {t("common.syncNow")}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function LoadingSkeleton() {
  const { mode } = useAppTheme();
  return (
    <View style={styles.skeletonStack}>
      <SkeletonBlock mode={mode} height={96} borderRadius={RADII.card} />
      <SkeletonBlock mode={mode} height={72} borderRadius={RADII.card} />
      <SkeletonBlock mode={mode} height={72} borderRadius={RADII.card} />
    </View>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  return (
    <AppCard style={{ backgroundColor: colors.dangerBg, borderColor: colors.dangerText }}>
      <Text style={[styles.errorText, { color: colors.dangerText }]}>{message}</Text>
      {onRetry ? (
        <View style={{ marginTop: SPACING.sm }}>
          <PrimaryButton label={t("common.retry")} onPress={onRetry} variant="secondary" />
        </View>
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 108,
  },
  flexContent: {
    flex: 1,
    padding: SPACING.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    gap: SPACING.md,
  },
  headerTitleBox: { flex: 1 },
  headerTitle: {
    fontSize: TYPOGRAPHY.titleSize,
    fontWeight: "800",
  },
  headerSubtitle: {
    fontSize: TYPOGRAPHY.captionSize,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  iconPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  iconPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  card: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: TYPOGRAPHY.microSize,
    fontWeight: "700",
  },
  button: {
    minHeight: 44,
    borderRadius: RADII.button,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.lg,
  },
  buttonText: {
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: "700",
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: RADII.input,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  bannerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  bannerText: {
    flex: 1,
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: "600",
  },
  syncLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  syncLinkText: {
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: "800",
  },
  skeletonStack: { gap: SPACING.md },
  skeletonBox: {
    borderRadius: RADII.card,
    width: "100%",
  },
  errorText: {
    fontSize: TYPOGRAPHY.captionSize,
    fontWeight: "600",
  },
});
