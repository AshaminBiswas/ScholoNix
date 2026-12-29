import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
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
  ArrowLeft,
  BarChart3,
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  Megaphone,
  Wallet,
  X,
} from "lucide-react-native";
import {
  BRAND_FONT_BOLD,
  BRAND_FONT_FAMILY,
  RADII,
  SPACING,
  getNotificationsThemeTokens,
  type MobileLocale,
  type MobileSchoolSummary,
  type PortalNotificationItem,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { NotificationsSkeleton } from "./skeleton";
import { USE_NATIVE_DRIVER, useSmoothFocusEntrance } from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

export type NotificationFilterCategory =
  | "all"
  | "academic"
  | "fees"
  | "events"
  | "other";

type NotificationCategory = Exclude<NotificationFilterCategory, "all">;
type NotificationIconKind = NotificationCategory | "results";
type DateGroupKey = "today" | "yesterday" | "earlier";

export interface NotificationsViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  school?: MobileSchoolSummary | null;
  baseUrl?: string | null;
  notifications: PortalNotificationItem[];
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => void;
  onBack: () => void;
  onMarkRead: (notificationId: string) => Promise<void> | void;
  isFocused?: boolean;
}

function classifyNotification(item: PortalNotificationItem): {
  category: NotificationCategory;
  iconKind: NotificationIconKind;
} {
  const cat = (item.category ?? "").toUpperCase();
  const hay = `${item.title} ${item.message}`.toLowerCase();

  if (
    cat.includes("FEE") ||
    cat.includes("FINANCE") ||
    cat.includes("PAYMENT") ||
    /\b(fee|fees|invoice|payment|receipt|due|dues|concession|tuition)\b/.test(hay) ||
    hay.includes("₹")
  ) {
    return { category: "fees", iconKind: "fees" };
  }

  if (
    cat.includes("EVENT") ||
    cat.includes("SPORT") ||
    /\b(event|events|sports|annual day|celebration|competition|ptm|meeting)\b/.test(hay)
  ) {
    return { category: "events", iconKind: "events" };
  }

  if (/\b(result|results|exam|exams|mark|marks|grade|report card)\b/.test(hay) || cat.includes("EXAM")) {
    return { category: "academic", iconKind: "results" };
  }

  if (
    cat.includes("ACADEMIC") ||
    cat.includes("HOMEWORK") ||
    cat.includes("ATTENDANCE") ||
    /\b(homework|assignment|timetable|class|attendance|study|syllabus|lesson)\b/.test(hay)
  ) {
    return { category: "academic", iconKind: "academic" };
  }

  return { category: "other", iconKind: "other" };
}

function resolveDateGroup(isoString: string): DateGroupKey {
  const dt = new Date(isoString);
  if (!Number.isFinite(dt.getTime())) return "earlier";

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const itemDayStart = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();

  if (itemDayStart >= todayStart) return "today";
  if (itemDayStart >= yesterdayStart) return "yesterday";
  return "earlier";
}

