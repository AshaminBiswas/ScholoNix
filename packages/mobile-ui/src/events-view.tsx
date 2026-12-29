import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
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
  ArrowRight,
  Bell,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Filter,
  FlaskConical,
  History,
  MapPin,
  Megaphone,
  Menu,
  Palette,
  PlayCircle,
  Search,
  Share2,
  Sparkles,
  Star,
  Trophy,
  Users,
  X,
  XCircle,
} from "lucide-react-native";
import {
  getEventsThemeTokens,
  RADII,
  SPACING,
  type EventDateBlockPalette,
  type EventsThemeTokens,
  type MobileLocale,
  type PortalEventItem,
  type PortalEventLiveUpdateItem,
  type PortalStudentSummary,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { HeaderSchoolBuildingSvg } from "./cosmic-artwork";
import { EventsSkeleton } from "./skeleton";
import { StudentAvatar } from "./student-avatar";
import {
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

export type EventsTabKey = "all" | "upcoming" | "ongoing" | "past";
type NormalizedEventStatus = "UPCOMING" | "ONGOING" | "COMPLETED" | "POSTPONED" | "CANCELLED";

export interface EventsWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface EventsViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  guardianName: string;
  roleLabel: string;
  unreadCount?: number;
  selectedChild: PortalStudentSummary | null;
  childrenList?: EventsWardOption[];
  selectedChildId?: string | null;
  events: PortalEventItem[];
  liveUpdates?: PortalEventLiveUpdateItem[];
  participationCount?: number;
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => void;
  onSelectChild?: (studentId: string) => void;
  onAddToCalendar?: (event: PortalEventItem) => Promise<void> | void;
  onOpenNotifications?: () => void;
  onOpenMenu?: () => void;
  onBack: () => void;
  isFocused?: boolean;
}

interface NormalizedEventCard {
  id: string;
  raw: PortalEventItem;
  title: string;
  category: string;
  monthLabel: string;
  dayLabel: string;
  weekdayLabel: string;
  dateFull: string;
  timeLabel: string;
  venue: string;
  description: string;
  organizerName: string | null;
  classScope: string | null;
  status: NormalizedEventStatus;
  tabGroup: "upcoming" | "ongoing" | "past";
  monthKey: string;
  isThisMonth: boolean;
  isNextMonth: boolean;
  isToday: boolean;
  isFeatured: boolean;
  blockKey: keyof EventsThemeTokens["dateBlocks"];
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();
}

function resolveGreetingKey(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "dashboard.goodMorning";
  if (hour < 17) return "dashboard.goodAfternoon";
  return "dashboard.goodEvening";
}

function resolveLocaleTag(locale: MobileLocale): string {
  if (locale === "hi") return "hi-IN";
  if (locale === "bn") return "bn-IN";
  if (locale === "ar") return "ar-EG";
  return "en-GB";
}

function normalizeCategory(rawType: string, rawCategory?: string | null): string {
  const hay = `${rawCategory || ""} ${rawType || ""}`.toLowerCase();
  if (hay.includes("sport") || hay.includes("athlet") || hay.includes("game")) return "Sports";
  if (hay.includes("cultur") || hay.includes("art") || hay.includes("music")) return "Cultural";
  if (hay.includes("celebr") || hay.includes("fest") || hay.includes("annual")) return "Celebration";
  if (hay.includes("ptm") || hay.includes("meet")) return "Meeting";
  if (hay.includes("acad") || hay.includes("sci") || hay.includes("exam") || hay.includes("workshop")) {
    return "Academic";
  }
  return "Other Activities";
}

function normalizeStatus(
  rawStatus: string | null | undefined,
  startIso: string,
  endIso: string | null | undefined,
): NormalizedEventStatus {
  const up = (rawStatus || "").trim().toUpperCase();
  if (up === "ONGOING" || up === "IN_PROGRESS" || up === "LIVE") return "ONGOING";
  if (up === "COMPLETED" || up === "PAST" || up === "ENDED") return "COMPLETED";
  if (up === "CANCELLED") return "CANCELLED";
  if (up === "POSTPONED") return "POSTPONED";
  if (up === "UPCOMING" || up === "PLANNED") {
    // Also auto-classify dates relative to today if explicitly in range
    const todayIso = new Date().toISOString().slice(0, 10);
    const startDay = startIso.slice(0, 10);
    const endDay = (endIso || startIso).slice(0, 10);
    if (startDay <= todayIso && endDay >= todayIso) return "ONGOING";
    if (endDay < todayIso) return "COMPLETED";
    return "UPCOMING";
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  const startDay = startIso.slice(0, 10);
  const endDay = (endIso || startIso).slice(0, 10);
  if (endDay < todayIso) return "COMPLETED";
  if (startDay <= todayIso && endDay >= todayIso) return "ONGOING";
  return "UPCOMING";
}

function renderCategoryIcon(category: string, color: string, size = 20) {
  switch (category) {
    case "Sports":
      return <Trophy size={size} color={color} />;
    case "Academic":
      return <FlaskConical size={size} color={color} />;
    case "Cultural":
      return <Palette size={size} color={color} />;
    case "Celebration":
      return <Sparkles size={size} color={color} />;
    case "Meeting":
      return <Users size={size} color={color} />;
    default:
      return <Calendar size={size} color={color} />;
  }
}

function resolveHeroGradient(category: string, tokens: EventsThemeTokens): readonly [string, string, string] {
  if (category === "Sports") return ["#101B9B", "#4310C8", "#A52BFF"];
  if (category === "Academic") return ["#0B4F8A", "#1535D9", "#6815F5"];
  if (category === "Celebration") return ["#4310C8", "#A52BFF", "#D83BFF"];
  return tokens.featuredScrim;
}

export function EventsView({
  mode,
  locale,
  guardianName,
  roleLabel,
  unreadCount = 0,
  selectedChild,
  childrenList = [],
  selectedChildId,
  events,
  liveUpdates = [],
  participationCount = 0,
  loading = false,
  refreshing = false,
  errorMessage,
  onRefresh,
  onSelectChild,
  onAddToCalendar,
  onOpenNotifications,
  onOpenMenu,
  onBack,
  isFocused = true,
}: EventsViewProps) {
  const { t } = useTranslation();
  const tokens = getEventsThemeTokens(mode);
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

  const [activeTab, setActiveTab] = useState<EventsTabKey>("all");
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);
  const [monthFilter, setMonthFilter] = useState<"all" | "this" | "next">("all");
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [updatesModalOpen, setUpdatesModalOpen] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [draftSearch, setDraftSearch] = useState("");
  const [draftCat, setDraftCat] = useState("All");
  const [draftStatus, setDraftStatus] = useState("All");

  const [slideIndex, setSlideIndex] = useState(0);
  const [rsvpIds, setRsvpIds] = useState<Record<string, boolean>>({});
  const [toastText, setToastText] = useState<string | null>(null);

  const tabTransition = useSmoothKeyTransition(activeTab, 8);
  const bannerTransition = useSmoothKeyTransition(slideIndex, 4);

  // Live pulse dot animation for "Ongoing Now"
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  useEffect(() => {
    if (!toastText) return;
    const timer = setTimeout(() => setToastText(null), 2400);
    return () => clearTimeout(timer);
  }, [toastText]);

  useHardwareBack(() => {
    if (updatesModalOpen) {
      setUpdatesModalOpen(false);
      return true;
    }
    if (detailEventId) {
      setDetailEventId(null);
      return true;
    }
    if (filterSheetOpen) {
      setFilterSheetOpen(false);
      return true;
    }
    if (monthMenuOpen) {
      setMonthMenuOpen(false);
      return true;
    }
    if (catDropdownOpen) {
      setCatDropdownOpen(false);
      return true;
    }
    if (studentDropdownOpen) {
      setStudentDropdownOpen(false);
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  const activeWardId =
    selectedChildId || selectedChild?.id || childrenList[0]?.studentId;
  const wardDisplayName =
    selectedChild?.studentName ||
    childrenList.find((w) => w.studentId === activeWardId)?.studentName ||
    "—";
  const wardMeta = selectedChild
    ? `${selectedChild.currentGrade} • ${selectedChild.currentSection}`
    : (() => {
        const match = childrenList.find((w) => w.studentId === activeWardId);
        return match ? `${match.grade} • ${match.section}` : "";
      })();

  const now = useMemo(() => new Date(), []);
  const thisMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const nextMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const nextMonthKey = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, "0")}`;
  const todayIso = now.toISOString().slice(0, 10);

  const normalizedEvents: NormalizedEventCard[] = useMemo(() => {
    const loc = resolveLocaleTag(locale);
    return events.map((ev, idx) => {
      const startDay = ev.startDate.slice(0, 10);
      const endDay = (ev.endDate || ev.startDate).slice(0, 10);
      const status = normalizeStatus(ev.status, startDay, endDay);
      const category = normalizeCategory(ev.eventType, ev.categoryName);
      const dt = new Date(`${startDay}T00:00:00Z`);

      let monthLabel = startDay.slice(5, 7);
      let dayLabel = startDay.slice(8, 10);
      let weekdayLabel = "";
      let dateFull = startDay;

      if (!Number.isNaN(dt.getTime())) {
        try {
          monthLabel = new Intl.DateTimeFormat(loc, { month: "short", timeZone: "UTC" })
            .format(dt)
            .toUpperCase();
          dayLabel =
            endDay !== startDay
              ? `${startDay.slice(8, 10)}–${endDay.slice(8, 10)}`
              : startDay.slice(8, 10);
          weekdayLabel = new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: "UTC" }).format(
            dt,
          );
          const fullStart = new Intl.DateTimeFormat(loc, {
            day: "2-digit",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          }).format(dt);
          dateFull = endDay !== startDay ? `${fullStart} – ${endDay.slice(8, 10)}` : fullStart;
        } catch {
          // fallback defaults
        }
      }

      const timeLabel =
        ev.startTime && ev.endTime
          ? `${ev.startTime} – ${ev.endTime}`
          : ev.startTime
            ? ev.startTime
            : "All Day";
      const monthKey = startDay.slice(0, 7);

      const blockOrder: Array<keyof EventsThemeTokens["dateBlocks"]> =
        status === "ONGOING"
          ? ["green", "cyan", "purple", "pink"]
          : ["purple", "cyan", "pink", "green"];

      return {
        id: ev.id,
        raw: ev,
        title: ev.title,
        category,
        monthLabel,
        dayLabel,
        weekdayLabel,
        dateFull,
        timeLabel,
        venue: ev.venue || "School Campus",
        description: ev.description || `${category} school event at ${ev.venue || "School Campus"}.`,
        organizerName: ev.organizerName ?? null,
        classScope: ev.classScope ?? null,
        status,
        tabGroup:
          status === "ONGOING"
            ? "ongoing"
            : status === "COMPLETED" || status === "CANCELLED"
              ? "past"
              : "upcoming",
        monthKey,
        isThisMonth: monthKey === thisMonthKey,
        isNextMonth: monthKey === nextMonthKey,
        isToday: startDay <= todayIso && endDay >= todayIso,
        isFeatured: Boolean(ev.isFeatured),
        blockKey: blockOrder[idx % blockOrder.length] ?? "purple",
      };
    });
  }, [events, locale, nextMonthKey, thisMonthKey, todayIso]);

  const upcomingEvents = useMemo(
    () => normalizedEvents.filter((e) => e.tabGroup === "upcoming"),
    [normalizedEvents],
  );
  const ongoingEvents = useMemo(
    () => normalizedEvents.filter((e) => e.tabGroup === "ongoing"),
    [normalizedEvents],
  );

  const summaryStats = useMemo(() => {
    const thisMonthCount = upcomingEvents.filter((e) => e.isThisMonth).length;
    const nextMonthCount = upcomingEvents.filter((e) => e.isNextMonth).length;
    const todayOngoingCount = ongoingEvents.filter((e) => e.isToday).length;
    return {
      upcomingTotal: upcomingEvents.length,
      thisMonthCount,
      nextMonthCount,
      ongoingTotal: ongoingEvents.length,
      todayOngoingCount,
      participation: Math.max(participationCount, Object.values(rsvpIds).filter(Boolean).length),
    };
  }, [ongoingEvents, participationCount, rsvpIds, upcomingEvents]);

  const featuredPool = useMemo(() => {
    if (activeTab === "ongoing" && ongoingEvents.length > 0) return ongoingEvents;
    if (activeTab === "upcoming" && upcomingEvents.length > 0) return upcomingEvents;
    const starred = normalizedEvents.filter((e) => e.isFeatured);
    if (starred.length > 0) return starred;
    if (ongoingEvents.length > 0) return ongoingEvents;
    if (upcomingEvents.length > 0) return upcomingEvents;
    return normalizedEvents;
  }, [activeTab, normalizedEvents, ongoingEvents, upcomingEvents]);

  const activeFeatured =
    featuredPool.length > 0 ? featuredPool[slideIndex % featuredPool.length] : null;

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedEvents.filter((ev) => {
      if (activeTab !== "all" && ev.tabGroup !== activeTab) return false;
      if (activeTab === "upcoming") {
        if (monthFilter === "this" && !ev.isThisMonth) return false;
        if (monthFilter === "next" && !ev.isNextMonth) return false;
      }
      if (categoryFilter !== "All" && ev.category !== categoryFilter) return false;
      if (statusFilter !== "All" && ev.status !== statusFilter) return false;
      if (
        q &&
        !ev.title.toLowerCase().includes(q) &&
        !ev.category.toLowerCase().includes(q) &&
        !ev.venue.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeTab, categoryFilter, monthFilter, normalizedEvents, searchQuery, statusFilter]);

  const activeDetailEvent = detailEventId
    ? normalizedEvents.find((e) => e.id === detailEventId) ?? null
    : null;

  const switchTab = (tab: EventsTabKey) => {
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setActiveTab(tab);
    setSlideIndex(0);
  };

  const resetAllFilters = () => {
    setSearchQuery("");
    setCategoryFilter("All");
    setStatusFilter("All");
    setMonthFilter("all");
    setDraftSearch("");
    setDraftCat("All");
    setDraftStatus("All");
    setFilterSheetOpen(false);
  };

  const renderStatusPill = (status: NormalizedEventStatus) => {
    if (status === "ONGOING") {
      return (
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tokens.pillOngoing.bg, borderColor: tokens.pillOngoing.border },
          ]}
        >
          <PlayCircle size={11} color={tokens.pillOngoing.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillOngoing.fg }]}>
            {t("events.statusOngoing")}
          </Text>
        </View>
      );
    }
    if (status === "COMPLETED") {
      return (
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tokens.pillCompleted.bg, borderColor: tokens.pillCompleted.border },
          ]}
        >
          <CheckCircle2 size={11} color={tokens.pillCompleted.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillCompleted.fg }]}>
            {t("events.statusCompleted")}
          </Text>
        </View>
      );
    }
    if (status === "CANCELLED") {
      return (
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tokens.pillCancelled.bg, borderColor: tokens.pillCancelled.border },
          ]}
        >
          <XCircle size={11} color={tokens.pillCancelled.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillCancelled.fg }]}>
            {t("events.statusCancelled")}
          </Text>
        </View>
      );
    }
    if (status === "POSTPONED") {
      return (
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tokens.pillPostponed.bg, borderColor: tokens.pillPostponed.border },
          ]}
        >
          <Clock size={11} color={tokens.pillPostponed.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillPostponed.fg }]}>
            {t("events.statusPostponed")}
          </Text>
        </View>
      );
    }
    return (
      <View
        style={[
          styles.statusPill,
          { backgroundColor: tokens.pillUpcoming.bg, borderColor: tokens.pillUpcoming.border },
        ]}
      >
        <Calendar size={11} color={tokens.pillUpcoming.fg} />
        <Text style={[styles.statusPillText, { color: tokens.pillUpcoming.fg }]}>
          {t("events.statusUpcoming")}
        </Text>
      </View>
    );
  };

  const tabs: Array<{
    key: EventsTabKey;
    label: string;
    flex: number;
    renderIcon: (color: string) => React.ReactNode;
  }> = [
    {
      key: "all",
      label: t("events.allTab"),
      flex: 1.15,
      renderIcon: (c) => <Calendar size={13} color={c} />,
    },
    {
      key: "upcoming",
      label: t("events.upcomingTab"),
      flex: 1.05,
      renderIcon: (c) => <Clock size={13} color={c} />,
    },
    {
      key: "ongoing",
      label: t("events.ongoingTab"),
      flex: 1,
      renderIcon: (c) => <PlayCircle size={13} color={c} />,
    },
    {
      key: "past",
      label: t("events.pastTab"),
      flex: 0.85,
      renderIcon: (c) => <History size={13} color={c} />,
    },
  ];

  const sectionHeadingText =
    activeTab === "all"
      ? t("events.allEventsHeading", { count: filteredEvents.length })
      : activeTab === "upcoming"
        ? t("events.upcomingHeading", { count: filteredEvents.length })
        : activeTab === "ongoing"
          ? t("events.ongoingHeading", { count: filteredEvents.length })
          : t("events.pastHeading", { count: filteredEvents.length });

  const monthFilterLabel =
    monthFilter === "this"
      ? t("events.thisMonth")
      : monthFilter === "next"
        ? t("events.nextMonth")
        : t("events.allMonths");

  const pad2 = (n: number) => String(n).padStart(2, "0");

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
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={tokens.textAccent}
            />
          ) : undefined
        }
      >
        {/* Top Purple-Blue Gradient Header (Dashboard Shell) */}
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
              <SvgLinearGradient id="evHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#00CFFF" stopOpacity={0.72} />
                <Stop offset="50%" stopColor="#D83BFF" stopOpacity={0.88} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.85} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105 L 390 220 L 0 220 Z"
              fill="#813BFF"
              fillOpacity={0.22}
            />
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105"
              fill="none"
              stroke="url(#evHdrWave)"
              strokeWidth={1.8}
            />
          </Svg>

          <SafeAreaView edges={["top"]}>
            <View style={styles.topAppBar}>
              <Pressable
                onPress={onOpenMenu ?? onBack}
                accessibilityRole="button"
                accessibilityLabel={t("dashboard.openMenu")}
                hitSlop={10}
                style={styles.menuBtn}
              >
                <Menu size={24} color="#FFFFFF" />
              </Pressable>

              {onOpenNotifications ? (
                <Pressable
                  onPress={onOpenNotifications}
                  accessibilityRole="button"
                  accessibilityLabel={t("dashboard.notifications")}
                  style={styles.bellBtn}
                >
                  <Bell size={19} color="#FFFFFF" />
                  {unreadCount > 0 ? <View style={styles.bellDot} /> : null}
                </Pressable>
              ) : (
                <View style={styles.headerSpacer} />
              )}
            </View>

            <View style={styles.welcomeRow}>
              <View style={styles.welcomeCopy}>
                <Text style={styles.greetingLabel}>{t(resolveGreetingKey())}</Text>
                <Text style={styles.guardianName} numberOfLines={2}>
                  {guardianName}
                </Text>
                <Text style={styles.roleTag}>{roleLabel}</Text>
              </View>

              <View style={styles.buildingWrap} pointerEvents="none">
                <HeaderSchoolBuildingSvg />
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Main Events Content */}
        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {/* Title Row */}
          <View style={styles.titleRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t("notifications.backToDashboard")}
              hitSlop={10}
              style={styles.inlineBackBtn}
            >
              <ArrowLeft size={21} color={tokens.textPrimary} />
            </Pressable>
            <View style={styles.titleCopy}>
              <View style={styles.titleIconRow}>
                <Calendar size={20} color="#6815F5" />
                <Text style={[styles.pageTitle, { color: tokens.textPrimary }]}>
                  {t("events.title")}
                </Text>
              </View>
              <Text style={[styles.pageSub, { color: tokens.textMuted }]}>
                {t("events.subtitle")}
              </Text>
            </View>
          </View>

          {/* Student Profile Selector */}
          <View style={styles.switcherWrap}>
            <Pressable
              onPress={() => {
                if (childrenList.length > 0 && onSelectChild) {
                  if (Platform.OS !== "web") {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  }
                  setStudentDropdownOpen((prev) => !prev);
                }
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: studentDropdownOpen }}
              style={[
                styles.studentGlassCard,
                {
                  backgroundColor: tokens.glassCardBg,
                  borderColor: tokens.glassCardBorder,
                },
              ]}
            >
              <View style={styles.studentLeft}>
                <StudentAvatar
                  photoUrl={selectedChild?.photoUrl}
                  name={wardDisplayName}
                  size={46}
                  gradientColors={tokens.activeTabGradient}
                  imageStyle={styles.avatarImg}
                  fallbackStyle={styles.avatarFallback}
                  initialsStyle={styles.avatarInitials}
                />

                <View style={styles.studentInfoCol}>
                  <Text
                    style={[styles.studentName, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {wardDisplayName}
                  </Text>
                  {wardMeta ? (
                    <Text
                      style={[styles.studentMeta, { color: tokens.textMuted }]}
                      numberOfLines={1}
                    >
                      {wardMeta}
                    </Text>
                  ) : null}
                </View>
              </View>

              {childrenList.length > 0 && onSelectChild ? (
                <ChevronDown
                  size={22}
                  color={tokens.textPrimary}
                  style={{
                    transform: [{ rotate: studentDropdownOpen ? "180deg" : "0deg" }],
                  }}
                />
              ) : null}
            </Pressable>

            {studentDropdownOpen && onSelectChild ? (
              <View
                style={[
                  styles.dropdownCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                {childrenList.map((ward) => {
                  const isSel = ward.studentId === activeWardId;
                  return (
                    <Pressable
                      key={ward.studentId}
                      onPress={() => {
                        onSelectChild(ward.studentId);
                        setStudentDropdownOpen(false);
                        setDetailEventId(null);
                      }}
                      style={[
                        styles.dropdownItem,
                        {
                          backgroundColor: isSel
                            ? "rgba(104, 21, 245, 0.12)"
                            : "transparent",
                        },
                      ]}
                    >
                      <View style={styles.dropdownLeft}>
                        <LinearGradient
                          colors={tokens.activeTabGradient}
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
                          <Text style={[styles.dropdownMeta, { color: tokens.textAccent }]}>
                            {ward.grade} • {ward.section}
                          </Text>
                        </View>
                      </View>
                      {isSel ? <CheckCircle2 size={20} color="#6815F5" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {loading ? (
            <EventsSkeleton mode={mode} />
          ) : (
            <>
              {errorMessage ? (
                <View
                  style={[
                    styles.dashCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {errorMessage}
                  </Text>
                </View>
              ) : null}

              {/* 4 Event Status Tabs */}
              <View style={styles.tabsRow} accessibilityRole="tablist">
                {tabs.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <Pressable
                      key={tab.key}
                      onPress={() => switchTab(tab.key)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={{ flex: tab.flex }}
                    >
                      {active ? (
                        <LinearGradient
                          colors={tokens.activeTabGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.tabActivePill}
                        >
                          {tab.renderIcon("#FFFFFF")}
                          <Text style={styles.tabActiveText} numberOfLines={1}>
                            {tab.label}
                          </Text>
                        </LinearGradient>
                      ) : (
                        <View
                          style={[
                            styles.tabInactivePill,
                            {
                              backgroundColor: tokens.cardBg,
                              borderColor: tokens.cardBorder,
                            },
                          ]}
                        >
                          {tab.renderIcon("#6815F5")}
                          <Text
                            style={[styles.tabInactiveText, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {tab.label}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>

              {/* Animated Active Tab Body */}
              <Animated.View style={[styles.tabStack, tabTransition]}>
                {/* 3 Summary Cards on Upcoming / Ongoing tabs */}
                {activeTab === "upcoming" ? (
                  <View style={styles.threeGrid}>
                    <LinearGradient
                      colors={tokens.sumPurple.gradient}
                      style={[styles.summaryTile, { borderColor: tokens.sumPurple.border }]}
                    >
                      <View style={styles.sumValRow}>
                        <CalendarCheck size={19} color={tokens.sumPurple.icon} />
                        <Text style={[styles.sumNum, { color: tokens.sumPurple.num }]}>
                          {pad2(summaryStats.upcomingTotal)}
                        </Text>
                      </View>
                      <Text style={[styles.sumLbl, { color: tokens.textPrimary }]}>
                        {t("events.upcomingCountLabel")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumCyan.gradient}
                      style={[styles.summaryTile, { borderColor: tokens.sumCyan.border }]}
                    >
                      <View style={styles.sumValRow}>
                        <Calendar size={19} color={tokens.sumCyan.icon} />
                        <Text style={[styles.sumNum, { color: tokens.sumCyan.num }]}>
                          {pad2(summaryStats.thisMonthCount)}
                        </Text>
                      </View>
                      <Text style={[styles.sumLbl, { color: tokens.textPrimary }]}>
                        {t("events.thisMonthLabel")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumPeach.gradient}
                      style={[styles.summaryTile, { borderColor: tokens.sumPeach.border }]}
                    >
                      <View style={styles.sumValRow}>
                        <Clock size={19} color={tokens.sumPeach.icon} />
                        <Text style={[styles.sumNum, { color: tokens.sumPeach.num }]}>
                          {pad2(summaryStats.nextMonthCount)}
                        </Text>
                      </View>
                      <Text style={[styles.sumLbl, { color: tokens.textPrimary }]}>
                        {t("events.nextMonthLabel")}
                      </Text>
                    </LinearGradient>
                  </View>
                ) : null}

                {activeTab === "ongoing" ? (
                  <View style={styles.threeGrid}>
                    <LinearGradient
                      colors={tokens.sumGreen.gradient}
                      style={[styles.summaryTile, { borderColor: tokens.sumGreen.border }]}
                    >
                      <View style={styles.sumValRow}>
                        <PlayCircle size={19} color={tokens.sumGreen.icon} />
                        <Text style={[styles.sumNum, { color: tokens.sumGreen.num }]}>
                          {pad2(summaryStats.ongoingTotal)}
                        </Text>
                      </View>
                      <Text style={[styles.sumLbl, { color: tokens.textPrimary }]}>
                        {t("events.ongoingCountLabel")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumCyan.gradient}
                      style={[styles.summaryTile, { borderColor: tokens.sumCyan.border }]}
                    >
                      <View style={styles.sumValRow}>
                        <CalendarCheck size={19} color={tokens.sumCyan.icon} />
                        <Text style={[styles.sumNum, { color: tokens.sumCyan.num }]}>
                          {pad2(summaryStats.todayOngoingCount)}
                        </Text>
                      </View>
                      <Text style={[styles.sumLbl, { color: tokens.textPrimary }]}>
                        {t("events.todayLabel")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumPurple.gradient}
                      style={[styles.summaryTile, { borderColor: tokens.sumPurple.border }]}
                    >
                      <View style={styles.sumValRow}>
                        <Users size={19} color={tokens.sumPurple.icon} />
                        <Text style={[styles.sumNum, { color: tokens.sumPurple.num }]}>
                          {pad2(summaryStats.participation)}
                        </Text>
                      </View>
                      <Text style={[styles.sumLbl, { color: tokens.textPrimary }]}>
                        {t("events.participationLabel")}
                      </Text>
                    </LinearGradient>
                  </View>
                ) : null}

                {/* Featured Event Banner Carousel */}
                {activeFeatured ? (
                  <View style={styles.featuredWrap}>
                    <Animated.View style={bannerTransition}>
                      <LinearGradient
                        colors={resolveHeroGradient(activeFeatured.category, tokens)}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.featuredCard}
                      >
                        <View style={styles.featuredArtworkBg} pointerEvents="none">
                          {renderCategoryIcon(
                            activeFeatured.category,
                            "rgba(255, 255, 255, 0.14)",
                            104,
                          )}
                        </View>

                        {activeFeatured.status === "ONGOING" ? (
                          <View
                            style={[
                              styles.ongoingNowPill,
                              { backgroundColor: tokens.ongoingNowBg },
                            ]}
                          >
                            <Animated.View
                              style={[styles.liveDot, { opacity: pulseAnim }]}
                            />
                            <Text style={styles.ongoingNowText}>
                              {t("events.ongoingNowBadge")}
                            </Text>
                          </View>
                        ) : (
                          <View style={styles.featuredGlassPill}>
                            <Star size={12} color="#FFFFFF" />
                            <Text style={styles.featuredGlassText}>
                              {t("events.featuredBadge")}
                            </Text>
                          </View>
                        )}

                        <Text style={styles.featuredTitle} numberOfLines={2}>
                          {activeFeatured.title}
                        </Text>

                        <View style={styles.featuredMetaStack}>
                          <View style={styles.featuredMetaRow}>
                            <Calendar size={13} color="rgba(255,255,255,0.9)" />
                            <Text style={styles.featuredMetaText}>
                              {activeFeatured.dateFull}
                            </Text>
                          </View>
                          <View style={styles.featuredMetaRow}>
                            <Clock size={13} color="rgba(255,255,255,0.9)" />
                            <Text style={styles.featuredMetaText}>
                              {activeFeatured.timeLabel}
                            </Text>
                          </View>
                          <View style={styles.featuredMetaRow}>
                            <MapPin size={13} color="rgba(255,255,255,0.9)" />
                            <Text style={styles.featuredMetaText}>
                              {activeFeatured.venue}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.featuredFooter}>
                          <Pressable
                            onPress={() => setDetailEventId(activeFeatured.id)}
                            accessibilityRole="button"
                            style={styles.featuredCtaBtn}
                          >
                            <Text style={styles.featuredCtaText}>
                              {t("events.viewDetailsBtn")}
                            </Text>
                            <ArrowRight size={14} color="#080B63" />
                          </Pressable>
                        </View>
                      </LinearGradient>
                    </Animated.View>

                    {featuredPool.length > 1 ? (
                      <View style={styles.dotsRow}>
                        {featuredPool.slice(0, 5).map((ev, idx) => {
                          const active = idx === slideIndex % featuredPool.length;
                          return (
                            <Pressable
                              key={ev.id}
                              onPress={() => setSlideIndex(idx)}
                              hitSlop={6}
                              style={[
                                styles.dotPill,
                                {
                                  width: active ? 18 : 6,
                                  backgroundColor: active
                                    ? tokens.dotActive
                                    : tokens.dotInactive,
                                },
                              ]}
                            />
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {/* Search & Filter Row (On All / Past tabs show full bar) */}
                {activeTab === "all" || activeTab === "past" ? (
                  <View style={styles.searchRow}>
                    <View
                      style={[
                        styles.searchPill,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Search size={17} color={tokens.textMuted} />
                      <TextInput
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder={t("events.searchPlaceholder")}
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.searchInput,
                          { color: tokens.textPrimary },
                          Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                        ]}
                      />
                    </View>
                    <Pressable
                      onPress={() => {
                        setDraftSearch(searchQuery);
                        setDraftCat(categoryFilter);
                        setDraftStatus(statusFilter);
                        setFilterSheetOpen(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={t("events.filterTitle")}
                      style={[
                        styles.filterCircleBtn,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Filter size={18} color={tokens.textPrimary} />
                    </Pressable>
                  </View>
                ) : null}

                {/* Section Header + Dropdown / Search */}
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionLeftRow}>
                    <CalendarCheck size={18} color={tokens.textAccent} />
                    <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                      {sectionHeadingText}
                    </Text>
                  </View>

                  <View style={styles.sectionRightRow}>
                    {activeTab === "upcoming" ? (
                      <Pressable
                        onPress={() => setMonthMenuOpen(true)}
                        accessibilityRole="button"
                        style={[
                          styles.dropdownPill,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        ]}
                      >
                        <Text style={[styles.dropdownPillText, { color: tokens.textPrimary }]}>
                          {monthFilterLabel}
                        </Text>
                        <ChevronDown size={15} color={tokens.textPrimary} />
                      </Pressable>
                    ) : activeTab === "ongoing" ? (
                      <Pressable
                        onPress={() => setCatDropdownOpen(true)}
                        accessibilityRole="button"
                        style={[
                          styles.dropdownPill,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        ]}
                      >
                        <Text style={[styles.dropdownPillText, { color: tokens.textPrimary }]}>
                          {categoryFilter === "All"
                            ? t("events.allCategories")
                            : categoryFilter}
                        </Text>
                        <ChevronDown size={15} color={tokens.textPrimary} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                {/* Events Cards List or Empty State */}
                {filteredEvents.length === 0 ? (
                  <View
                    style={[
                      styles.dashCard,
                      styles.emptyCard,
                      { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <View style={styles.emptyIconCircle}>
                      <Calendar size={30} color="#6815F5" />
                    </View>
                    <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                      {activeTab === "upcoming"
                        ? t("events.noUpcomingTitle")
                        : activeTab === "ongoing"
                          ? t("events.noOngoingTitle")
                          : t("events.noEventsTitle")}
                    </Text>
                    <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                      {activeTab === "upcoming"
                        ? t("events.noUpcomingBody")
                        : activeTab === "ongoing"
                          ? t("events.noOngoingBody")
                          : t("events.noEventsBody")}
                    </Text>
                    <Pressable
                      onPress={() => {
                        if (activeTab === "ongoing") {
                          switchTab("upcoming");
                        } else {
                          resetAllFilters();
                          switchTab("all");
                        }
                      }}
                    >
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        style={styles.emptyCtaPill}
                      >
                        <Text style={styles.emptyCtaText}>
                          {activeTab === "ongoing"
                            ? t("events.viewUpcomingBtn")
                            : searchQuery || categoryFilter !== "All" || statusFilter !== "All"
                              ? t("events.resetFiltersBtn")
                              : t("events.viewAllBtn")}
                        </Text>
                      </LinearGradient>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.cardsList}>
                    {filteredEvents.map((ev) => {
                      const blk: EventDateBlockPalette = tokens.dateBlocks[ev.blockKey];
                      return (
                        <Pressable
                          key={ev.id}
                          onPress={() => setDetailEventId(ev.id)}
                          accessibilityRole="button"
                          style={[
                            styles.eventCard,
                            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                          ]}
                        >
                          <LinearGradient
                            colors={blk.gradient}
                            style={styles.dateBlock}
                          >
                            <Text style={[styles.dateMonthText, { color: blk.fg }]}>
                              {ev.monthLabel}
                            </Text>
                            <Text style={[styles.dateDayText, { color: blk.fg }]}>
                              {ev.dayLabel}
                            </Text>
                            {ev.weekdayLabel ? (
                              <Text style={[styles.dateWkText, { color: blk.fg }]}>
                                {ev.weekdayLabel}
                              </Text>
                            ) : null}
                          </LinearGradient>

                          <LinearGradient
                            colors={resolveHeroGradient(ev.category, tokens)}
                            style={styles.thumbSquare}
                          >
                            {renderCategoryIcon(ev.category, "#FFFFFF", 22)}
                          </LinearGradient>

                          <View style={styles.evContentCol}>
                            <View style={styles.evTitleRow}>
                              <Text
                                style={[styles.evTitleText, { color: tokens.textPrimary }]}
                                numberOfLines={2}
                              >
                                {ev.title}
                              </Text>
                              {renderStatusPill(ev.status)}
                            </View>

                            <View style={styles.evMetaFooter}>
                              <View style={styles.evMetaLines}>
                                <View style={styles.evLineRow}>
                                  <Clock size={12} color={tokens.textMuted} />
                                  <Text style={[styles.evMetaText, { color: tokens.textMuted }]}>
                                    {ev.timeLabel}
                                  </Text>
                                </View>
                                <View style={styles.evLineRow}>
                                  <MapPin size={12} color={tokens.textMuted} />
                                  <Text
                                    style={[styles.evMetaText, { color: tokens.textMuted }]}
                                    numberOfLines={1}
                                  >
                                    {ev.venue}
                                  </Text>
                                </View>
                              </View>
                              <ChevronRight size={18} color={tokens.textMuted} />
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {/* Dedicated Live Event Updates Card (on Ongoing Tab) */}
                {activeTab === "ongoing" ? (
                  <Pressable
                    onPress={() => setUpdatesModalOpen(true)}
                    accessibilityRole="button"
                  >
                    <LinearGradient
                      colors={tokens.updatesCardGradient}
                      style={[styles.updatesCard, { borderColor: tokens.updatesCardBorder }]}
                    >
                      <View style={styles.updatesIconCircle}>
                        <Megaphone size={19} color="#6815F5" />
                      </View>
                      <View style={styles.updatesCopy}>
                        <Text style={[styles.updatesTitle, { color: tokens.textPrimary }]}>
                          {t("events.eventUpdatesTitle")}
                        </Text>
                        <Text
                          style={[styles.updatesSub, { color: tokens.textMuted }]}
                          numberOfLines={2}
                        >
                          {liveUpdates[0]
                            ? `${liveUpdates[0].sessionTitle} — ${liveUpdates[0].notes || liveUpdates[0].venueName || liveUpdates[0].startTime}`
                            : ongoingEvents[0]
                              ? `${ongoingEvents[0].title} (${ongoingEvents[0].venue}) — ${t("events.eventUpdatesDefault")}`
                              : t("events.eventUpdatesDefault")}
                        </Text>
                      </View>
                      <ChevronRight size={19} color={tokens.textPrimary} />
                    </LinearGradient>
                  </Pressable>
                ) : null}
              </Animated.View>
            </>
          )}
        </Animated.View>
      </ScrollView>

      {/* Month Picker Modal */}
      <Modal
        visible={monthMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMonthMenuOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("events.thisMonthLabel")}
              </Text>
              <Pressable onPress={() => setMonthMenuOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {(
                [
                  ["all", t("events.allMonths")],
                  ["this", t("events.thisMonth")],
                  ["next", t("events.nextMonth")],
                ] as const
              ).map(([val, lbl]) => {
                const isSel = monthFilter === val;
                return (
                  <Pressable
                    key={val}
                    onPress={() => {
                      setMonthFilter(val);
                      setMonthMenuOpen(false);
                    }}
                    style={[
                      styles.modalOptRow,
                      {
                        backgroundColor: isSel ? "rgba(104, 21, 245, 0.12)" : "transparent",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                      {lbl}
                    </Text>
                    {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Category Filter Dropdown Modal */}
      <Modal
        visible={catDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCatDropdownOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("events.categoryLabel")}
              </Text>
              <Pressable onPress={() => setCatDropdownOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {[
                { val: "All", lbl: t("events.allCategories") },
                { val: "Sports", lbl: t("events.catSports") },
                { val: "Academic", lbl: t("events.catAcademic") },
                { val: "Cultural", lbl: t("events.catCultural") },
                { val: "Celebration", lbl: t("events.catCelebration") },
                { val: "Other Activities", lbl: t("events.catOther") },
              ].map(({ val, lbl }) => {
                const isSel = categoryFilter === val;
                return (
                  <Pressable
                    key={val}
                    onPress={() => {
                      setCategoryFilter(val);
                      setCatDropdownOpen(false);
                    }}
                    style={[
                      styles.modalOptRow,
                      {
                        backgroundColor: isSel ? "rgba(104, 21, 245, 0.12)" : "transparent",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                      {lbl}
                    </Text>
                    {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Search & Filter Bottom Sheet Modal */}
      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("events.filterTitle")}
              </Text>
              <Pressable onPress={() => setFilterSheetOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.sheetFieldGroup}>
              <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                {t("events.searchPlaceholder")}
              </Text>
              <TextInput
                value={draftSearch}
                onChangeText={setDraftSearch}
                placeholder={t("events.searchPlaceholder")}
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.sheetInput,
                  {
                    backgroundColor: tokens.inputBg,
                    borderColor: tokens.inputBorder,
                    color: tokens.textPrimary,
                  },
                  Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                ]}
              />
            </View>

            <View style={styles.sheetFieldGroup}>
              <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                {t("events.categoryLabel")}
              </Text>
              <View style={styles.chipsWrap}>
                {["All", "Sports", "Academic", "Celebration", "Meeting", "Cultural"].map(
                  (c) => {
                    const sel = draftCat === c;
                    return (
                      <Pressable
                        key={c}
                        onPress={() => setDraftCat(c)}
                        style={[
                          styles.chipItem,
                          {
                            backgroundColor: sel ? "rgba(104, 21, 245, 0.14)" : tokens.inputBg,
                            borderColor: sel ? "#6815F5" : tokens.inputBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: sel ? tokens.textAccent : tokens.textPrimary },
                          ]}
                        >
                          {c === "All" ? t("events.allCategories") : c}
                        </Text>
                      </Pressable>
                    );
                  },
                )}
              </View>
            </View>

            <View style={styles.sheetFieldGroup}>
              <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                {t("events.statusLabel")}
              </Text>
              <View style={styles.chipsWrap}>
                {["All", "UPCOMING", "ONGOING", "COMPLETED", "CANCELLED"].map((st) => {
                  const sel = draftStatus === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setDraftStatus(st)}
                      style={[
                        styles.chipItem,
                        {
                          backgroundColor: sel ? "rgba(104, 21, 245, 0.14)" : tokens.inputBg,
                          borderColor: sel ? "#6815F5" : tokens.inputBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: sel ? tokens.textAccent : tokens.textPrimary },
                        ]}
                      >
                        {st === "All"
                          ? t("events.allStatuses")
                          : st === "UPCOMING"
                            ? t("events.statusUpcoming")
                            : st === "ONGOING"
                              ? t("events.statusOngoing")
                              : st === "COMPLETED"
                                ? t("events.statusCompleted")
                                : t("events.statusCancelled")}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.sheetActionsRow}>
              <Pressable
                onPress={resetAllFilters}
                style={[
                  styles.sheetResetBtn,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                <Text style={[styles.sheetResetText, { color: tokens.textAccent }]}>
                  {t("events.resetBtn")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setSearchQuery(draftSearch);
                  setCategoryFilter(draftCat);
                  setStatusFilter(draftStatus);
                  setFilterSheetOpen(false);
                }}
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={tokens.activeTabGradient}
                  style={styles.sheetApplyPill}
                >
                  <Text style={styles.sheetApplyText}>{t("events.applyFiltersBtn")}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Event Details Modal */}
      <Modal
        visible={Boolean(activeDetailEvent)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailEventId(null)}
      >
        <View style={styles.sheetOverlay}>
          {activeDetailEvent ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalOverline}>{activeDetailEvent.category}</Text>
                  <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                    {activeDetailEvent.title}
                  </Text>
                </View>
                <Pressable onPress={() => setDetailEventId(null)}>
                  <X size={20} color={tokens.textPrimary} />
                </Pressable>
              </View>

              <LinearGradient
                colors={resolveHeroGradient(activeDetailEvent.category, tokens)}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.modalHeroArt}
              >
                {renderCategoryIcon(activeDetailEvent.category, "#FFFFFF", 42)}
                <Text style={styles.modalHeroTitle}>{activeDetailEvent.dateFull}</Text>
              </LinearGradient>

              <Text style={[styles.modalDesc, { color: tokens.textMuted }]}>
                {activeDetailEvent.description}
              </Text>

              <View
                style={[
                  styles.detailBox,
                  {
                    backgroundColor: "rgba(104, 21, 245, 0.06)",
                    borderColor: "rgba(104, 21, 245, 0.14)",
                  },
                ]}
              >
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("events.dateTimeLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {activeDetailEvent.dateFull} • {activeDetailEvent.timeLabel}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("events.venueLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {activeDetailEvent.venue}
                  </Text>
                </View>
                {activeDetailEvent.organizerName ? (
                  <View style={styles.detailRow}>
                    <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                      {t("events.organizerLabel")}
                    </Text>
                    <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                      {activeDetailEvent.organizerName}
                    </Text>
                  </View>
                ) : null}
                {activeDetailEvent.classScope ? (
                  <View style={styles.detailRow}>
                    <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                      {t("events.scopeLabel")}
                    </Text>
                    <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                      {activeDetailEvent.classScope}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.threeBtnRow}>
                <Pressable
                  onPress={async () => {
                    const ev = activeDetailEvent;
                    setDetailEventId(null);
                    if (onAddToCalendar) {
                      await onAddToCalendar(ev.raw);
                    }
                    setToastText(t("events.calendarToast"));
                  }}
                  style={[
                    styles.miniModalOutlineBtn,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <CalendarPlus size={14} color={tokens.textAccent} />
                  <Text style={[styles.miniModalBtnText, { color: tokens.textAccent }]}>
                    {t("events.addToCalendarBtn")}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const ev = activeDetailEvent;
                    setDetailEventId(null);
                    void Share.share({
                      title: ev.title,
                      message: `${ev.title} (${ev.category}) — ${ev.dateFull}, ${ev.timeLabel} at ${ev.venue}. ${ev.description}`,
                    }).catch(() => undefined);
                    setToastText(t("events.shareToast"));
                  }}
                  style={[
                    styles.miniModalOutlineBtn,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <Share2 size={14} color={tokens.textAccent} />
                  <Text style={[styles.miniModalBtnText, { color: tokens.textAccent }]}>
                    {t("events.shareBtn")}
                  </Text>
                </Pressable>

                {activeDetailEvent.status === "ONGOING" ? (
                  <Pressable
                    onPress={() => {
                      setDetailEventId(null);
                      setUpdatesModalOpen(true);
                    }}
                    style={{ flex: 1.2 }}
                  >
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      style={styles.miniModalGradBtn}
                    >
                      <Megaphone size={14} color="#FFFFFF" />
                      <Text style={styles.miniModalGradText}>
                        {t("events.liveUpdatesBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => {
                      const ev = activeDetailEvent;
                      setRsvpIds((prev) => ({ ...prev, [ev.id]: true }));
                      setDetailEventId(null);
                      setToastText(t("events.rsvpToast", { title: ev.title }));
                    }}
                    style={{ flex: 1.15 }}
                  >
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      style={styles.miniModalGradBtn}
                    >
                      <CheckCircle2 size={14} color="#FFFFFF" />
                      <Text style={styles.miniModalGradText}>
                        {rsvpIds[activeDetailEvent.id]
                          ? t("events.rsvpConfirmedBtn")
                          : t("events.rsvpBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                )}
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Live Event Updates Modal */}
      <Modal
        visible={updatesModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setUpdatesModalOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionLeftRow}>
                <Megaphone size={19} color="#6815F5" />
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("events.liveUpdatesTitle")}
                </Text>
              </View>
              <Pressable onPress={() => setUpdatesModalOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            {liveUpdates.length === 0 ? (
              <Text style={[styles.modalDesc, { color: tokens.textMuted }]}>
                {t("events.noLiveUpdates")}
              </Text>
            ) : (
              <View style={styles.modalList}>
                {liveUpdates.slice(0, 8).map((u) => (
                  <View
                    key={u.id}
                    style={[
                      styles.detailBox,
                      {
                        backgroundColor: "rgba(104, 21, 245, 0.06)",
                        borderColor: "rgba(104, 21, 245, 0.14)",
                      },
                    ]}
                  >
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailVal, { color: "#6815F5" }]}>
                        {u.eventTitle || u.venueName || "Live Session"}
                      </Text>
                      <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                        {u.startTime} – {u.endTime}
                      </Text>
                    </View>
                    <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                      {u.sessionTitle}
                    </Text>
                    {u.notes ? (
                      <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                        {u.notes}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Toast Feedback */}
      {toastText ? (
        <View style={styles.toastBanner}>
          <CheckCircle2 size={16} color="#00D9FF" />
          <Text style={styles.toastText} numberOfLines={1}>
            {toastText}
          </Text>
          <Pressable onPress={() => setToastText(null)} hitSlop={8}>
            <X size={15} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: 112 },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 22,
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
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerSpacer: { width: 38 },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.28)",
    backgroundColor: "rgba(129, 59, 255, 0.42)",
    alignItems: "center",
    justifyContent: "center",
  },
  bellDot: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E84B62",
    borderWidth: 1.5,
    borderColor: "#10167A",
  },
  welcomeRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  welcomeCopy: { flex: 1, paddingBottom: 4 },
  greetingLabel: { color: "rgba(255, 255, 255, 0.9)", fontSize: 13, fontWeight: "500" },
  guardianName: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", marginTop: 2 },
  roleTag: { color: "rgba(255, 255, 255, 0.84)", fontSize: 13, marginTop: 2 },
  buildingWrap: { marginRight: -8, marginBottom: -8 },
  mainBody: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: 12,
  },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  inlineBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  titleCopy: { flex: 1, gap: 2 },
  titleIconRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  pageTitle: { fontSize: 22, fontWeight: "800" },
  pageSub: { fontSize: 12, lineHeight: 17 },
  switcherWrap: { zIndex: 20 },
  studentGlassCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 3,
  },
  studentLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  avatarImg: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  avatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  studentInfoCol: { flex: 1 },
  studentName: { fontSize: 17, fontWeight: "800" },
  studentMeta: { fontSize: 13, fontWeight: "500", marginTop: 2 },
  dropdownCard: {
    marginTop: 8,
    borderRadius: 18,
    borderWidth: 1,
    padding: 6,
    gap: 4,
  },
  dropdownItem: {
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
  dropdownMeta: { fontSize: 12, fontWeight: "600" },
  dashCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  tabsRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  tabActivePill: {
    borderRadius: RADII.pill,
    paddingVertical: 9,
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  tabActiveText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  tabInactivePill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  tabInactiveText: { fontSize: 11, fontWeight: "600" },
  tabStack: { gap: 12 },
  threeGrid: { flexDirection: "row", gap: 8 },
  summaryTile: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  sumValRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  sumNum: { fontSize: 21, fontWeight: "800" },
  sumLbl: { fontSize: 11, fontWeight: "600", textAlign: "center" },
  featuredWrap: { gap: 8 },
  featuredCard: {
    borderRadius: 24,
    padding: 16,
    gap: 8,
    overflow: "hidden",
    shadowColor: "#1725B8",
    shadowOpacity: 0.24,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 5,
  },
  featuredArtworkBg: {
    position: "absolute",
    right: -10,
    bottom: -10,
  },
  ongoingNowPill: {
    alignSelf: "flex-start",
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#FFFFFF",
  },
  ongoingNowText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  featuredGlassPill: {
    alignSelf: "flex-start",
    borderRadius: RADII.pill,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  featuredGlassText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  featuredTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800", maxWidth: "82%" },
  featuredMetaStack: { gap: 4 },
  featuredMetaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  featuredMetaText: { color: "rgba(255,255,255,0.92)", fontSize: 12, fontWeight: "500" },
  featuredFooter: { flexDirection: "row", justifyContent: "flex-end", marginTop: 2 },
  featuredCtaBtn: {
    borderRadius: RADII.pill,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  featuredCtaText: { color: "#080B63", fontSize: 12, fontWeight: "800" },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  dotPill: { height: 6, borderRadius: 3 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchPill: {
    flex: 1,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 2 },
  filterCircleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionLeftRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  sectionRightRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  sectionTitle: { fontSize: 16, fontWeight: "800" },
  dropdownPill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  dropdownPillText: { fontSize: 12, fontWeight: "700" },
  cardsList: { gap: 10 },
  eventCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 2,
  },
  dateBlock: {
    width: 50,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  dateMonthText: { fontSize: 10, fontWeight: "700" },
  dateDayText: { fontSize: 15, fontWeight: "800" },
  dateWkText: { fontSize: 10, fontWeight: "600" },
  thumbSquare: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  evContentCol: { flex: 1, gap: 4 },
  evTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 6,
  },
  evTitleText: { fontSize: 14, fontWeight: "800", flex: 1, lineHeight: 19 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusPillText: { fontSize: 10, fontWeight: "700" },
  evMetaFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  evMetaLines: { flex: 1, gap: 2 },
  evLineRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  evMetaText: { fontSize: 11, fontWeight: "500" },
  updatesCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  updatesIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(104, 21, 245, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  updatesCopy: { flex: 1, gap: 2 },
  updatesTitle: { fontSize: 14, fontWeight: "800" },
  updatesSub: { fontSize: 12, lineHeight: 17 },
  emptyCard: { alignItems: "center", paddingVertical: SPACING.xxl },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(104, 21, 245, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 17, fontWeight: "800", textAlign: "center" },
  emptyBody: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  emptyCtaPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: 18,
    paddingVertical: 9,
    marginTop: 4,
  },
  emptyCtaText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.lg,
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  modalList: { gap: 8 },
  modalOptRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  modalOptText: { fontSize: 14, fontWeight: "700" },
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.55)",
    justifyContent: "flex-end",
    padding: SPACING.lg,
  },
  sheetCard: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  modalOverline: {
    color: "#6815F5",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", marginTop: 2 },
  modalHeroArt: {
    borderRadius: 18,
    height: 112,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalHeroTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  modalDesc: { fontSize: 13, lineHeight: 19 },
  detailBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  detailKey: { fontSize: 12, fontWeight: "500" },
  detailVal: { fontSize: 12, fontWeight: "700", textAlign: "right", flexShrink: 1 },
  sheetFieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: "700" },
  sheetInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chipItem: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  chipText: { fontSize: 12, fontWeight: "600" },
  sheetActionsRow: { flexDirection: "row", gap: 10, paddingTop: 4 },
  sheetResetBtn: {
    flex: 1,
    borderRadius: RADII.pill,
    borderWidth: 1.5,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetResetText: { fontSize: 13, fontWeight: "700" },
  sheetApplyPill: {
    borderRadius: RADII.pill,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetApplyText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  threeBtnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  miniModalOutlineBtn: {
    flex: 1,
    borderRadius: RADII.pill,
    borderWidth: 1.5,
    paddingVertical: 10,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  miniModalBtnText: { fontSize: 12, fontWeight: "700" },
  miniModalGradBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 11,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  miniModalGradText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  toastBanner: {
    position: "absolute",
    bottom: 96,
    alignSelf: "center",
    backgroundColor: "#080B63",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#080B63",
    shadowOpacity: 0.28,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 8,
  },
  toastText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
});
