import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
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
  BookOpen,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  Filter,
  FlaskConical,
  Globe,
  Menu,
  Paperclip,
  Search,
  Sparkles,
  X,
} from "lucide-react-native";
import {
  getHomeworkThemeTokens,
  RADII,
  SPACING,
  type HomeworkSubjectTilePalette,
  type HomeworkThemeTokens,
  type MobileLocale,
  type PortalHomeworkItem,
  type PortalStudentSummary,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { HeaderSchoolBuildingSvg } from "./cosmic-artwork";
import { HomeworkSkeleton } from "./skeleton";
import { StudentAvatar } from "./student-avatar";
import {
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

export type HomeworkTabKey = "all" | "pending" | "completed";

export interface HomeworkWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface HomeworkViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  guardianName: string;
  roleLabel: string;
  unreadCount?: number;
  selectedChild: PortalStudentSummary | null;
  childrenList?: HomeworkWardOption[];
  selectedChildId?: string | null;
  homeworkItems: PortalHomeworkItem[];
  loading?: boolean;
  refreshing?: boolean;
  submittingId?: string | null;
  errorMessage?: string | null;
  initialSubject?: string | null;
  onRefresh?: () => void;
  onSelectChild?: (studentId: string) => void;
  onMarkCompleted?: (homeworkId: string) => Promise<void> | void;
  onOpenNotifications?: () => void;
  onOpenMenu?: () => void;
  onBack: () => void;
  isFocused?: boolean;
}

type NormalizedHomeworkUrgency = "completed" | "urgent" | "soon";

interface NormalizedHomeworkCard {
  id: string;
  subject: string;
  title: string;
  description: string;
  assignedDateIso: string | null;
  dueDateIso: string;
  completedDateIso: string | null;
  isCompleted: boolean;
  urgency: NormalizedHomeworkUrgency;
  daysLeft: number;
  teacherName: string;
  attachmentName: string | null;
  submittedFileName: string | null;
  marksLabel: string | null;
  feedback: string | null;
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

function formatHomeworkDate(iso: string | null | undefined, locale: MobileLocale, withWeekday = true): string {
  if (!iso) return "—";
  const dt = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat(resolveLocaleTag(locale), {
      ...(withWeekday ? { weekday: "short" } : {}),
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(dt);
  } catch {
    return iso.slice(0, 10);
  }
}

function computeDaysDiffFromToday(dueIso: string): number {
  const due = new Date(dueIso.length === 10 ? `${dueIso}T00:00:00Z` : dueIso);
  if (Number.isNaN(due.getTime())) return 2;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  return Math.round((dueUtc - todayUtc) / (24 * 60 * 60 * 1000));
}

function getSubjectVisuals(
  subject: string,
  tokens: HomeworkThemeTokens,
): {
  tile: HomeworkSubjectTilePalette;
  renderIcon: (color: string, size: number) => React.ReactNode;
} {
  const lower = subject.toLowerCase();
  if (lower.includes("math") || lower.includes("algebra") || lower.includes("geom")) {
    return {
      tile: tokens.subjectTiles.math,
      renderIcon: (color, size) => <Calculator size={size} color={color} />,
    };
  }
  if (
    lower.includes("sci") ||
    lower.includes("phys") ||
    lower.includes("chem") ||
    lower.includes("bio")
  ) {
    return {
      tile: tokens.subjectTiles.science,
      renderIcon: (color, size) => <FlaskConical size={size} color={color} />,
    };
  }
  if (
    lower.includes("social") ||
    lower.includes("hist") ||
    lower.includes("geo") ||
    lower.includes("civ")
  ) {
    return {
      tile: tokens.subjectTiles.social,
      renderIcon: (color, size) => <Globe size={size} color={color} />,
    };
  }
  return {
    tile: tokens.subjectTiles.english,
    renderIcon: (color, size) => <BookOpen size={size} color={color} />,
  };
}

export function HomeworkView({
  mode,
  locale,
  guardianName,
  roleLabel,
  unreadCount = 0,
  selectedChild,
  childrenList = [],
  selectedChildId,
  homeworkItems,
  loading = false,
  refreshing = false,
  submittingId = null,
  errorMessage,
  initialSubject = null,
  onRefresh,
  onSelectChild,
  onMarkCompleted,
  onOpenNotifications,
  onOpenMenu,
  onBack,
  isFocused = true,
}: HomeworkViewProps) {
  const { t } = useTranslation();
  const tokens = getHomeworkThemeTokens(mode);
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

  const [activeTab, setActiveTab] = useState<HomeworkTabKey>("all");
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);
  const [subjectFilterOpen, setSubjectFilterOpen] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  useEffect(() => {
    const clean = initialSubject?.trim();
    if (clean) {
      setSelectedSubject(clean);
    }
  }, [initialSubject]);

  const tabTransition = useSmoothKeyTransition(activeTab, 8);

  useEffect(() => {
    if (!toastText) return;
    const timer = setTimeout(() => setToastText(null), 2400);
    return () => clearTimeout(timer);
  }, [toastText]);

  useHardwareBack(() => {
    if (detailItemId) {
      setDetailItemId(null);
      return true;
    }
    if (subjectFilterOpen) {
      setSubjectFilterOpen(false);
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

  const normalizedItems: NormalizedHomeworkCard[] = useMemo(() => {
    return homeworkItems.map((hw) => {
      const upper = hw.status.trim().toUpperCase();
      const isCompleted = upper === "SUBMITTED" || upper === "COMPLETED";
      const daysLeft = computeDaysDiffFromToday(hw.dueDate);
      const urgency: NormalizedHomeworkUrgency = isCompleted
        ? "completed"
        : daysLeft <= 1
          ? "urgent"
          : "soon";
      return {
        id: hw.id,
        subject: hw.subject,
        title: hw.title,
        description: hw.description || hw.remarks || hw.title,
        assignedDateIso: hw.assignedOn ?? null,
        dueDateIso: hw.dueDate,
        completedDateIso: isCompleted ? hw.submittedAt || hw.dueDate : null,
        isCompleted,
        urgency,
        daysLeft,
        teacherName: hw.teacherName || "Subject Teacher",
        attachmentName: hw.attachmentName ?? null,
        submittedFileName: hw.submittedFileName ?? null,
        marksLabel: hw.marksLabel ?? null,
        feedback: hw.feedback ?? null,
      };
    });
  }, [homeworkItems]);

  const pendingCount = useMemo(
    () => normalizedItems.filter((it) => !it.isCompleted).length,
    [normalizedItems],
  );
  const completedCount = useMemo(
    () => normalizedItems.filter((it) => it.isCompleted).length,
    [normalizedItems],
  );

  const subjectChoices = useMemo(() => {
    const unique = new Set<string>();
    for (const item of normalizedItems) {
      if (item.subject.trim()) unique.add(item.subject.trim());
    }
    return ["ALL", ...Array.from(unique).sort()];
  }, [normalizedItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedItems.filter((it) => {
      const matchesTab =
        activeTab === "all"
          ? true
          : activeTab === "pending"
            ? !it.isCompleted
            : it.isCompleted;
      const matchesSubject =
        selectedSubject === "ALL" ||
        it.subject.trim().toLowerCase() === selectedSubject.trim().toLowerCase();
      const matchesSearch =
        !q ||
        it.subject.toLowerCase().includes(q) ||
        it.title.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.teacherName.toLowerCase().includes(q);
      return matchesTab && matchesSubject && matchesSearch;
    });
  }, [activeTab, normalizedItems, searchQuery, selectedSubject]);

  const activeDetailItem = detailItemId
    ? normalizedItems.find((it) => it.id === detailItemId) ?? null
    : null;

  const switchTab = (tab: HomeworkTabKey) => {
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setActiveTab(tab);
  };

  const renderStatusBadge = (item: NormalizedHomeworkCard) => {
    if (item.isCompleted) {
      return (
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: tokens.pillCompleted.bg,
              borderColor: tokens.pillCompleted.border,
            },
          ]}
        >
          <Check size={12} color={tokens.pillCompleted.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillCompleted.fg }]}>
            {t("homework.statusCompleted")}
          </Text>
        </View>
      );
    }

    const tone = item.urgency === "urgent" ? tokens.pillUrgent : tokens.pillSoon;
    const label =
      item.daysLeft < 0
        ? t("homework.overdue")
        : item.daysLeft === 0
          ? t("homework.dueToday")
          : item.daysLeft === 1
            ? t("homework.dueTomorrow")
            : t("homework.dueInDays", { days: item.daysLeft });

    return (
      <View
        style={[
          styles.statusPill,
          { backgroundColor: tone.bg, borderColor: tone.border },
        ]}
      >
        <Clock size={12} color={tone.fg} />
        <Text style={[styles.statusPillText, { color: tone.fg }]}>{label}</Text>
      </View>
    );
  };

  const tabs: Array<{
    key: HomeworkTabKey;
    label: string;
    flex: number;
    renderIcon: (color: string) => React.ReactNode;
  }> = [
    {
      key: "all",
      label: t("homework.allTab"),
      flex: 1.25,
      renderIcon: (color) => <FileText size={14} color={color} />,
    },
    {
      key: "pending",
      label: t("homework.pendingTab"),
      flex: 1,
      renderIcon: (color) => <Clock size={14} color={color} />,
    },
    {
      key: "completed",
      label: t("homework.completedTab"),
      flex: 1,
      renderIcon: (color) => <CheckCircle2 size={14} color={color} />,
    },
  ];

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
              <SvgLinearGradient id="hwHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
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
              stroke="url(#hwHdrWave)"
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

        {/* Main Content */}
        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {/* Page Title Row */}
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
            <Text style={[styles.pageTitle, { color: tokens.textPrimary }]}>
              {t("homework.title")}
            </Text>
          </View>

          {/* Student Selector Card */}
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
                        setDetailItemId(null);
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
            <HomeworkSkeleton mode={mode} />
          ) : (
            <>
              {errorMessage ? (
                <View
                  style={[
                    styles.dashCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <Text style={[styles.pageTitle, { color: tokens.textPrimary }]}>
                    {errorMessage}
                  </Text>
                </View>
              ) : null}

              {/* 3 Filter Tabs (All Homework | Pending | Completed) */}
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

              {/* Animated Panel Content */}
              <Animated.View style={[styles.panelStack, tabTransition]}>
                {/* Summary Banner + Search & Subject Filter (Pending / Completed Tabs) */}
                {activeTab === "pending" ? (
                  <View style={styles.controlsStack}>
                    <LinearGradient
                      colors={tokens.pendingBannerGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[
                        styles.summaryCard,
                        { borderColor: tokens.pendingBannerBorder },
                      ]}
                    >
                      <View style={styles.summaryLeft}>
                        <View
                          style={[
                            styles.summaryCircleIcon,
                            { backgroundColor: tokens.pillUrgent.bg },
                          ]}
                        >
                          <Clock size={22} color={tokens.pillUrgent.fg} />
                        </View>
                        <View style={styles.summaryCopy}>
                          <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                            {t("homework.pendingHeading")}
                          </Text>
                          <Text style={[styles.summarySub, { color: tokens.textMuted }]}>
                            {t("homework.pendingSubtitle")}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.countBadge,
                          { backgroundColor: tokens.pillUrgent.bg },
                        ]}
                      >
                        <Text
                          style={[styles.countBadgeVal, { color: tokens.pillUrgent.fg }]}
                        >
                          {pendingCount}
                        </Text>
                        <Text
                          style={[styles.countBadgeLbl, { color: tokens.pillUrgent.fg }]}
                        >
                          {t("homework.pendingTab")}
                        </Text>
                      </View>
                    </LinearGradient>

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
                          placeholder={t("homework.searchPendingPlaceholder")}
                          placeholderTextColor={tokens.textMuted}
                          style={[
                            styles.searchInput,
                            { color: tokens.textPrimary },
                            Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                          ]}
                        />
                      </View>
                      <Pressable
                        onPress={() => setSubjectFilterOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel={t("homework.subjectHeading")}
                        style={[
                          styles.filterCircleBtn,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        ]}
                      >
                        <Filter size={18} color={tokens.textPrimary} />
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {activeTab === "completed" ? (
                  <View style={styles.controlsStack}>
                    <LinearGradient
                      colors={tokens.completedBannerGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[
                        styles.summaryCard,
                        { borderColor: tokens.completedBannerBorder },
                      ]}
                    >
                      <View style={styles.summaryLeft}>
                        <View
                          style={[
                            styles.summarySquareIcon,
                            { backgroundColor: tokens.completedCountBg },
                          ]}
                        >
                          <ClipboardCheck size={22} color={tokens.completedCountFg} />
                        </View>
                        <View style={styles.summaryCopy}>
                          <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                            {t("homework.completedHeading")}
                          </Text>
                          <Text style={[styles.summarySub, { color: tokens.textMuted }]}>
                            {t("homework.completedSubtitle")}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.countBadge,
                          { backgroundColor: tokens.completedCountBg },
                        ]}
                      >
                        <Text
                          style={[styles.countBadgeVal, { color: tokens.completedCountFg }]}
                        >
                          {completedCount}
                        </Text>
                        <Text
                          style={[styles.countBadgeLbl, { color: tokens.completedCountFg }]}
                        >
                          {t("homework.completedTab")}
                        </Text>
                      </View>
                    </LinearGradient>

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
                          placeholder={t("homework.searchCompletedPlaceholder")}
                          placeholderTextColor={tokens.textMuted}
                          style={[
                            styles.searchInput,
                            { color: tokens.textPrimary },
                            Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                          ]}
                        />
                      </View>
                      <Pressable
                        onPress={() => setSubjectFilterOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel={t("homework.subjectHeading")}
                        style={[
                          styles.filterCircleBtn,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        ]}
                      >
                        <Filter size={18} color={tokens.textPrimary} />
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {/* Homework Cards List or Empty State */}
                {filteredItems.length === 0 ? (
                  <View
                    style={[
                      styles.dashCard,
                      styles.emptyCard,
                      { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <View style={styles.emptyIconCircle}>
                      <ClipboardList size={30} color="#6815F5" />
                    </View>
                    <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                      {activeTab === "pending"
                        ? t("homework.noPendingTitle")
                        : activeTab === "completed"
                          ? t("homework.noCompletedTitle")
                          : t("homework.noAllTitle")}
                    </Text>
                    <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                      {activeTab === "pending"
                        ? t("homework.noPendingBody")
                        : activeTab === "completed"
                          ? t("homework.noCompletedBody")
                          : t("homework.noAllBody")}
                    </Text>
                    {activeTab === "pending" ? (
                      <Pressable onPress={() => switchTab("completed")}>
                        <LinearGradient
                          colors={tokens.activeTabGradient}
                          style={styles.emptyCtaPill}
                        >
                          <Text style={styles.emptyCtaText}>
                            {t("homework.viewCompletedBtn")}
                          </Text>
                        </LinearGradient>
                      </Pressable>
                    ) : activeTab === "completed" ? (
                      <Pressable onPress={() => switchTab("pending")}>
                        <LinearGradient
                          colors={tokens.activeTabGradient}
                          style={styles.emptyCtaPill}
                        >
                          <Text style={styles.emptyCtaText}>
                            {t("homework.viewPendingBtn")}
                          </Text>
                        </LinearGradient>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.cardsList}>
                    {filteredItems.map((item) => {
                      const vis = getSubjectVisuals(item.subject, tokens);
                      const displayDate = item.isCompleted
                        ? item.completedDateIso || item.dueDateIso
                        : item.dueDateIso;
                      return (
                        <View
                          key={item.id}
                          style={[
                            styles.hwCard,
                            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                          ]}
                        >
                          <View style={styles.hwTopRow}>
                            <View
                              style={[
                                styles.subjectTile,
                                { backgroundColor: vis.tile.bg },
                              ]}
                            >
                              {vis.renderIcon(vis.tile.fg, 22)}
                            </View>

                            <View style={styles.hwBodyCol}>
                              <View style={styles.hwHeaderRow}>
                                <Text
                                  style={[styles.subjectTitle, { color: tokens.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {item.subject}
                                </Text>
                                {renderStatusBadge(item)}
                              </View>
                              <Text
                                style={[styles.hwDescText, { color: tokens.textMuted }]}
                                numberOfLines={3}
                              >
                                {item.description}
                              </Text>
                            </View>
                          </View>

                          <View style={[styles.hwFooterRow, { borderTopColor: tokens.divider }]}>
                            <View style={styles.hwMetaLeft}>
                              <View style={styles.metaChip}>
                                <Calendar size={13} color={tokens.textMuted} />
                                <Text style={[styles.metaChipText, { color: tokens.textMuted }]}>
                                  {formatHomeworkDate(displayDate, locale)}
                                </Text>
                              </View>
                              {item.attachmentName ? (
                                <View style={styles.metaChip}>
                                  <Paperclip size={13} color={tokens.textMuted} />
                                  <Text style={[styles.metaChipText, { color: tokens.textMuted }]}>
                                    {t("homework.attachmentSingle")}
                                  </Text>
                                </View>
                              ) : null}
                            </View>

                            <Pressable
                              onPress={() => setDetailItemId(item.id)}
                              accessibilityRole="button"
                              style={[
                                styles.viewBtnPill,
                                {
                                  backgroundColor: tokens.viewPillBg,
                                  borderColor: tokens.viewPillBorder,
                                },
                              ]}
                            >
                              <Text style={[styles.viewBtnText, { color: tokens.viewPillFg }]}>
                                {t("homework.viewBtn")}
                              </Text>
                              <ArrowRight size={13} color={tokens.viewPillFg} />
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </Animated.View>
            </>
          )}
        </Animated.View>
      </ScrollView>

      {/* Subject Filter Modal */}
      <Modal
        visible={subjectFilterOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSubjectFilterOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.hwHeaderRow}>
              <Text style={[styles.subjectTitle, { color: tokens.textPrimary }]}>
                {t("homework.subjectHeading")}
              </Text>
              <Pressable onPress={() => setSubjectFilterOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {subjectChoices.map((subj) => {
                const isSel = selectedSubject === subj;
                return (
                  <Pressable
                    key={subj}
                    onPress={() => {
                      setSelectedSubject(subj);
                      setSubjectFilterOpen(false);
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
                      {subj === "ALL" ? t("homework.allSubjects") : subj}
                    </Text>
                    {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Homework Details Modal */}
      <Modal
        visible={Boolean(activeDetailItem)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailItemId(null)}
      >
        <View style={styles.sheetOverlay}>
          {activeDetailItem ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
              ]}
            >
              <View style={styles.hwHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalOverline}>{activeDetailItem.subject}</Text>
                  <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                    {activeDetailItem.title}
                  </Text>
                </View>
                <Pressable onPress={() => setDetailItemId(null)} hitSlop={8}>
                  <X size={20} color={tokens.textPrimary} />
                </Pressable>
              </View>

              <Text style={[styles.hwDescText, { color: tokens.textMuted }]}>
                {activeDetailItem.description}
              </Text>

              <View
                style={[
                  styles.detailMetaBox,
                  {
                    backgroundColor: tokens.attachmentBg,
                    borderColor: tokens.attachmentBorder,
                  },
                ]}
              >
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("homework.teacherLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {activeDetailItem.teacherName}
                  </Text>
                </View>
                {activeDetailItem.assignedDateIso ? (
                  <View style={styles.detailRow}>
                    <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                      {t("homework.assignedDateLabel")}
                    </Text>
                    <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                      {formatHomeworkDate(activeDetailItem.assignedDateIso, locale, false)}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("homework.dueDateLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {formatHomeworkDate(activeDetailItem.dueDateIso, locale, false)}
                  </Text>
                </View>
                {activeDetailItem.isCompleted ? (
                  <>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                        {t("homework.completedDateLabel")}
                      </Text>
                      <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                        {formatHomeworkDate(
                          activeDetailItem.completedDateIso || activeDetailItem.dueDateIso,
                          locale,
                        )}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                        {t("homework.submissionStatusLabel")}
                      </Text>
                      {renderStatusBadge(activeDetailItem)}
                    </View>
                  </>
                ) : null}
              </View>

              {activeDetailItem.isCompleted &&
              (activeDetailItem.feedback || activeDetailItem.marksLabel) ? (
                <View
                  style={[
                    styles.feedbackBox,
                    {
                      backgroundColor: tokens.feedbackBg,
                      borderColor: tokens.feedbackBorder,
                    },
                  ]}
                >
                  <View style={styles.detailRow}>
                    <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                      {t("homework.teacherFeedbackLabel")}
                    </Text>
                    {activeDetailItem.marksLabel ? (
                      <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                        {activeDetailItem.marksLabel}
                      </Text>
                    ) : null}
                  </View>
                  {activeDetailItem.feedback ? (
                    <Text style={[styles.metaChipText, { color: tokens.textMuted }]}>
                      {activeDetailItem.feedback}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {activeDetailItem.attachmentName ? (
                <View style={styles.fileSection}>
                  <Text style={[styles.fileHeading, { color: tokens.textMuted }]}>
                    {t("homework.originalFileLabel")}
                  </Text>
                  <View
                    style={[
                      styles.fileBar,
                      {
                        backgroundColor: tokens.attachmentBg,
                        borderColor: tokens.attachmentBorder,
                      },
                    ]}
                  >
                    <View style={styles.fileLeft}>
                      <FileText size={16} color={tokens.textAccent} />
                      <Text
                        style={[styles.fileNameText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {activeDetailItem.attachmentName}
                      </Text>
                    </View>
                    <Text style={[styles.fileActionText, { color: tokens.textAccent }]}>
                      {t("homework.downloadLabel")}
                    </Text>
                  </View>
                </View>
              ) : null}

              {activeDetailItem.submittedFileName ? (
                <View style={styles.fileSection}>
                  <Text style={[styles.fileHeading, { color: tokens.textMuted }]}>
                    {t("homework.submittedFileLabel")}
                  </Text>
                  <View
                    style={[
                      styles.fileBar,
                      {
                        backgroundColor: "rgba(104, 21, 245, 0.08)",
                        borderColor: "rgba(104, 21, 245, 0.2)",
                      },
                    ]}
                  >
                    <View style={styles.fileLeft}>
                      <Sparkles size={16} color="#6815F5" />
                      <Text
                        style={[styles.fileNameText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {activeDetailItem.submittedFileName}
                      </Text>
                    </View>
                    <Text style={[styles.fileActionText, { color: "#6815F5" }]}>
                      {t("homework.previewLabel")}
                    </Text>
                  </View>
                </View>
              ) : null}

              {!activeDetailItem.isCompleted && onMarkCompleted ? (
                <Pressable
                  disabled={submittingId === activeDetailItem.id}
                  onPress={async () => {
                    const targetId = activeDetailItem.id;
                    try {
                      await onMarkCompleted(targetId);
                      setDetailItemId(null);
                      setToastText(t("homework.markedDoneToast"));
                    } catch {
                      // Error banner displayed inline if submission fails
                    }
                  }}
                  accessibilityRole="button"
                >
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    style={[
                      styles.primaryModalBtn,
                      submittingId === activeDetailItem.id ? { opacity: 0.72 } : null,
                    ]}
                  >
                    {submittingId === activeDetailItem.id ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <CheckCircle2 size={18} color="#FFFFFF" />
                    )}
                    <Text style={styles.primaryModalText}>
                      {submittingId === activeDetailItem.id
                        ? t("homework.markingCompleted")
                        : t("homework.markCompletedBtn")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => setDetailItemId(null)}
                  accessibilityRole="button"
                >
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    style={styles.primaryModalBtn}
                  >
                    <CheckCircle2 size={18} color="#FFFFFF" />
                    <Text style={styles.primaryModalText}>
                      {t("homework.closeDetailsBtn")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              )}
            </View>
          ) : null}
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
    backgroundColor: "rgba(104, 21, 245, 0.42)",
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
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inlineBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  pageTitle: { fontSize: 23, fontWeight: "800" },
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
    shadowOpacity: 0.1,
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
  tabsRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  tabActivePill: {
    borderRadius: RADII.pill,
    paddingVertical: 9,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  tabActiveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabInactivePill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  tabInactiveText: { fontSize: 12, fontWeight: "600" },
  panelStack: { gap: 12 },
  controlsStack: { gap: 10 },
  summaryCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  summaryLeft: { flexDirection: "row", alignItems: "center", gap: 11, flex: 1 },
  summaryCircleIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  summarySquareIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryCopy: { flex: 1, gap: 2 },
  summaryTitle: { fontSize: 14, fontWeight: "800" },
  summarySub: { fontSize: 11, lineHeight: 16 },
  countBadge: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeVal: { fontSize: 18, fontWeight: "800" },
  countBadgeLbl: { fontSize: 11, fontWeight: "700" },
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
  cardsList: { gap: 12 },
  hwCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 2,
  },
  hwTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  subjectTile: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  hwBodyCol: { flex: 1, gap: 4 },
  hwHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  subjectTitle: { fontSize: 17, fontWeight: "800", flexShrink: 1 },
  hwDescText: { fontSize: 13, lineHeight: 19 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  hwFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  hwMetaLeft: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, flex: 1 },
  metaChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaChipText: { fontSize: 11, fontWeight: "500" },
  viewBtnPill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  viewBtnText: { fontSize: 12, fontWeight: "700" },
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
  modalTitle: { fontSize: 17, fontWeight: "800", marginTop: 2 },
  detailMetaBox: {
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
  detailVal: { fontSize: 12, fontWeight: "700" },
  feedbackBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    gap: 4,
  },
  fileSection: { gap: 5 },
  fileHeading: { fontSize: 11, fontWeight: "700" },
  fileBar: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  fileLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  fileNameText: { fontSize: 12, fontWeight: "600", flex: 1 },
  fileActionText: { fontSize: 12, fontWeight: "700" },
  primaryModalBtn: {
    borderRadius: RADII.pill,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryModalText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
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
