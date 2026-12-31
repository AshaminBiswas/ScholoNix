import React, { startTransition, useEffect, useRef, useState } from "react";
import {
  Animated,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  BookOpenCheck,
  Bus,
  Calendar,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Menu,
  MessageSquare,
  Wallet,
  X,
} from "lucide-react-native";
import {
  RADII,
  SPACING,
  formatInrFromPaise,
  getParentDashboardTokens,
  type AuthorizedCampusRole,
  type EffectiveTenantEntitlements,
  type MobileAuthUser,
  type MobileLocale,
  type MobileSchoolSummary,
  type ParentPortalPayload,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import {
  HeaderSchoolBuildingSvg,
  SchoolLogoBadge,
  TrophyGoldSvg,
} from "./cosmic-artwork";
import {
  ParentMenuDrawer,
  type ParentDrawerActionKey,
} from "./parent-menu-drawer";
import {
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { StudentAvatar } from "./student-avatar";
import { SimpleDonutChart, SimpleProgressBar } from "./simple-kpi-charts";
import { useHardwareBack } from "./use-hardware-back";

export type CampusRouteTarget =
  | "index"
  | "academics"
  | "attendance"
  | "homework"
  | "results"
  | "fees"
  | "events"
  | "resources"
  | "updates"
  | "notifications"
  | "transport"
  | "more";

export interface ParentDashboardViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  user: MobileAuthUser;
  school: MobileSchoolSummary | null;
  baseUrl?: string | null;
  entitlements: EffectiveTenantEntitlements | null;
  data: ParentPortalPayload;
  selectedChildId: string | null;
  onSelectChild: (studentId: string) => void;
  onSwitchRole: (role: AuthorizedCampusRole) => void;
  onNavigate: (target: CampusRouteTarget) => void;
  onToggleTheme: () => void;
  onChangeLocale: (locale: MobileLocale) => void;
  onSignOut: () => void;
  isFocused?: boolean;
}

function resolveGreetingKey(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "dashboard.goodMorning";
  if (hour < 17) return "dashboard.goodAfternoon";
  return "dashboard.goodEvening";
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

export const ParentDashboardView = React.memo(function ParentDashboardView({
  mode,
  locale,
  user,
  school,
  baseUrl,
  data,
  selectedChildId,
  onSelectChild,
  onSwitchRole,
  onNavigate,
  onToggleTheme,
  onChangeLocale,
  onSignOut,
  isFocused = true,
}: ParentDashboardViewProps) {
  const { t } = useTranslation();
  const tokens = getParentDashboardTokens(mode);
  const accentBlue = mode === "dark" ? "#8BA6FF" : "#1535D9";
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);

  useEffect(() => {
    if (
      Platform.OS === "android" &&
      UIManager.setLayoutAnimationEnabledExperimental
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    if (isFocused) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [isFocused]);

  const animateLayout = () => {
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
  };

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerActiveKey, setDrawerActiveKey] =
    useState<ParentDrawerActionKey>("dashboard");
  const [childrenModalOpen, setChildrenModalOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const dropdownMotion = useSmoothKeyTransition(dropdownOpen, 4);

  useHardwareBack(() => {
    if (messagesOpen) {
      setMessagesOpen(false);
      return true;
    }
    if (childrenModalOpen) {
      setChildrenModalOpen(false);
      return true;
    }
    if (drawerOpen) {
      setDrawerOpen(false);
      return true;
    }
    if (dropdownOpen) {
      setDropdownOpen(false);
      return true;
    }
    return false;
  }, isFocused);

  const showToast = (msg: string) => {
    setToastText(msg);
  };

  const handleDrawerSelectAction = (key: ParentDrawerActionKey) => {
    setDrawerActiveKey(key);
    switch (key) {
      case "dashboard":
        startTransition(() => onNavigate("index"));
        break;
      case "children":
        setChildrenModalOpen(true);
        break;
      case "attendance":
        startTransition(() => onNavigate("attendance"));
        break;
      case "results":
        startTransition(() => onNavigate("results"));
        break;
      case "homework":
        startTransition(() => onNavigate("homework"));
        break;
      case "fees":
        startTransition(() => onNavigate("fees"));
        break;
      case "study":
        startTransition(() => onNavigate("resources"));
        break;
      case "transport":
        startTransition(() => onNavigate("transport"));
        break;
      case "events":
        startTransition(() => onNavigate("events"));
        break;
      case "notices":
        startTransition(() => onNavigate("updates"));
        break;
      case "messages":
        setMessagesOpen(true);
        break;
      case "settings":
      case "help":
        startTransition(() => onNavigate("more"));
        break;
    }
  };

  const activeChild = data.selectedChild;
  const activeChildId = selectedChildId || activeChild?.id || data.children[0]?.studentId;
  const guardianName = data.guardian?.fullName || user.name;

  const notifications = data.notifications ?? [];
  const unreadCount = notifications.filter((n) => !(n.read || n.isRead)).length;

  const feeTotalPaise =
    data.feeSummary.totalFeePaise ??
    data.feeSummary.totalDuePaise ??
    data.feeSummary.paidPaise + data.feeSummary.outstandingPaise;

  const upcomingList = data.upcomingEvents ?? data.events ?? [];
  const nextEvent = upcomingList[0] ?? null;

  const todayFormatted = new Date().toLocaleDateString(
    locale === "hi" ? "hi-IN" : locale === "bn" ? "bn-IN" : locale === "ar" ? "ar-EG" : "en-GB",
    { weekday: "short", day: "2-digit", month: "short", year: "numeric" },
  );

  const recentAttendance = data.attendanceSummary.recent?.[0];
  const attendanceLabel = recentAttendance?.status
    ? recentAttendance.status
    : data.attendanceSummary.attendancePct > 0
      ? `${data.attendanceSummary.attendancePct}% ${t("campus.present")}`
      : t("campus.present");

  const quickTiles = [
    {
      key: "attendance",
      label: t("campus.attendance"),
      gradient: tokens.tileGradients.attendance,
      iconColor: tokens.tileIcons.attendance,
      Icon: CalendarCheck,
      onPress: () => onNavigate("attendance"),
    },
    {
      key: "results",
      label: t("dashboard.resultsTile"),
      gradient: tokens.tileGradients.results,
      iconColor: tokens.tileIcons.results,
      Icon: BarChart3,
      onPress: () => onNavigate("results"),
    },
    {
      key: "fees",
      label: t("tabs.fees"),
      gradient: tokens.tileGradients.fees,
      iconColor: tokens.tileIcons.fees,
      Icon: Wallet,
      onPress: () => onNavigate("fees"),
    },
    {
      key: "homework",
      label: t("dashboard.homeworkTile"),
      gradient: tokens.tileGradients.homework,
      iconColor: tokens.tileIcons.homework,
      Icon: BookOpen,
      onPress: () => onNavigate("homework"),
    },
    {
      key: "events",
      label: t("dashboard.eventsTile"),
      gradient: tokens.tileGradients.events,
      iconColor: tokens.tileIcons.events,
      Icon: Calendar,
      onPress: () => onNavigate("events"),
    },
    {
      key: "study",
      label: t("dashboard.studyMaterialTile"),
      gradient: tokens.tileGradients.study,
      iconColor: tokens.tileIcons.study,
      Icon: BookOpenCheck,
      onPress: () => onNavigate("resources"),
    },
    {
      key: "transport",
      label: t("tabs.transport"),
      gradient: tokens.tileGradients.transport,
      iconColor: tokens.tileIcons.transport,
      Icon: Bus,
      onPress: () => onNavigate("transport"),
    },
    {
      key: "notices",
      label: t("dashboard.noticesTile"),
      gradient: tokens.tileGradients.notices,
      iconColor: tokens.tileIcons.notices,
      Icon: MessageSquare,
      onPress: () => onNavigate("updates"),
    },
  ] as const;

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={tokens.canvasGradient}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={handleTabBarScroll}
        scrollEventThrottle={16}
      >
        {/* Cosmic Header */}
        <LinearGradient
          colors={tokens.headerGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.headerContainer}
        >
          <Svg
            viewBox="0 0 390 220"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id="hdrWaveStroke" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#00D9FF" stopOpacity={0.7} />
                <Stop offset="50%" stopColor="#E83CFF" stopOpacity={0.85} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.85} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105 L 390 220 L 0 220 Z"
              fill="#6815F5"
              fillOpacity={0.22}
            />
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105"
              fill="none"
              stroke="url(#hdrWaveStroke)"
              strokeWidth={1.8}
            />
          </Svg>

          <SafeAreaView edges={["top"]}>
            {/* Top School Bar: Menu + School Logo & School Name */}
            <View style={styles.topAppBar}>
              <Pressable
                onPress={() => {
                  setDrawerMounted(true);
                  setDrawerOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Menu"
                style={({ pressed }) => [
                  styles.menuBtn,
                  { opacity: pressed ? 0.78 : 1 },
                ]}
              >
                <Menu size={22} color="#FFFFFF" />
              </Pressable>

              <View style={styles.brandCenter}>
                <SchoolLogoBadge
                  schoolName={school?.name}
                  logoUrl={school?.logoUrl}
                  baseUrl={baseUrl}
                  size={40}
                />
                <Text style={styles.brandText} numberOfLines={1}>
                  {school?.name || t("dashboard.schoolManagementSubtitle")}
                </Text>
              </View>

              <Pressable
                onPress={() => onNavigate("notifications")}
                accessibilityRole="button"
                accessibilityLabel={t("dashboard.notificationsTitle")}
                style={({ pressed }) => [
                  styles.headerActionCircle,
                  { opacity: pressed ? 0.78 : 1 },
                  Platform.OS === "web"
                    ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
                    : undefined,
                ]}
              >
                <Bell size={19} color="#FFFFFF" />
                {unreadCount > 0 ? <View style={styles.redDot} /> : null}
              </Pressable>
            </View>

            {/* Parent Welcome Row + Glowing School Building */}
            <View style={styles.welcomeRow}>
              <Pressable
                onPress={() => onNavigate("more")}
                accessibilityRole="button"
                accessibilityLabel={guardianName}
                style={({ pressed }) => [
                  styles.welcomeCopy,
                  { opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={styles.greetingLabel}>{t(resolveGreetingKey())}</Text>
                <Text style={styles.parentName} numberOfLines={2}>
                  {guardianName}
                </Text>
                <Text style={styles.parentRoleTag}>{t("dashboard.parentRole")}</Text>
              </Pressable>

              <View style={styles.buildingWrap} pointerEvents="none">
                <HeaderSchoolBuildingSvg />
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Main Content Overlap */}
        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {/* Selected Student Glass Card with Ward Switcher */}
          {data.linked && activeChild ? (
            <View style={styles.switcherSection}>
              <Pressable
                onPress={() => {
                  if (data.children.length > 0) {
                    animateLayout();
                    setDropdownOpen((prev) => !prev);
                  }
                }}
                accessibilityRole="button"
                accessibilityState={{ expanded: dropdownOpen }}
                style={[
                  styles.studentGlassCard,
                  {
                    backgroundColor: tokens.glassCardBg,
                    borderColor: tokens.glassCardBorder,
                  },
                ]}
              >
                <View style={styles.studentRowLeft}>
                  <StudentAvatar
                    photoUrl={activeChild.photoUrl}
                    name={activeChild.studentName}
                    size={48}
                    gradientColors={tokens.navActiveColors}
                    imageStyle={styles.avatarImg}
                    fallbackStyle={styles.avatarFallback}
                    initialsStyle={styles.avatarInitials}
                  />

                  <View style={styles.studentTextBox}>
                    <Text
                      style={[styles.studentName, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {activeChild.studentName}
                    </Text>
                    <Text
                      style={[styles.studentMeta, { color: tokens.textMuted }]}
                      numberOfLines={1}
                    >
                      {activeChild.currentGrade} • {activeChild.currentSection}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    transform: [{ rotate: dropdownOpen ? "180deg" : "0deg" }],
                  }}
                >
                  <ChevronDown size={22} color={tokens.textPrimary} />
                </View>
              </Pressable>

              {dropdownOpen && data.children.length > 0 ? (
                <Animated.View
                  style={[
                    styles.dropdownCard,
                    {
                      backgroundColor: tokens.cardBg,
                      borderColor: tokens.cardBorder,
                    },
                    dropdownMotion,
                  ]}
                >
                  {data.children.map((ward) => {
                    const isSelected = ward.studentId === activeChildId;
                    return (
                      <Pressable
                        key={ward.studentId}
                        onPress={() => {
                          setDropdownOpen(false);
                          onSelectChild(ward.studentId);
                          showToast(
                            t("dashboard.switchedWard", { name: ward.studentName }),
                          );
                        }}
                        style={styles.dropdownOption}
                      >
                        <View style={styles.dropdownLeft}>
                          <LinearGradient
                            colors={tokens.navActiveColors}
                            style={styles.avatarSmall}
                          >
                            <Text style={styles.avatarSmallText}>
                              {getInitials(ward.studentName)}
                            </Text>
                          </LinearGradient>
                          <View>
                            <Text
                              style={[styles.dropdownName, { color: tokens.textPrimary }]}
                            >
                              {ward.studentName}
                            </Text>
                            <Text style={[styles.dropdownMeta, { color: tokens.textMuted }]}>
                              {ward.grade} • {ward.section}
                            </Text>
                          </View>
                        </View>
                        {isSelected ? (
                          <CheckCircle2 size={20} color={mode === "dark" ? "#A78BFA" : "#6815F5"} />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </Animated.View>
              ) : null}
            </View>
          ) : (
            <View
              style={[
                styles.dashCard,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
              ]}
            >
              <Text style={[styles.cardHeading, { color: tokens.textPrimary }]}>
                {t("common.noData")}
              </Text>
            </View>
          )}

          {/* Clean 2-Column Bento Summary (Attendance Ring + Fees Progress — 1-tap shortcuts) */}
          <View style={styles.bentoRow}>
            <Pressable
              onPress={() => onNavigate("attendance")}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.bentoCard,
                {
                  backgroundColor: tokens.cardBg,
                  borderColor: tokens.cardBorder,
                  opacity: pressed ? 0.88 : 1,
                },
              ]}
            >
              <SimpleDonutChart
                percentage={data.attendanceSummary.attendancePct || 0}
                size={60}
                strokeWidth={6}
                activeColor={tokens.presentText}
                trackColor={mode === "dark" ? "rgba(148,163,184,0.2)" : "rgba(104,21,245,0.12)"}
                textColor={tokens.textPrimary}
              />
              <View style={styles.bentoTextCol}>
                <Text style={[styles.bentoTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {t("campus.attendance")}
                </Text>
                <Text style={[styles.bentoSub, { color: tokens.textMuted }]} numberOfLines={1}>
                  {attendanceLabel}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => onNavigate("fees")}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.bentoCard,
                styles.bentoCardStack,
                {
                  backgroundColor: tokens.cardBg,
                  borderColor: tokens.cardBorder,
                  opacity: pressed ? 0.88 : 1,
                },
              ]}
            >
              <View style={styles.bentoFeeHeader}>
                <Text style={[styles.bentoTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {t("tabs.fees")}
                </Text>
                <Text
                  style={[
                    styles.bentoStatusTag,
                    {
                      color:
                        data.feeSummary.outstandingPaise > 0
                          ? tokens.dueText
                          : tokens.paidText,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {data.feeSummary.outstandingPaise > 0 ? "Due" : "Paid"}
                </Text>
              </View>
              <Text style={[styles.bentoBigValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {formatInrFromPaise(data.feeSummary.paidPaise)}
              </Text>
              <SimpleProgressBar
                ratio={feeTotalPaise > 0 ? data.feeSummary.paidPaise / feeTotalPaise : 1}
                height={7}
                fillColor={data.feeSummary.outstandingPaise > 0 ? accentBlue : tokens.paidText}
                trackColor={mode === "dark" ? "rgba(148,163,184,0.2)" : "rgba(104,21,245,0.12)"}
              />
            </Pressable>
          </View>

          {/* Quick Access 4x2 Grid */}
          <View style={styles.quickGrid}>
            {quickTiles.map((tile) => {
              const TileIcon = tile.Icon;
              return (
                <Pressable
                  key={tile.key}
                  onPress={tile.onPress}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.quickTileWrap,
                    { opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <LinearGradient
                    colors={tile.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0.9, y: 1 }}
                    style={[styles.quickTile, { borderColor: tokens.tileBorder }]}
                  >
                    <TileIcon size={22} color={tile.iconColor} />
                    <Text
                      style={[styles.quickTileLabel, { color: tokens.tileText }]}
                      numberOfLines={2}
                    >
                      {tile.label}
                    </Text>
                  </LinearGradient>
                </Pressable>
              );
            })}
          </View>

          {/* Today's Attendance Card */}
          <Pressable
            onPress={() => onNavigate("attendance")}
            style={[
              styles.dashCardRow,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.rowLeft}>
              <View style={styles.attendanceIconBox}>
                <CalendarCheck size={22} color={accentBlue} />
              </View>
              <View style={styles.rowTextCol}>
                <Text
                  style={[styles.cardHeading, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {t("dashboard.todaysAttendance")}
                </Text>
                <Text
                  style={[styles.cardSubText, { color: tokens.textMuted }]}
                  numberOfLines={1}
                >
                  {todayFormatted}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.presentBadge,
                { backgroundColor: tokens.presentBg },
              ]}
            >
              <Check size={14} color={tokens.presentText} strokeWidth={2.5} />
              <Text
                style={[styles.presentBadgeText, { color: tokens.presentText }]}
                numberOfLines={1}
              >
                {attendanceLabel}
              </Text>
            </View>
          </Pressable>

          {/* Fees Overview Card */}
          <View
            style={[
              styles.dashCard,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.rowLeft}>
                <Wallet size={19} color={accentBlue} />
                <Text style={[styles.cardHeading, { color: tokens.textPrimary }]}>
                  {t("dashboard.feesOverview")}
                </Text>
              </View>

              <Pressable
                onPress={() => onNavigate("fees")}
                accessibilityRole="button"
                style={styles.viewDetailsBtn}
              >
                <Text style={[styles.viewDetailsText, { color: accentBlue }]}>
                  {t("dashboard.viewDetails")}
                </Text>
                <ArrowRight size={15} color={accentBlue} />
              </Pressable>
            </View>

            <View style={styles.feesGrid}>
              <View style={styles.feeMetricCol}>
                <Text
                  style={[styles.feeMetricValue, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {formatInrFromPaise(feeTotalPaise)}
                </Text>
                <Text style={[styles.feeMetricLabel, { color: tokens.textMuted }]}>
                  {t("dashboard.totalFees")}
                </Text>
              </View>

              <View
                style={[
                  styles.feeMetricCol,
                  styles.feeMetricDivider,
                  { borderColor: tokens.cardBorder },
                ]}
              >
                <Text
                  style={[styles.feeMetricValue, { color: tokens.paidText }]}
                  numberOfLines={1}
                >
                  {formatInrFromPaise(data.feeSummary.paidPaise)}
                </Text>
                <Text style={[styles.feeMetricLabel, { color: tokens.textMuted }]}>
                  {t("dashboard.paidLabel")}
                </Text>
              </View>

              <View
                style={[
                  styles.feeMetricCol,
                  styles.feeMetricDivider,
                  { borderColor: tokens.cardBorder },
                ]}
              >
                <Text
                  style={[styles.feeMetricValue, { color: tokens.dueText }]}
                  numberOfLines={1}
                >
                  {formatInrFromPaise(data.feeSummary.outstandingPaise)}
                </Text>
                <Text style={[styles.feeMetricLabel, { color: tokens.textMuted }]}>
                  {t("dashboard.dueLabel")}
                </Text>
              </View>
            </View>
          </View>

          {/* Upcoming Event Card */}
          <Pressable
            onPress={() => onNavigate("updates")}
            style={[
              styles.eventCard,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <Svg
              viewBox="0 0 140 100"
              preserveAspectRatio="none"
              style={styles.eventCurveSvg}
              pointerEvents="none"
            >
              <Path
                d="M55 0 C 25 35, 18 75, 0 100 L 140 100 L 140 0 Z"
                fill="#6815F5"
                fillOpacity={mode === "dark" ? 0.16 : 0.08}
              />
            </Svg>

            <View style={styles.eventLeft}>
              <View style={styles.rowLeft}>
                <CalendarClock size={19} color="#1535D9" />
                <Text style={[styles.cardHeading, { color: tokens.textPrimary }]}>
                  {t("dashboard.upcomingEvent")}
                </Text>
              </View>

              <Text
                style={
                  nextEvent
                    ? [styles.eventTitle, { color: tokens.textPrimary }]
                    : [styles.eventEmptyText, { color: tokens.textMuted }]
                }
                numberOfLines={2}
              >
                {nextEvent ? nextEvent.title : t("dashboard.noUpcomingEvents")}
              </Text>

              {nextEvent ? (
                <View style={styles.eventDateRow}>
                  <Calendar size={14} color={tokens.textMuted} />
                  <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                    {new Date(nextEvent.startDate).toLocaleDateString(
                      locale === "hi" ? "hi-IN" : locale === "bn" ? "bn-IN" : locale === "ar" ? "ar-EG" : "en-GB",
                      { day: "numeric", month: "long", year: "numeric" },
                    )}
                  </Text>
                </View>
              ) : null}
            </View>

            <TrophyGoldSvg />
          </Pressable>
        </Animated.View>
      </ScrollView>

      {/* Contextual Toast */}
      {toastText ? (
        <View style={styles.toastBanner}>
          <Text style={styles.toastText}>{toastText}</Text>
          <Pressable onPress={() => setToastText(null)} hitSlop={8}>
            <X size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}

      {/* Slide-Over Parent Menu Drawer */}
      {drawerMounted || drawerOpen ? (
        <ParentMenuDrawer
          visible={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          mode={mode}
          locale={locale}
          user={user}
          school={school}
          baseUrl={baseUrl}
          guardianName={guardianName}
          unreadNoticesCount={unreadCount}
          messagesCount={data.communications.length}
          activeKey={drawerActiveKey}
          onSelectAction={handleDrawerSelectAction}
          onOpenProfile={() => startTransition(() => onNavigate("more"))}
          onSwitchRole={onSwitchRole}
          onToggleTheme={onToggleTheme}
          onChangeLocale={onChangeLocale}
          onSignOut={onSignOut}
        />
      ) : null}

      {/* My Children Ward Picker Modal */}
      {childrenModalOpen ? (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setChildrenModalOpen(false)}
        >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>
                {t("dashboard.drawerMyChildren")}
              </Text>
              <Pressable onPress={() => setChildrenModalOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={styles.sheetList}>
              {data.children.length === 0 ? (
                <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                  {t("common.noData")}
                </Text>
              ) : (
                data.children.map((ward) => {
                  const isSelected = ward.studentId === activeChildId;
                  return (
                    <Pressable
                      key={ward.studentId}
                      onPress={() => {
                        onSelectChild(ward.studentId);
                        setChildrenModalOpen(false);
                        showToast(
                          t("dashboard.switchedWard", { name: ward.studentName }),
                        );
                      }}
                      style={[
                        styles.dropdownOption,
                        styles.sheetItem,
                        {
                          borderColor: tokens.cardBorder,
                          backgroundColor: isSelected
                            ? "rgba(104, 21, 245, 0.12)"
                            : "transparent",
                        },
                      ]}
                    >
                      <View style={styles.dropdownLeft}>
                        <LinearGradient
                          colors={tokens.navActiveColors}
                          style={styles.avatarSmall}
                        >
                          <Text style={styles.avatarSmallText}>
                            {getInitials(ward.studentName)}
                          </Text>
                        </LinearGradient>
                        <View>
                          <Text style={[styles.dropdownName, { color: tokens.textPrimary }]}>
                            {ward.studentName}
                          </Text>
                          <Text style={[styles.dropdownMeta, { color: tokens.textMuted }]}>
                            {ward.grade} • {ward.section}
                          </Text>
                        </View>
                      </View>
                      {isSelected ? (
                        <CheckCircle2
                          size={20}
                          color={mode === "dark" ? "#A78BFA" : "#6815F5"}
                        />
                      ) : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
        </Modal>
      ) : null}

      {/* Messages / Guardian Communications Modal */}
      {messagesOpen ? (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setMessagesOpen(false)}
        >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>
                {t("dashboard.messagesTitle")}
              </Text>
              <Pressable onPress={() => setMessagesOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={styles.sheetList}>
              {data.communications.length === 0 ? (
                <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                  {t("common.noData")}
                </Text>
              ) : (
                data.communications.map((comm) => (
                  <View
                    key={comm.id}
                    style={[styles.sheetItem, { borderColor: tokens.cardBorder }]}
                  >
                    <Text style={[styles.cardHeading, { color: tokens.textPrimary }]}>
                      {comm.subject || comm.title || t("dashboard.messagesTitle")}
                    </Text>
                    <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                      {comm.body || comm.message}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
        </Modal>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: 156 },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 46,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  topAppBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: SPACING.xs,
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  brandCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    justifyContent: "center",
  },
  brandText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  brandSubText: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 11,
  },
  topRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerActionCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(165, 43, 255, 0.42)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  redDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#EF4444",
    borderWidth: 1.5,
    borderColor: "#080B63",
  },
  welcomeRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  welcomeCopy: {
    flex: 1,
    paddingBottom: 4,
  },
  greetingLabel: {
    color: "rgba(255, 255, 255, 0.90)",
    fontSize: 14,
  },
  parentName: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 28,
  },
  parentRoleTag: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 13,
    marginTop: 2,
  },
  buildingWrap: {
    marginRight: -8,
    marginBottom: -8,
  },
  mainBody: {
    paddingHorizontal: SPACING.lg,
    marginTop: -28,
    gap: SPACING.md,
  },
  switcherSection: {
    zIndex: 20,
  },
  studentGlassCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#080B63",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 4,
  },
  studentRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  avatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  studentTextBox: { flex: 1 },
  studentName: { fontSize: 17, fontWeight: "800" },
  studentMeta: { fontSize: 13, marginTop: 2 },
  dropdownCard: {
    marginTop: 8,
    borderRadius: 18,
    borderWidth: 1,
    padding: 6,
    gap: 4,
  },
  dropdownOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  dropdownLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarSmallText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  dropdownName: { fontSize: 14, fontWeight: "700" },
  dropdownMeta: { fontSize: 12 },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  quickTileWrap: {
    width: "23.5%",
  },
  quickTile: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 74,
  },
  quickTileLabel: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  dashCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  dashCardRow: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  rowLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  attendanceIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "rgba(21, 53, 217, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardHeading: { fontSize: 15, fontWeight: "800" },
  cardSubText: { fontSize: 12, marginTop: 2 },
  presentBadge: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  presentBadgeText: { fontSize: 12, fontWeight: "700" },
  viewDetailsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  viewDetailsText: {
    color: "#1535D9",
    fontSize: 12,
    fontWeight: "700",
  },
  feesGrid: {
    flexDirection: "row",
    alignItems: "center",
  },
  feeMetricCol: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 4,
  },
  feeMetricDivider: {
    borderLeftWidth: 1,
  },
  feeMetricValue: { fontSize: 16, fontWeight: "800" },
  feeMetricLabel: { fontSize: 11, marginTop: 2 },
  eventCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    overflow: "hidden",
  },
  eventCurveSvg: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 140,
    height: "100%",
  },
  eventLeft: { flex: 1, gap: 4, zIndex: 2 },
  eventTitle: { fontSize: 17, fontWeight: "800", marginTop: 2 },
  eventEmptyText: { fontSize: 12.5, fontWeight: "500", lineHeight: 17, marginTop: 2 },
  eventDateRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  toastBanner: {
    position: "absolute",
    top: 54,
    left: 16,
    right: 16,
    backgroundColor: "#080B63",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(0, 217, 255, 0.45)",
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  toastText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600", flex: 1 },
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.55)",
    justifyContent: "flex-end",
    padding: SPACING.md,
  },
  sheetCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    maxHeight: "70%",
    gap: SPACING.md,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitle: { fontSize: 18, fontWeight: "800" },
  sheetList: { maxHeight: 340 },
  sheetItem: {
    borderBottomWidth: 1,
    paddingVertical: 10,
    gap: 4,
  },
  bentoRow: {
    flexDirection: "row",
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  bentoCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    minHeight: 88,
  },
  bentoCardStack: {
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "space-between",
    gap: 6,
  },
  bentoTextCol: { flex: 1, gap: 2 },
  bentoFeeHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  bentoTitle: { fontSize: 13, fontWeight: "800" },
  bentoSub: { fontSize: 11.5, fontWeight: "600" },
  bentoStatusTag: { fontSize: 11, fontWeight: "800" },
  bentoBigValue: {
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
});
