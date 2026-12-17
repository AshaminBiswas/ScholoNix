import React, { useEffect, useRef } from "react";
import {
  Animated,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useIsFocused } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import { Bell, RefreshCw, WifiOff } from "lucide-react-native";
import { RADII, resolveValidMediaUrl, SPACING, TYPOGRAPHY } from "@scholonix/mobile-shared";
import { SkeletonBlock, useSmoothFocusEntrance, useTabBarScrollVisibility } from "@scholonix/mobile-ui";
import { useAppTheme } from "../providers/app-providers";
import { useDriverStore } from "../stores/driver-store";

function getTimeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good Morning";
  if (hr < 17) return "Good Afternoon";
  return "Good Evening";
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "TR"
  );
}

export function ScreenScaffold({
  children,
  hero,
  refreshing = false,
  onRefresh,
  contentBottomPadding = 96,
}: {
  children: React.ReactNode;
  hero?: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentBottomPadding?: number;
}) {
  const { colors } = useAppTheme();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const isFocused = useIsFocused();
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);

  useEffect(() => {
    if (isFocused) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [isFocused]);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={hero ? ["left", "right"] : ["top", "left", "right"]}
    >
      <ScrollView
        ref={scrollRef}
        onScroll={handleTabBarScroll}
        scrollEventThrottle={16}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.brandAccent}
              colors={[colors.brandAccent]}
            />
          ) : undefined
        }
        contentContainerStyle={[
          hero ? { paddingBottom: contentBottomPadding } : [styles.scrollContent, { paddingBottom: contentBottomPadding }],
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {hero}
        <Animated.View
          style={[
            hero ? styles.heroBodyWrap : null,
            { gap: SPACING.md },
            focusEntrance,
          ]}
        >
          {children}
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function TeacherHeroHeader({
  schoolName,
  schoolLogoUrl,
  teacherName,
  subtitle,
  badgeText,
  unreadCount = 0,
  onPressNotifications,
  rightAction,
}: {
  schoolName: string;
  schoolLogoUrl?: string | null;
  teacherName: string;
  subtitle?: string | null;
  badgeText?: string | null;
  unreadCount?: number;
  onPressNotifications?: () => void;
  rightAction?: React.ReactNode;
}) {
  const { mode } = useAppTheme();
  const validLogo = resolveValidMediaUrl(schoolLogoUrl);
  const gradientColors =
    mode === "dark"
      ? (["#10153A", "#311874", "#5B21B6"] as const)
      : (["#2B46F5", "#6815F5", "#9B2BFF"] as const);

  return (
    <LinearGradient
      colors={gradientColors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.heroWrap}
    >
      <SafeAreaView edges={["top"]}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroSchoolRow}>
            {validLogo ? (
              <Image source={{ uri: validLogo }} style={styles.heroSchoolLogo} resizeMode="contain" />
            ) : (
              <View style={styles.heroAvatarCircle}>
                <Text style={styles.heroAvatarText}>{getInitials(teacherName)}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.heroSchoolName} numberOfLines={1}>
                {schoolName}
              </Text>
              <Text style={styles.heroGreeting}>
                {getTimeGreeting()},
              </Text>
              <Text style={styles.heroTeacherName} numberOfLines={1}>
                {teacherName}
              </Text>
            </View>
          </View>

          <View style={styles.heroActionsRow}>
            {rightAction}
            {onPressNotifications ? (
              <Pressable
                onPress={onPressNotifications}
                accessibilityRole="button"
                accessibilityLabel="Notifications"
                style={styles.heroBellBtn}
              >
                <Bell size={19} color="#FFFFFF" />
                {unreadCount > 0 ? (
                  <View style={styles.heroBellDot}>
                    <Text style={styles.heroBellDotText}>
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            ) : null}
          </View>
        </View>

        {subtitle || badgeText ? (
          <View style={styles.heroMetaRow}>
            {subtitle ? (
              <Text style={styles.heroSubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
            {badgeText ? (
              <View style={styles.heroGlassPill}>
                <Text style={styles.heroGlassPillText} numberOfLines={1}>
                  {badgeText}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </SafeAreaView>
    </LinearGradient>
  );
}

export function TeacherKpiCard({
  icon,
  iconBg,
  label,
  value,
  sublabel,
  onPress,
}: {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  value: string | number;
  sublabel?: string;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  const card = (
    <View
      style={[
        styles.kpiCard,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={[styles.kpiIconBox, { backgroundColor: iconBg }]}>{icon}</View>
      <Text style={[styles.kpiValue, { color: colors.textPrimary }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.kpiLabel, { color: colors.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
      {sublabel ? (
        <Text style={[styles.kpiSub, { color: colors.textMuted }]} numberOfLines={1}>
          {sublabel}
        </Text>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={{ flex: 1 }} accessibilityRole="button">
        {card}
      </Pressable>
    );
  }
  return <View style={{ flex: 1 }}>{card}</View>;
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
      <View style={{ flex: 1 }}>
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
  icon,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "danger" | "secondary";
  icon?: React.ReactNode;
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
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: border,
          opacity: disabled || loading ? 0.68 : pressed ? 0.88 : 1,
        },
      ]}
    >
      {icon ? <View style={{ marginRight: 6 }}>{icon}</View> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function OfflineBanner() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const isOnline = useDriverStore((s) => s.isOnline);
  const pendingCount = useDriverStore((s) => s.pendingSyncCount);
  const flushOfflineQueue = useDriverStore((s) => s.flushOfflineQueue);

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
        <Pressable onPress={() => void flushOfflineQueue()} style={styles.syncLink}>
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
    <View style={{ gap: SPACING.md }}>
      <SkeletonBlock mode={mode} height={110} borderRadius={RADII.card} />
      <SkeletonBlock mode={mode} height={80} borderRadius={RADII.card} />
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
      <Text style={{ fontSize: TYPOGRAPHY.captionSize, fontWeight: "600", color: colors.dangerText }}>
        {message}
      </Text>
      {onRetry ? (
        <PrimaryButton label={t("common.retry")} onPress={onRetry} variant="secondary" />
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    gap: SPACING.md,
  },
  headerTitle: { fontSize: TYPOGRAPHY.titleSize, fontWeight: "800" },
  headerSubtitle: { fontSize: TYPOGRAPHY.captionSize, marginTop: 2 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  iconPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  iconPillText: { fontSize: 11, fontWeight: "700" },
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
  badgeText: { fontSize: TYPOGRAPHY.microSize, fontWeight: "700" },
  button: {
    minHeight: 46,
    borderRadius: RADII.button,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.lg,
  },
  buttonText: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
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
  bannerLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  bannerText: { flex: 1, fontSize: TYPOGRAPHY.captionSize, fontWeight: "600" },
  syncLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  syncLinkText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "800" },
  heroWrap: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  heroBodyWrap: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.md,
  },
  heroSchoolRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  heroSchoolLogo: {
    width: 46,
    height: 46,
    borderRadius: 14,
  },
  heroAvatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroAvatarText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  heroSchoolName: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  heroGreeting: {
    color: "rgba(255, 255, 255, 0.88)",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 1,
  },
  heroTeacherName: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "800",
  },
  heroActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  heroBellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroBellDot: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  heroBellDotText: { color: "#FFFFFF", fontSize: 9, fontWeight: "800" },
  heroMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 12,
  },
  heroSubtitle: {
    flex: 1,
    color: "rgba(255, 255, 255, 0.88)",
    fontSize: 12,
    fontWeight: "600",
  },
  heroGlassPill: {
    backgroundColor: "rgba(255, 255, 255, 0.20)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroGlassPillText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  kpiCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  kpiIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  kpiValue: { fontSize: 20, fontWeight: "800", marginTop: 2 },
  kpiLabel: { fontSize: 12, fontWeight: "700" },
  kpiSub: { fontSize: 11, fontWeight: "600" },
});