function formatNotifTime(
  isoString: string,
  group: DateGroupKey,
  locale: MobileLocale,
  yesterdayWord: string,
): string {
  const dt = new Date(isoString);
  if (!Number.isFinite(dt.getTime())) return "";
  const tag = locale === "hi" ? "hi-IN" : locale === "bn" ? "bn-IN" : locale === "ar" ? "ar-EG" : "en-US";
  const timeText = dt.toLocaleTimeString(tag, {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (group === "today") return timeText;
  if (group === "yesterday") return `${yesterdayWord}, ${timeText}`;
  const dateText = dt.toLocaleDateString(tag, {
    day: "2-digit",
    month: "short",
  });
  return `${dateText}, ${timeText}`;
}

export function NotificationsView({
  mode,
  locale,
  notifications,
  loading,
  refreshing,
  errorMessage,
  onRefresh,
  onBack,
  onMarkRead,
  isFocused = true,
}: NotificationsViewProps) {
  const { t } = useTranslation();
  const tokens = getNotificationsThemeTokens(mode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const listFadeAnim = useRef(new Animated.Value(1)).current;
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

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
  const [activeFilter, setActiveFilter] = useState<NotificationFilterCategory>("all");
  const [optimisticReadIds, setOptimisticReadIds] = useState<Record<string, boolean>>({});
  const [selectedItem, setSelectedItem] = useState<{
    item: PortalNotificationItem;
    timeLabel: string;
    iconKind: NotificationIconKind;
  } | null>(null);

  useHardwareBack(() => {
    if (selectedItem) {
      setSelectedItem(null);
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  const filters: Array<{ key: NotificationFilterCategory; label: string }> = [
    { key: "all", label: t("notifications.filterAll") },
    { key: "academic", label: t("notifications.filterAcademic") },
    { key: "fees", label: t("notifications.filterFees") },
    { key: "events", label: t("notifications.filterEvents") },
    { key: "other", label: t("notifications.filterOther") },
  ];

  const enriched = useMemo(() => {
    const sorted = [...notifications].sort((a, b) => {
      const ta = new Date(a.createdAt).getTime() || 0;
      const tb = new Date(b.createdAt).getTime() || 0;
      return tb - ta;
    });

    return sorted.map((item) => {
      const { category, iconKind } = classifyNotification(item);
      const group = resolveDateGroup(item.createdAt);
      const isRead = Boolean(item.read || item.isRead || optimisticReadIds[item.id]);
      const timeLabel = formatNotifTime(
        item.createdAt,
        group,
        locale,
        t("notifications.yesterday"),
      );
      return {
        item,
        category,
        iconKind,
        group,
        isRead,
        timeLabel,
      };
    });
  }, [locale, notifications, optimisticReadIds, t]);

  const filtered = useMemo(
    () =>
      activeFilter === "all"
        ? enriched
        : enriched.filter((entry) => entry.category === activeFilter),
    [activeFilter, enriched],
  );

  const rawSections: Array<{
    key: DateGroupKey;
    title: string;
    items: typeof filtered;
  }> = [
    {
      key: "today",
      title: t("notifications.today"),
      items: filtered.filter((x) => x.group === "today"),
    },
    {
      key: "yesterday",
      title: t("notifications.yesterday"),
      items: filtered.filter((x) => x.group === "yesterday"),
    },
    {
      key: "earlier",
      title: t("notifications.earlier"),
      items: filtered.filter((x) => x.group === "earlier"),
    },
  ];
  const sections = rawSections.filter((sec) => sec.items.length > 0);

  const renderCategoryIcon = (kind: NotificationIconKind, color: string) => {
    if (kind === "fees") return <Wallet size={22} color={color} />;
    if (kind === "events") return <Calendar size={22} color={color} />;
    if (kind === "results") return <BarChart3 size={22} color={color} />;
    if (kind === "academic") return <BookOpen size={22} color={color} />;
    return <Megaphone size={22} color={color} />;
  };

  const handleSelectFilter = (next: NotificationFilterCategory) => {
    if (next === activeFilter) return;
    animateLayout();
    setActiveFilter(next);
    listFadeAnim.setValue(0.45);
    Animated.timing(listFadeAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const handleOpenCard = (entry: (typeof filtered)[number]) => {
    if (!entry.isRead) {
      animateLayout();
      const targetId = entry.item.id;
      setOptimisticReadIds((prev) => ({ ...prev, [targetId]: true }));
      void Promise.resolve(onMarkRead(targetId)).catch(() => {
        setOptimisticReadIds((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      });
    }
    setSelectedItem({
      item: entry.item,
      timeLabel: entry.timeLabel,
      iconKind: entry.iconKind,
    });
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={tokens.canvasGradient}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Full-Width Purple-Blue Cosmic Header */}
      <LinearGradient
        colors={tokens.headerGradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.headerContainer}
      >
        <Svg
          viewBox="0 0 390 175"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Defs>
            <SvgLinearGradient id="notifHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#00D9FF" stopOpacity={0.72} />
              <Stop offset="50%" stopColor="#E83CFF" stopOpacity={0.88} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.85} />
            </SvgLinearGradient>
          </Defs>
          <Path
            d="M0 156 C 110 152, 200 132, 265 92 C 315 62, 355 62, 390 78 L 390 175 L 0 175 Z"
            fill="#6815F5"
            fillOpacity={0.24}
          />
          <Path
            d="M0 156 C 110 152, 200 132, 265 92 C 315 62, 355 62, 390 78"
            fill="none"
            stroke="url(#notifHdrWave)"
            strokeWidth={1.8}
          />
        </Svg>

        <SafeAreaView edges={["top"]}>
          <View style={styles.topAppBar}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t("notifications.backToDashboard")}
              hitSlop={10}
              style={({ pressed }) => [
                styles.backBtn,
                { opacity: pressed ? 0.78 : 1 },
                webNoOutline,
              ]}
            >
              <ArrowLeft size={21} color="#FFFFFF" />
            </Pressable>

            <View style={styles.spacerRight} />
          </View>

          <View style={styles.titleRow}>
            <View style={styles.bellBadgeBg}>
              <Bell size={19} color="#FFFFFF" />
            </View>
            <Text style={styles.pageTitle}>{t("notifications.title")}</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>

      {/* Overlapping Segmented Category Filter Bar */}
      <Animated.View style={[styles.filterOuter, focusEntrance]}>
        <View
          style={[
            styles.filterGlass,
            {
              backgroundColor: tokens.filterGlassBg,
              borderColor: tokens.filterGlassBorder,
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScrollContent}
          >
            {filters.map((f) => {
              const selected = activeFilter === f.key;
              if (selected) {
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => handleSelectFilter(f.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: true }}
                    style={webNoOutline}
                  >
                    <LinearGradient
                      colors={tokens.filterActiveGradient}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.filterTabActive}
                    >
                      <Text style={styles.filterTabActiveText}>{f.label}</Text>
                    </LinearGradient>
                  </Pressable>
                );
              }
              return (
                <Pressable
                  key={f.key}
                  onPress={() => handleSelectFilter(f.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: false }}
                  style={({ pressed }) => [
                    styles.filterTabInactive,
                    { opacity: pressed ? 0.75 : 1 },
                    webNoOutline,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterTabInactiveText,
                      { color: tokens.filterInactiveText },
                    ]}
                  >
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Animated.View>

      {/* Scrollable Date-Grouped Notifications List */}
      <ScrollView
        ref={scrollRef}
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={tokens.modalAccentText}
            />
          ) : undefined
        }
      >
        {loading && notifications.length === 0 ? (
          <NotificationsSkeleton mode={mode} />
        ) : null}

        {errorMessage ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: tokens.cardUnreadBg,
                borderColor: tokens.cardUnreadBorder,
              },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
              {errorMessage}
            </Text>
            {onRefresh ? (
              <Pressable onPress={onRefresh} style={styles.retryLink}>
                <Text style={[styles.retryText, { color: tokens.modalAccentText }]}>
                  {t("common.retry")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {!loading && sections.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: tokens.cardUnreadBg,
                borderColor: tokens.cardUnreadBorder,
              },
            ]}
          >
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: tokens.iconBoxes.events.bg },
              ]}
            >
              <BellOff size={24} color={tokens.iconBoxes.events.fg} />
            </View>
            <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
              {t("notifications.emptyTitle")}
            </Text>
            <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
              {t("notifications.emptyBody")}
            </Text>
          </View>
        ) : (
          <Animated.View style={[styles.listFadeWrap, { opacity: listFadeAnim }]}>
            {sections.map((section) => (
              <View key={section.key} style={styles.sectionBlock}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {section.title}
                </Text>

                {section.items.map((entry) => {
                  const iconBox = tokens.iconBoxes[entry.iconKind];
                  return (
                    <Pressable
                      key={entry.item.id}
                      onPress={() => handleOpenCard(entry)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.notifCard,
                        {
                          backgroundColor: entry.isRead
                            ? tokens.cardReadBg
                            : tokens.cardUnreadBg,
                          borderColor: entry.isRead
                            ? tokens.cardReadBorder
                            : tokens.cardUnreadBorder,
                          opacity: pressed ? 0.9 : 1,
                        },
                        webNoOutline,
                      ]}
                    >
                      <View
                        style={[
                          styles.iconBox,
                          { backgroundColor: iconBox.bg },
                        ]}
                      >
                        {renderCategoryIcon(entry.iconKind, iconBox.fg)}
                      </View>

                      <View style={styles.cardBodyCol}>
                        <View style={styles.cardTopLine}>
                          <Text
                            style={[styles.cardTitle, { color: tokens.textPrimary }]}
                            numberOfLines={2}
                          >
                            {entry.item.title}
                          </Text>
                          <Text
                            style={[styles.cardTime, { color: tokens.textMuted }]}
                            numberOfLines={1}
                          >
                            {entry.timeLabel}
                          </Text>
                        </View>

                        <View style={styles.cardBottomLine}>
                          <Text
                            style={[styles.cardDesc, { color: tokens.textMuted }]}
                            numberOfLines={2}
                          >
                            {entry.item.message}
                          </Text>
                          {!entry.isRead ? (
                            <View
                              accessibilityLabel={t("notifications.unreadLabel")}
                              style={[
                                styles.unreadDot,
                                { backgroundColor: tokens.unreadDot },
                              ]}
                            />
                          ) : null}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </Animated.View>
        )}
      </ScrollView>

      {/* Notification Detail Modal */}
      <Modal
        visible={Boolean(selectedItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedItem(null)}
      >
        <Pressable
          onPress={() => setSelectedItem(null)}
          style={styles.detailOverlay}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.detailCard,
              {
                backgroundColor: tokens.cardUnreadBg,
                borderColor: tokens.cardUnreadBorder,
              },
            ]}
          >
            {selectedItem ? (
              <>
                <View style={styles.detailHeader}>
                  <View style={styles.detailTitleWrap}>
                    <Text
                      style={[
                        styles.detailTime,
                        { color: tokens.modalAccentText },
                      ]}
                    >
                      {selectedItem.timeLabel}
                    </Text>
                    <Text
                      style={[
                        styles.detailTitle,
                        { color: tokens.textPrimary },
                      ]}
                    >
                      {selectedItem.item.title}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => setSelectedItem(null)}
                    accessibilityRole="button"
                    accessibilityLabel={t("notifications.closeDetail")}
                    hitSlop={8}
                    style={[styles.detailCloseBtn, webNoOutline]}
                  >
                    <X size={20} color={tokens.textPrimary} />
                  </Pressable>
                </View>

                <Text style={[styles.detailDesc, { color: tokens.textMuted }]}>
                  {selectedItem.item.message}
                </Text>

                <View style={styles.detailFooter}>
                  <Pressable onPress={() => setSelectedItem(null)} style={webNoOutline}>
                    <LinearGradient
                      colors={tokens.filterActiveGradient}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.detailDoneBtn}
                    >
                      <Text style={styles.detailDoneText}>
                        {t("notifications.done")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 42,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  topAppBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  spacerRight: { width: 36 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bellBadgeBg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(165, 43, 255, 0.45)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.32)",
    alignItems: "center",
    justifyContent: "center",
  },
  pageTitle: {
    fontFamily: BRAND_FONT_BOLD,
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  filterOuter: {
    paddingHorizontal: SPACING.lg,
    marginTop: -22,
    zIndex: 10,
  },
  filterGlass: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 5,
    shadowColor: "#080B63",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 6,
  },
  filterScrollContent: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  filterTabActive: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  filterTabActiveText: {
    fontFamily: BRAND_FONT_BOLD,
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  filterTabInactive: {
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  filterTabInactiveText: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
    fontWeight: "500",
  },
  scrollArea: { flex: 1 },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 36,
    gap: SPACING.lg,
  },
  listFadeWrap: {
    gap: SPACING.lg,
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: "center",
  },
  sectionBlock: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 18,
    fontWeight: "800",
    paddingHorizontal: 2,
  },
  notifCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardBodyCol: {
    flex: 1,
    gap: 3,
  },
  cardTopLine: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 15,
    fontWeight: "800",
    flex: 1,
  },
  cardTime: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 11,
    fontWeight: "500",
  },
  cardBottomLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardDesc: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 13.5,
    lineHeight: 19,
    flex: 1,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    flexShrink: 0,
  },
  emptyCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xxl,
    alignItems: "center",
    gap: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 14,
    textAlign: "center",
  },
  retryLink: { marginTop: 6 },
  retryText: { fontSize: 14, fontWeight: "700" },
  detailOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.lg,
  },
  detailCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 28,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: 12,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  detailTitleWrap: { flex: 1 },
  detailTime: {
    fontSize: 12,
    fontWeight: "600",
  },
  detailTitle: {
    fontSize: 21,
    fontWeight: "800",
    marginTop: 2,
  },
  detailCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  detailDesc: {
    fontSize: 14,
    lineHeight: 21,
  },
  detailFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingTop: 6,
  },
  detailDoneBtn: {
    borderRadius: RADII.pill,
    paddingHorizontal: 20,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  detailDoneText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
