import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Platform,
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
import Svg, { Circle, Path } from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Bell,
  Calendar,
  ChevronDown,
  MessageSquare,
  Moon,
  RefreshCw,
  Sun,
  WifiOff,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveValidMediaUrl,
  SPACING,
  TYPOGRAPHY,
} from "@scholonix/mobile-shared";
import {
  SkeletonBlock,
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useSmoothPressScale,
  useStaggeredEntrance,
  useTabBarScrollVisibility,
} from "@scholonix/mobile-ui";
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
  overlapOffset = -18,
  refreshing = false,
  onRefresh,
  contentBottomPadding = 136,
}: {
  children: React.ReactNode;
  hero?: React.ReactNode;
  overlapOffset?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentBottomPadding?: number;
}) {
  const { mode, colors } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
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
    <LinearGradient colors={tokens.canvasGradient} style={styles.safe}>
      <SafeAreaView
        style={styles.safe}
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
            hero
              ? { paddingBottom: contentBottomPadding }
              : [styles.scrollContent, { paddingBottom: contentBottomPadding }],
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {hero}
          <Animated.View
            style={[
              hero
                ? [
                    styles.heroBodyWrap,
                    {
                      marginTop: overlapOffset,
                      paddingTop: overlapOffset < 0 ? 0 : SPACING.md,
                    },
                  ]
                : null,
              { gap: SPACING.md },
              focusEntrance,
            ]}
          >
            {children}
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

export function AnimatedScaleTile({
  children,
  onPress,
  style,
  containerStyle,
  accessibilityLabel,
  disabled = false,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  const { onPressIn, onPressOut, animatedStyle } = useSmoothPressScale(0.955);

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={disabled || !onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[webNoOutline, containerStyle]}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

export function StaggeredSection({
  index,
  children,
  style,
}: {
  index: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const isFocused = useIsFocused();
  const motionStyle = useStaggeredEntrance(index, isFocused);
  return <Animated.View style={[motionStyle, style]}>{children}</Animated.View>;
}

class SafeSvgCircle extends React.Component<
  React.ComponentProps<typeof Circle> & { collapsable?: boolean; style?: unknown }
> {
  render() {
    const restProps = { ...this.props };
    delete restProps.collapsable;
    return <Circle {...(restProps as React.ComponentProps<typeof Circle>)} />;
  }
}

const AnimatedSvgCircle = Animated.createAnimatedComponent(SafeSvgCircle);

export function AttendanceProgressRing({
  percentage,
  ringColor,
  trackColor,
  textColor,
}: {
  percentage: number;
  ringColor: string;
  trackColor: string;
  textColor: string;
}) {
  const isFocused = useIsFocused();
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - clamped / 100);
  const animOffset = useRef(new Animated.Value(circumference)).current;

  useEffect(() => {
    if (!isFocused) return;
    if (Platform.OS === "web") {
      animOffset.setValue(targetOffset);
      return;
    }
    animOffset.setValue(circumference);
    Animated.timing(animOffset, {
      toValue: targetOffset,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [animOffset, circumference, isFocused, targetOffset]);

  return (
    <View style={styles.ringWrap}>
      <Svg width={48} height={48} viewBox="0 0 48 48" style={{ transform: [{ rotate: "-90deg" }] }}>
        <Circle
          cx={24}
          cy={24}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={5}
        />
        {Platform.OS === "web" ? (
          <Circle
            cx={24}
            cy={24}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={5}
            strokeDasharray={`${circumference}`}
            strokeDashoffset={targetOffset}
            strokeLinecap="round"
          />
        ) : (
          <AnimatedSvgCircle
            cx={24}
            cy={24}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={5}
            strokeDasharray={`${circumference}`}
            strokeDashoffset={animOffset}
            strokeLinecap="round"
          />
        )}
      </Svg>
      <Text style={[styles.ringValue, { color: textColor }]}>{clamped}%</Text>
    </View>
  );
}

export function TeacherDashboardHeader({
  schoolName,
  schoolLogoUrl,
  teacherName,
  roleBadge,
  unreadCount = 0,
  sessionValue,
  sessionOptions,
  onSelectSession,
  onPressNotifications,
  onPressMessages,
  onPressAvatar,
}: {
  schoolName: string;
  schoolLogoUrl?: string | null;
  teacherName: string;
  roleBadge?: string | null;
  unreadCount?: number;
  sessionValue: string;
  sessionOptions: readonly string[];
  onSelectSession: (session: string) => void;
  onPressNotifications: () => void;
  onPressMessages: () => void;
  onPressAvatar?: () => void;
}) {
  const { t } = useTranslation();
  const { mode, toggleTheme } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const validLogo = resolveValidMediaUrl(schoolLogoUrl);
  const [sessionOpen, setSessionOpen] = useState(false);
  const menuMotion = useSmoothKeyTransition(sessionOpen, 4);

  return (
    <View style={[styles.dashHeroOuter, sessionOpen && styles.dashHeroOuterMenuOpen]}>
      <LinearGradient
        colors={tokens.headerGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.dashHeroGrad}
      >
        <View pointerEvents="none" style={styles.decorBlobTopRight} />
        <View pointerEvents="none" style={styles.decorBlobLeft} />
        <Svg
          pointerEvents="none"
          viewBox="0 0 393 64"
          preserveAspectRatio="none"
          style={styles.waveSvg}
        >
          <Path d="M0 48C92 12 210 68 393 18V64H0V48Z" fill="rgba(255,255,255,0.14)" />
        </Svg>

        <SafeAreaView edges={["top"]}>
          {/* Top Branding & Utility Bar */}
          <View style={styles.dashTopRow}>
            <View style={styles.dashBrandGroup}>
              <View style={styles.dashBrandBox}>
                {validLogo ? (
                  <Image source={{ uri: validLogo }} style={styles.dashBrandImg} resizeMode="contain" />
                ) : (
                  <Text style={styles.dashBrandMonogram}>{getInitials(schoolName)}</Text>
                )}
              </View>
              <Text style={styles.dashSchoolLabel} numberOfLines={1}>
                {schoolName}
              </Text>
            </View>

            <View style={styles.dashActionCircles}>
              <Pressable
                onPress={toggleTheme}
                accessibilityRole="button"
                accessibilityLabel={mode === "dark" ? t("common.lightMode") : t("common.darkMode")}
                style={({ pressed }) => [
                  styles.dashCircleBtn,
                  webNoOutline,
                  { opacity: pressed ? 0.78 : 1 },
                ]}
              >
                {mode === "dark" ? (
                  <Sun size={18} color="#FDE68A" />
                ) : (
                  <Moon size={18} color="#FFFFFF" />
                )}
              </Pressable>

              <Pressable
                onPress={onPressNotifications}
                accessibilityRole="button"
                accessibilityLabel={t("notifications.title")}
                style={({ pressed }) => [
                  styles.dashCircleBtn,
                  webNoOutline,
                  { opacity: pressed ? 0.78 : 1 },
                ]}
              >
                <Bell size={18} color="#FFFFFF" />
                {unreadCount > 0 ? <View style={styles.dashPinkDot} /> : null}
              </Pressable>

              <Pressable
                onPress={onPressMessages}
                accessibilityRole="button"
                accessibilityLabel={t("tabs.teacherMessages")}
                style={({ pressed }) => [
                  styles.dashCircleBtn,
                  webNoOutline,
                  { opacity: pressed ? 0.78 : 1 },
                ]}
              >
                <MessageSquare size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {/* Teacher Profile & Academic Session Row */}
          <View style={styles.dashProfileRow}>
            <Pressable
              onPress={onPressAvatar}
              accessibilityRole={onPressAvatar ? "button" : undefined}
              style={[styles.dashAvatarRow, webNoOutline]}
            >
              <View style={styles.dashAvatarRing}>
                <Text style={styles.dashAvatarText}>{getInitials(teacherName)}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.dashGreeting}>{getTimeGreeting()},</Text>
                <Text style={styles.dashTeacherName} numberOfLines={1}>
                  {teacherName}
                </Text>
                {roleBadge ? (
                  <Text style={styles.dashRoleSub} numberOfLines={1}>
                    {roleBadge}
                  </Text>
                ) : null}
              </View>
            </Pressable>

            <View style={styles.sessionAnchor}>
              <Pressable
                onPress={() => setSessionOpen((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={t("teacher.academicSession")}
                style={[
                  styles.sessionPill,
                  webNoOutline,
                  {
                    backgroundColor: tokens.sessionPillBg,
                    borderColor: tokens.sessionPillBorder,
                  },
                ]}
              >
                <Calendar size={14} color="#FFFFFF" />
                <View>
                  <Text style={styles.sessionLabel}>{t("teacher.academicSession")}</Text>
                  <Text style={styles.sessionValue}>{sessionValue}</Text>
                </View>
                <ChevronDown size={14} color="#FFFFFF" />
              </Pressable>

              {sessionOpen ? (
                <Animated.View
                  style={[
                    styles.sessionMenu,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.surfaceBorder,
                    },
                    menuMotion,
                  ]}
                >
                  {sessionOptions.map((opt) => {
                    const active = opt === sessionValue;
                    return (
                      <Pressable
                        key={opt}
                        onPress={() => {
                          onSelectSession(opt);
                          setSessionOpen(false);
                        }}
                        style={[
                          styles.sessionOption,
                          webNoOutline,
                          active && { backgroundColor: tokens.lavenderBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sessionOptionText,
                            { color: active ? tokens.primary : tokens.textPrimary },
                          ]}
                        >
                          {opt}
                        </Text>
                      </Pressable>
                    );
                  })}
                </Animated.View>
              ) : null}
            </View>
          </View>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
}

export function TeacherPageHeroHeader({
  title,
  subtitle,
  icon,
  onBack,
  rightAction,
}: {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onBack?: () => void;
  rightAction?: React.ReactNode;
}) {
  const { mode, toggleTheme } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  return (
    <LinearGradient
      colors={tokens.headerGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.pageHeroGrad}
    >
      <View pointerEvents="none" style={styles.decorBlobTopRight} />
      <View pointerEvents="none" style={styles.decorBlobLeft} />
      <Svg
        pointerEvents="none"
        viewBox="0 0 393 48"
        preserveAspectRatio="none"
        style={[styles.waveSvg, { height: 48 }]}
      >
        <Path d="M0 36C96 8 220 50 393 14V48H0V36Z" fill="rgba(255,255,255,0.14)" />
      </Svg>

      <SafeAreaView edges={["top"]}>
        <View style={styles.pageHeroRow}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => [
                styles.pageBackBtn,
                webNoOutline,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <ArrowLeft size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}

          <View style={styles.pageHeroIconBox}>{icon}</View>

          <View style={{ flex: 1 }}>
            <Text style={styles.pageHeroTitle} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.pageHeroSub} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>

          {rightAction}
          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel="Toggle theme"
            style={({ pressed }) => [
              styles.dashCircleBtn,
              webNoOutline,
              { opacity: pressed ? 0.78 : 1 },
            ]}
          >
            {mode === "dark" ? (
              <Sun size={17} color="#FDE68A" />
            ) : (
              <Moon size={17} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </LinearGradient>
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
    position: "relative",
    zIndex: 25,
    elevation: 10,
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
  dashHeroOuter: { position: "relative", zIndex: 10, elevation: 2 },
  dashHeroOuterMenuOpen: { zIndex: 60, elevation: 24 },
  dashHeroGrad: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 42,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "visible",
    shadowColor: "#4920B8",
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 28,
    elevation: 4,
  },
  pageHeroGrad: {
    position: "relative",
    zIndex: 10,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 34,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
    shadowColor: "#4920B8",
    shadowOpacity: 0.32,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 4,
  },
  decorBlobTopRight: {
    position: "absolute",
    top: -48,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(255, 255, 255, 0.10)",
  },
  decorBlobLeft: {
    position: "absolute",
    top: 28,
    left: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(40, 120, 240, 0.24)",
  },
  waveSvg: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 60,
    width: "100%",
  },
  dashTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.md,
    marginBottom: 14,
  },
  dashBrandGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dashBrandBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  dashBrandImg: { width: 32, height: 32, borderRadius: 8 },
  dashBrandMonogram: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  dashSchoolLabel: {
    flex: 1,
    color: "rgba(255, 255, 255, 0.92)",
    fontSize: 13,
    fontWeight: "700",
  },
  dashActionCircles: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dashCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  dashPinkDot: {
    position: "absolute",
    top: 7,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#EC4899",
    borderWidth: 1.5,
    borderColor: "#7028E4",
  },
  dashProfileRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  dashAvatarRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  dashAvatarRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  dashAvatarText: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  dashGreeting: { color: "rgba(255, 255, 255, 0.92)", fontSize: 12, fontWeight: "600" },
  dashTeacherName: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", marginTop: 1 },
  dashRoleSub: { color: "rgba(255, 255, 255, 0.85)", fontSize: 11, fontWeight: "600", marginTop: 2 },
  sessionAnchor: { position: "relative", zIndex: 40 },
  sessionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sessionLabel: { color: "rgba(255, 255, 255, 0.88)", fontSize: 10, fontWeight: "600" },
  sessionValue: { color: "#FFFFFF", fontSize: 12, fontWeight: "800", marginTop: 1 },
  sessionMenu: {
    position: "absolute",
    right: 0,
    top: 48,
    width: 150,
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    shadowColor: "#17172E",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 12,
    zIndex: 50,
  },
  sessionOption: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sessionOptionText: { fontSize: 12, fontWeight: "700" },
  pageHeroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 4,
  },
  pageBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  pageHeroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.26)",
    alignItems: "center",
    justifyContent: "center",
  },
  pageHeroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  pageHeroSub: { color: "rgba(255, 255, 255, 0.90)", fontSize: 12, fontWeight: "500", marginTop: 1 },
  ringWrap: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  ringValue: { position: "absolute", fontSize: 12, fontWeight: "800" },
});
