import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutAnimation,
  Linking,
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
  Ellipse,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  Filter,
  FolderOpen,
  Mail,
  MailCheck,
  Megaphone,
  Menu,
  Search,
  Star,
  Users,
  Wallet,
  X,
} from "lucide-react-native";
import {
  BRAND_FONT_BOLD,
  BRAND_FONT_FAMILY,
  RADII,
  SPACING,
  getNoticesThemeTokens,
  type MobileLocale,
  type MobileSchoolNoticeItem,
  type NoticesThemeTokens,
  type PortalNotificationItem,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { NotificationsSkeleton } from "./skeleton";
import {
  USE_NATIVE_DRIVER,
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { StudentAvatar } from "./student-avatar";
import { useHardwareBack } from "./use-hardware-back";

export type NoticeFilterTabKey = "all" | "unread" | "important" | "archived";
export type NoticeCategoryFilterKey =
  | "ALL"
  | "NOTICE"
  | "CIRCULAR"
  | "ANNOUNCEMENT"
  | "HOLIDAY"
  | "EXAM"
  | "FEE";

export interface NoticesChildOption {
  id: string;
  studentName: string;
  currentGrade: string;
  currentSection: string;
  photoUrl?: string | null;
}

export interface NoticesViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  guardianName: string;
  roleLabel: string;
  unreadBellCount?: number;
  selectedChild?: NoticesChildOption | null;
  childrenList?: NoticesChildOption[];
  notices: MobileSchoolNoticeItem[];
  fallbackNotifications?: PortalNotificationItem[];
  loading?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onBack: () => void;
  onOpenMenu?: () => void;
  onOpenNotifications?: () => void;
  onSelectChild?: (studentId: string) => void;
  onMarkRead?: (noticeId: string, isFallbackNotification?: boolean) => Promise<void> | void;
  onAcknowledge?: (noticeId: string) => Promise<void> | void;
  onToggleImportant?: (noticeId: string, important: boolean) => Promise<void> | void;
  onToggleArchive?: (noticeId: string, archived: boolean) => Promise<void> | void;
  isFocused?: boolean;
}

export interface UnifiedNoticeCardItem {
  id: string;
  title: string;
  body: string;
  shortDesc: string;
  category: string;
  priority: string;
  status: string;
  circularNumber?: string;
  dateLabel: string;
  isUnread: boolean;
  isImportant: boolean;
  isArchived: boolean;
  isSchoolArchived: boolean;
  isArchivedByMe: boolean;
  requiresAcknowledgement: boolean;
  isAcknowledgedByMe: boolean;
  isFallbackNotification: boolean;
  attachments: Array<{
    id: string;
    name: string;
    fileUrl: string | null;
    mimeType: string | null;
    sizeKb: number | null;
  }>;
  variantKey: "pink" | "purple" | "green" | "blue" | "amber";
}

function resolveGreetingKey(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "dashboard.goodMorning";
  if (hr < 17) return "dashboard.goodAfternoon";
  return "dashboard.goodEvening";
}

function formatNoticeDateTime(raw: string | null | undefined, locale: MobileLocale): string {
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw).slice(0, 10);
  const loc = locale === "hi" ? "hi-IN" : locale === "bn" ? "bn-IN" : locale === "ar" ? "ar-SA" : "en-GB";
  return dt.toLocaleDateString(loc, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function resolveVariantKey(category: string, priority: string): UnifiedNoticeCardItem["variantKey"] {
  const cat = category.toUpperCase();
  const prio = priority.toUpperCase();
  if (cat === "HOLIDAY") return "green";
  if (cat === "FEE" || cat === "FEES") return "amber";
  if (cat === "EXAM" || cat === "ANNOUNCEMENT") return "blue";
  if (prio === "URGENT" || prio === "IMPORTANT") return "pink";
  if (cat === "CIRCULAR") return "purple";
  return "purple";
}

function renderCategoryIcon(
  category: string,
  priority: string,
  color: string,
  size: number,
) {
  const cat = category.toUpperCase();
  if (cat === "HOLIDAY") return <CalendarDays size={size} color={color} />;
  if (cat === "FEE" || cat === "FEES") return <Wallet size={size} color={color} />;
  if (cat === "EXAM") return <BookOpen size={size} color={color} />;
  if (cat === "CIRCULAR") return <Users size={size} color={color} />;
  if (cat === "ANNOUNCEMENT") return <Megaphone size={size} color={color} />;
  if (priority.toUpperCase() === "URGENT" || priority.toUpperCase() === "IMPORTANT") {
    return <Megaphone size={size} color={color} />;
  }
  return <FileText size={size} color={color} />;
}

function HeaderSchoolBuildingSvg() {
  return (
    <Svg width={114} height={74} viewBox="0 0 156 88" fill="none">
      <Rect x={28} y={34} width={100} height={36} rx={4} fill="#DCEBFF" fillOpacity={0.92} />
      <Rect x={52} y={20} width={52} height={50} rx={4} fill="#FFFFFF" fillOpacity={0.96} />
      <Path d="M46 22L78 6L110 22H46Z" fill="#00CFFF" />
      <Line x1={78} y1={6} x2={78} y2={1} stroke="#FFFFFF" strokeWidth={1.8} />
      <Path d="M78 1L89 4L78 7V1Z" fill="#D83BFF" />
      <Rect x={60} y={30} width={10} height={10} rx={1.5} fill="#1725B8" />
      <Rect x={86} y={30} width={10} height={10} rx={1.5} fill="#1725B8" />
      <Rect x={70} y={48} width={16} height={22} rx={3} fill="#4310C8" />
      <Rect x={35} y={42} width={10} height={10} rx={1.5} fill="#1725B8" />
      <Rect x={111} y={42} width={10} height={10} rx={1.5} fill="#1725B8" />
      <Ellipse cx={18} cy={54} rx={8} ry={12} fill="#00CFFF" fillOpacity={0.85} />
      <Ellipse cx={138} cy={54} rx={8} ry={12} fill="#00CFFF" fillOpacity={0.85} />
      <Rect x={10} y={70} width={136} height={5} rx={2.5} fill="#212676" fillOpacity={0.7} />
    </Svg>
  );
}

function NoticeCardAnimated({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 240,
      delay: Math.min(index * 45, 220),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [anim, index]);

  return (
    <Animated.View
      style={{
        opacity: anim,
        transform: [
          {
            translateY: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [10, 0],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

export function NoticesView({
  mode,
  locale,
  guardianName,
  roleLabel,
  unreadBellCount = 0,
  selectedChild,
  childrenList = [],
  notices,
  fallbackNotifications = [],
  loading = false,
  refreshing = false,
  onRefresh,
  onBack,
  onOpenMenu,
  onOpenNotifications,
  onSelectChild,
  onMarkRead,
  onAcknowledge,
  onToggleImportant,
  onToggleArchive,
  isFocused = true,
}: NoticesViewProps) {
  const { t } = useTranslation();
  const tokens: NoticesThemeTokens = getNoticesThemeTokens(mode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);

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

  const [activeTab, setActiveTab] = useState<NoticeFilterTabKey>("all");
  const [categoryFilter, setCategoryFilter] = useState<NoticeCategoryFilterKey>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);

  // Optimistic local state overrides so read/important/archive feel instantaneous
  const [localOverrides, setLocalOverrides] = useState<
    Record<
      string,
      {
        isRead?: boolean;
        isImportant?: boolean;
        isArchived?: boolean;
        isAcknowledged?: boolean;
      }
    >
  >({});

  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const tabTransition = useSmoothKeyTransition(`${activeTab}-${categoryFilter}`, 5);

  useHardwareBack(() => {
    if (selectedNoticeId) {
      setSelectedNoticeId(null);
      return true;
    }
    if (filterPopoverOpen) {
      setFilterPopoverOpen(false);
      return true;
    }
    if (studentDropdownOpen) {
      setStudentDropdownOpen(false);
      return true;
    }
    return false;
  }, isFocused);

  const unifiedNotices: UnifiedNoticeCardItem[] = useMemo(() => {
    const mappedSchoolNotices: UnifiedNoticeCardItem[] = notices.map((n) => {
      const ov = localOverrides[n.id];
      const serverImportant =
        Boolean(n.isImportantByMe) ||
        n.isPinned ||
        n.priority === "IMPORTANT" ||
        n.priority === "URGENT";
      const isSchoolArchived = n.status === "ARCHIVED";
      const isArchivedByMe = ov?.isArchived ?? Boolean(n.isArchivedByMe);
      const isArchived = isSchoolArchived || isArchivedByMe;
      const isUnread = ov?.isRead !== undefined ? !ov.isRead : !n.isReadByMe;
      const isImportant = ov?.isImportant !== undefined ? ov.isImportant : serverImportant;
      const isAcknowledgedByMe = ov?.isAcknowledged ?? Boolean(n.isAcknowledgedByMe);

      const cleanBody = (n.body || "").trim();
      const shortDesc =
        cleanBody.length > 98 ? `${cleanBody.slice(0, 95).trimEnd()}...` : cleanBody;

      return {
        id: n.id,
        title: n.title,
        body: cleanBody,
        shortDesc,
        category: n.category || "NOTICE",
        priority: n.priority || "NORMAL",
        status: n.status || "PUBLISHED",
        circularNumber: n.circularNumber,
        dateLabel: formatNoticeDateTime(n.publishedAt || n.publishDate || n.createdAt, locale),
        isUnread,
        isImportant,
        isArchived,
        isSchoolArchived,
        isArchivedByMe,
        requiresAcknowledgement: Boolean(n.requiresAcknowledgement),
        isAcknowledgedByMe,
        isFallbackNotification: false,
        attachments: n.attachments ?? [],
        variantKey: resolveVariantKey(n.category || "NOTICE", n.priority || "NORMAL"),
      };
    });

    if (mappedSchoolNotices.length > 0) {
      return mappedSchoolNotices;
    }

    // Graceful fallback when tenant communications module only has in-app notifications
    return fallbackNotifications.map((notif) => {
      const ov = localOverrides[notif.id];
      const rawCat = (notif.category || "ANNOUNCEMENT").toUpperCase();
      const normalizedCat = rawCat.includes("FEE")
        ? "FEE"
        : rawCat.includes("EXAM") || rawCat.includes("RESULT")
          ? "EXAM"
          : rawCat.includes("HOLIDAY")
            ? "HOLIDAY"
            : rawCat.includes("CIRCULAR")
              ? "CIRCULAR"
              : "ANNOUNCEMENT";
      const bodyText = (notif.message || "").trim();
      return {
        id: notif.id,
        title: notif.title,
        body: bodyText,
        shortDesc: bodyText.length > 98 ? `${bodyText.slice(0, 95).trimEnd()}...` : bodyText,
        category: normalizedCat,
        priority: "NORMAL",
        status: "PUBLISHED",
        dateLabel: formatNoticeDateTime(notif.createdAt, locale),
        isUnread: ov?.isRead !== undefined ? !ov.isRead : !(notif.read ?? notif.isRead),
        isImportant: ov?.isImportant ?? false,
        isArchived: ov?.isArchived ?? false,
        isSchoolArchived: false,
        isArchivedByMe: ov?.isArchived ?? false,
        requiresAcknowledgement: false,
        isAcknowledgedByMe: false,
        isFallbackNotification: true,
        attachments: [],
        variantKey: resolveVariantKey(normalizedCat, "NORMAL"),
      };
    });
  }, [fallbackNotifications, localOverrides, locale, notices]);

  const unreadCount = useMemo(
    () => unifiedNotices.filter((n) => !n.isArchived && n.isUnread).length,
    [unifiedNotices],
  );
  const importantCount = useMemo(
    () => unifiedNotices.filter((n) => !n.isArchived && n.isImportant).length,
    [unifiedNotices],
  );
  const archivedCount = useMemo(
    () => unifiedNotices.filter((n) => n.isArchived).length,
    [unifiedNotices],
  );

  const filteredNotices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedNotices.filter((item) => {
      if (activeTab === "archived") {
        if (!item.isArchived) return false;
      } else {
        if (item.isArchived) return false;
        if (activeTab === "unread" && !item.isUnread) return false;
        if (activeTab === "important" && !item.isImportant) return false;
      }
      if (activeTab === "all" && categoryFilter !== "ALL") {
        if (item.category.toUpperCase() !== categoryFilter) return false;
      }
      if (activeTab === "all" && q) {
        const hay = `${item.title} ${item.body} ${item.category} ${item.circularNumber ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTab, categoryFilter, searchQuery, unifiedNotices]);

  const selectedNotice = useMemo(
    () => unifiedNotices.find((n) => n.id === selectedNoticeId) ?? null,
    [selectedNoticeId, unifiedNotices],
  );

  const switchTab = (next: NoticeFilterTabKey) => {
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setActiveTab(next);
    setFilterPopoverOpen(false);
  };

  const handleOpenNotice = async (item: UnifiedNoticeCardItem) => {
    setSelectedNoticeId(item.id);
    if (item.isUnread) {
      setLocalOverrides((prev) => ({
        ...prev,
        [item.id]: { ...prev[item.id], isRead: true },
      }));
      try {
        await onMarkRead?.(item.id, item.isFallbackNotification);
      } catch {
        // Optimistic read remains visible while offline/retried
      }
    }
  };

  const handleToggleImportant = async (item: UnifiedNoticeCardItem) => {
    if (busyAction || item.isFallbackNotification) {
      setLocalOverrides((prev) => ({
        ...prev,
        [item.id]: { ...prev[item.id], isImportant: !item.isImportant },
      }));
      return;
    }
    const nextVal = !item.isImportant;
    setLocalOverrides((prev) => ({
      ...prev,
      [item.id]: { ...prev[item.id], isImportant: nextVal },
    }));
    setBusyAction(true);
    try {
      await onToggleImportant?.(item.id, nextVal);
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleArchive = async (item: UnifiedNoticeCardItem) => {
    if (item.isSchoolArchived) return;
    if (busyAction) return;
    const nextVal = !item.isArchived;
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setLocalOverrides((prev) => ({
      ...prev,
      [item.id]: { ...prev[item.id], isArchived: nextVal },
    }));
    setSelectedNoticeId(null);
    if (!item.isFallbackNotification) {
      setBusyAction(true);
      try {
        await onToggleArchive?.(item.id, nextVal);
      } finally {
        setBusyAction(false);
      }
    }
  };

  const handleAcknowledge = async (item: UnifiedNoticeCardItem) => {
    if (busyAction || item.isAcknowledgedByMe || item.isFallbackNotification) return;
    setLocalOverrides((prev) => ({
      ...prev,
      [item.id]: { ...prev[item.id], isAcknowledged: true, isRead: true },
    }));
    setBusyAction(true);
    try {
      await onAcknowledge?.(item.id);
    } finally {
      setBusyAction(false);
    }
  };

  const wardDisplayName = selectedChild?.studentName || guardianName;
  const wardMeta = selectedChild
    ? `${selectedChild.currentGrade} • Section ${selectedChild.currentSection}`
    : roleLabel;

  const pillForCategory = (cat: string) => {
    const upper = cat.toUpperCase();
    if (upper === "HOLIDAY") return { label: t("noticeBoard.catHoliday"), ...tokens.pills.holiday };
    if (upper === "EXAM") return { label: t("noticeBoard.catExam"), ...tokens.pills.exam };
    if (upper === "FEE" || upper === "FEES") return { label: t("noticeBoard.catFee"), ...tokens.pills.fees };
    if (upper === "CIRCULAR") return { label: t("noticeBoard.catCircular"), ...tokens.pills.meeting };
    if (upper === "ANNOUNCEMENT") {
      return { label: t("noticeBoard.catAnnouncement"), ...tokens.pills.announcement };
    }
    return { label: t("noticeBoard.catNotice"), ...tokens.pills.academics };
  };

  const tabsList: Array<{ key: NoticeFilterTabKey; label: string; count?: number }> = [
    { key: "all", label: t("noticeBoard.tabAll") },
    { key: "unread", label: t("noticeBoard.tabUnread"), count: unreadCount },
    { key: "important", label: t("noticeBoard.tabImportant") },
    { key: "archived", label: t("noticeBoard.tabArchived") },
  ];

  const categoriesList: Array<{ key: NoticeCategoryFilterKey; label: string }> = [
    { key: "ALL", label: t("noticeBoard.catAll") },
    { key: "NOTICE", label: t("noticeBoard.catNotice") },
    { key: "CIRCULAR", label: t("noticeBoard.catCircular") },
    { key: "ANNOUNCEMENT", label: t("noticeBoard.catAnnouncement") },
    { key: "HOLIDAY", label: t("noticeBoard.catHoliday") },
    { key: "EXAM", label: t("noticeBoard.catExam") },
    { key: "FEE", label: t("noticeBoard.catFee") },
  ];

  const effectiveBellCount = Math.max(unreadBellCount, unreadCount);

  if (loading && unifiedNotices.length === 0) {
    return <NotificationsSkeleton mode={mode} />;
  }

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
        {/* Cosmic Dashboard Header Shell */}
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
              <SvgLinearGradient id="noticesHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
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
              stroke="url(#noticesHdrWave)"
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
                style={[styles.menuBtn, webNoOutline]}
              >
                <Menu size={24} color="#FFFFFF" />
              </Pressable>

              {onOpenNotifications ? (
                <Pressable
                  onPress={onOpenNotifications}
                  accessibilityRole="button"
                  accessibilityLabel={t("dashboard.notifications")}
                  style={[styles.bellBtn, webNoOutline]}
                >
                  <Bell size={19} color="#FFFFFF" />
                  {effectiveBellCount > 0 ? <View style={styles.bellDot} /> : null}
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

        {/* Main Notice Management Content */}
        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {/* Overlapping Glass Student Switcher Card */}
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
                webNoOutline,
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
                  <Text
                    style={[styles.studentMeta, { color: tokens.textMuted }]}
                    numberOfLines={1}
                  >
                    {wardMeta}
                  </Text>
                </View>
              </View>
              {childrenList.length > 1 && onSelectChild ? (
                <ChevronDown
                  size={22}
                  color={tokens.textPrimary}
                  style={{
                    transform: [{ rotate: studentDropdownOpen ? "180deg" : "0deg" }],
                  }}
                />
              ) : null}
            </Pressable>

            {studentDropdownOpen && childrenList.length > 0 && onSelectChild ? (
              <View
                style={[
                  styles.dropdownList,
                  {
                    backgroundColor: tokens.modalBg,
                    borderColor: tokens.glassCardBorder,
                  },
                ]}
              >
                {childrenList.map((child) => {
                  const active = child.id === selectedChild?.id;
                  return (
                    <Pressable
                      key={child.id}
                      onPress={() => {
                        setStudentDropdownOpen(false);
                        onSelectChild(child.id);
                      }}
                      style={[
                        styles.dropdownRow,
                        active
                          ? { backgroundColor: "rgba(104, 21, 245, 0.12)" }
                          : undefined,
                        webNoOutline,
                      ]}
                    >
                      <View style={styles.studentLeft}>
                        <StudentAvatar
                          photoUrl={child.photoUrl}
                          name={child.studentName}
                          size={38}
                          gradientColors={tokens.activeTabGradient}
                          imageStyle={styles.avatarImg}
                          fallbackStyle={styles.avatarFallback}
                          initialsStyle={styles.avatarInitials}
                        />
                        <View style={styles.studentInfoCol}>
                          <Text style={[styles.studentName, { color: tokens.textPrimary, fontSize: 15 }]}>
                            {child.studentName}
                          </Text>
                          <Text style={[styles.studentMeta, { color: tokens.textAccent, fontSize: 12 }]}>
                            {child.currentGrade} • Section {child.currentSection}
                          </Text>
                        </View>
                      </View>
                      {active ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* Inline Back Button + Notice Management Heading */}
          <View style={styles.titleRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t("notifications.backToDashboard")}
              hitSlop={10}
              style={[
                styles.inlineBackBtn,
                {
                  backgroundColor: tokens.cardBg,
                  borderColor: tokens.cardBorder,
                },
                webNoOutline,
              ]}
            >
              <ArrowLeft size={20} color={tokens.textAccent} />
            </Pressable>
            <Text style={[styles.pageTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
              {t("noticeBoard.title")}
            </Text>
          </View>

          {/* 4 Segmented Notice Filter Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsRow}
          >
            {tabsList.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => switchTab(tab.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    { opacity: pressed ? 0.88 : 1 },
                    webNoOutline,
                  ]}
                >
                  {active ? (
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.tabPillActive}
                    >
                      <Text style={styles.tabTextActive}>{tab.label}</Text>
                      {typeof tab.count === "number" && tab.count > 0 ? (
                        <View
                          style={[
                            styles.unreadTabBadge,
                            { backgroundColor: tokens.unreadBadgeActiveBg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.unreadTabBadgeText,
                              { color: tokens.unreadBadgeActiveFg },
                            ]}
                          >
                            {tab.count}
                          </Text>
                        </View>
                      ) : null}
                    </LinearGradient>
                  ) : (
                    <View
                      style={[
                        styles.tabPillIdle,
                        {
                          backgroundColor: tokens.inactiveTabBg,
                          borderColor: tokens.inactiveTabBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                        {tab.label}
                      </Text>
                      {typeof tab.count === "number" && tab.count > 0 ? (
                        <View
                          style={[
                            styles.unreadTabBadge,
                            { backgroundColor: tokens.unreadBadgeIdleBg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.unreadTabBadgeText,
                              { color: tokens.unreadBadgeIdleFg },
                            ]}
                          >
                            {tab.count}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Search Input + Separate Category Filter Button (All tab) */}
          {activeTab === "all" ? (
            <View style={styles.searchSectionWrap}>
              <View style={styles.searchRow}>
                <View
                  style={[
                    styles.searchBox,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor: tokens.inputBorder,
                    },
                  ]}
                >
                  <Search size={17} color={tokens.textMuted} />
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder={t("noticeBoard.searchPlaceholder")}
                    placeholderTextColor={tokens.textMuted}
                    style={[styles.searchInput, { color: tokens.textPrimary }, webNoOutline]}
                  />
                  {searchQuery.length > 0 ? (
                    <Pressable onPress={() => setSearchQuery("")} hitSlop={8} style={webNoOutline}>
                      <X size={15} color={tokens.textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                <Pressable
                  onPress={() => {
                    if (Platform.OS !== "web") {
                      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                    }
                    setFilterPopoverOpen((prev) => !prev);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t("noticeBoard.filterByCategory")}
                  accessibilityState={{ expanded: filterPopoverOpen }}
                  style={[
                    styles.filterIconBtn,
                    {
                      backgroundColor:
                        categoryFilter !== "ALL" || filterPopoverOpen
                          ? "#6815F5"
                          : tokens.cardBg,
                      borderColor:
                        categoryFilter !== "ALL" || filterPopoverOpen
                          ? "#6815F5"
                          : tokens.cardBorder,
                    },
                    webNoOutline,
                  ]}
                >
                  <Filter
                    size={18}
                    color={
                      categoryFilter !== "ALL" || filterPopoverOpen
                        ? "#FFFFFF"
                        : tokens.textAccent
                    }
                  />
                </Pressable>
              </View>

              {filterPopoverOpen ? (
                <View
                  style={[
                    styles.categoryPopover,
                    {
                      backgroundColor: tokens.modalBg,
                      borderColor: tokens.cardBorder,
                    },
                  ]}
                >
                  <Text style={[styles.popoverHeading, { color: tokens.textPrimary }]}>
                    {t("noticeBoard.filterByCategory")}
                  </Text>
                  <View style={styles.catChipsWrap}>
                    {categoriesList.map((cat) => {
                      const active = categoryFilter === cat.key;
                      return (
                        <Pressable
                          key={cat.key}
                          onPress={() => {
                            if (Platform.OS !== "web") {
                              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                            }
                            setCategoryFilter(cat.key);
                            setFilterPopoverOpen(false);
                          }}
                          style={[
                            styles.catChip,
                            active
                              ? { backgroundColor: "#6815F5", borderColor: "#6815F5" }
                              : {
                                  backgroundColor:
                                    mode === "dark"
                                      ? "rgba(129, 59, 255, 0.16)"
                                      : "rgba(104, 21, 245, 0.08)",
                                  borderColor: "transparent",
                                },
                            webNoOutline,
                          ]}
                        >
                          <Text
                            style={[
                              styles.catChipText,
                              { color: active ? "#FFFFFF" : tokens.textPrimary },
                            ]}
                          >
                            {cat.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Tab Summary Cards (Unread / Important / Archived) */}
          {activeTab === "unread" && unreadCount > 0 ? (
            <LinearGradient
              colors={tokens.summaryGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.summaryCard, { borderColor: tokens.summaryBorder }]}
            >
              <View style={[styles.summaryIconBox, { backgroundColor: tokens.variants.purple.iconBg }]}>
                <Mail size={20} color={tokens.textAccent} />
              </View>
              <View style={styles.summaryTextCol}>
                <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                  {t("noticeBoard.unreadSummaryTitle", { count: unreadCount })}
                </Text>
                <Text style={[styles.summarySub, { color: tokens.textMuted }]}>
                  {unreadCount === 1
                    ? t("noticeBoard.unreadSummarySingle")
                    : t("noticeBoard.unreadSummaryPlural", { count: unreadCount })}
                </Text>
              </View>
            </LinearGradient>
          ) : null}

          {activeTab === "important" && importantCount > 0 ? (
            <LinearGradient
              colors={tokens.summaryGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.summaryCard, { borderColor: tokens.summaryBorder }]}
            >
              <View style={[styles.summaryIconBox, { backgroundColor: tokens.variants.purple.iconBg }]}>
                <Star size={20} color={tokens.textAccent} />
              </View>
              <View style={styles.summaryTextCol}>
                <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                  {t("noticeBoard.importantSummaryTitle", { count: importantCount })}
                </Text>
                <Text style={[styles.summarySub, { color: tokens.textMuted }]}>
                  {t("noticeBoard.importantSummarySubtitle")}
                </Text>
              </View>
            </LinearGradient>
          ) : null}

          {activeTab === "archived" && archivedCount > 0 ? (
            <LinearGradient
              colors={tokens.summaryGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.summaryCard, { borderColor: tokens.summaryBorder }]}
            >
              <View style={[styles.summaryIconBox, { backgroundColor: tokens.variants.purple.iconBg }]}>
                <Archive size={20} color={tokens.textAccent} />
              </View>
              <View style={styles.summaryTextCol}>
                <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                  {t("noticeBoard.archivedSummaryTitle", { count: archivedCount })}
                </Text>
                <Text style={[styles.summarySub, { color: tokens.textMuted }]}>
                  {t("noticeBoard.archivedSummarySubtitle")}
                </Text>
              </View>
            </LinearGradient>
          ) : null}

          {/* Notice Cards List OR Empty State */}
          <Animated.View style={[styles.listWrap, tabTransition]}>
            {filteredNotices.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: tokens.cardBg,
                    borderColor: tokens.cardBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.emptyIconCircle,
                    { backgroundColor: tokens.variants.purple.iconBg },
                  ]}
                >
                  {activeTab === "unread" ? (
                    <MailCheck size={28} color={tokens.variants.purple.iconFg} />
                  ) : activeTab === "important" ? (
                    <Star
                      size={28}
                      color={tokens.variants.purple.iconFg}
                      fill={tokens.variants.purple.iconFg}
                    />
                  ) : activeTab === "archived" ? (
                    <FolderOpen size={28} color={tokens.variants.purple.iconFg} />
                  ) : (
                    <Megaphone size={28} color={tokens.variants.purple.iconFg} />
                  )}
                </View>

                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  {activeTab === "unread"
                    ? t("noticeBoard.emptyUnreadTitle")
                    : activeTab === "important"
                      ? t("noticeBoard.emptyImportantTitle")
                      : activeTab === "archived"
                        ? t("noticeBoard.emptyArchivedTitle")
                        : t("noticeBoard.emptyAllTitle")}
                </Text>
                <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                  {activeTab === "unread"
                    ? t("noticeBoard.emptyUnreadBody")
                    : activeTab === "important"
                      ? t("noticeBoard.emptyImportantBody")
                      : activeTab === "archived"
                        ? t("noticeBoard.emptyArchivedBody")
                        : t("noticeBoard.emptyAllBody")}
                </Text>

                {activeTab !== "all" ? (
                  <Pressable
                    onPress={() => switchTab("all")}
                    style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }, webNoOutline]}
                  >
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.emptyCta}
                    >
                      <Text style={styles.emptyCtaText}>{t("noticeBoard.viewAllNotices")}</Text>
                    </LinearGradient>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              filteredNotices.map((item, idx) => {
                const variant = tokens.variants[item.variantKey];
                const catPill = pillForCategory(item.category);
                return (
                  <NoticeCardAnimated key={item.id} index={idx}>
                    <Pressable
                      onPress={() => void handleOpenNotice(item)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.noticeCard,
                        {
                          backgroundColor: tokens.cardBg,
                          borderColor: tokens.cardBorder,
                          transform: [{ scale: pressed ? 0.985 : 1 }],
                        },
                        webNoOutline,
                      ]}
                    >
                      <View
                        style={[styles.accentBar, { backgroundColor: variant.bar }]}
                      />
                      <View
                        style={[
                          styles.cardIconBox,
                          { backgroundColor: variant.iconBg },
                        ]}
                      >
                        {renderCategoryIcon(
                          item.category,
                          item.priority,
                          variant.iconFg,
                          22,
                        )}
                      </View>

                      <View style={styles.cardBodyCol}>
                        <View style={styles.cardTopRow}>
                          <View style={styles.cardTitleGroup}>
                            <Text
                              style={[styles.cardTitle, { color: tokens.textPrimary }]}
                              numberOfLines={1}
                            >
                              {item.title}
                            </Text>
                            <View style={styles.pillsRow}>
                              {item.isImportant ? (
                                <View
                                  style={[
                                    styles.pillChip,
                                    { backgroundColor: tokens.pills.important.bg },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.pillChipText,
                                      { color: tokens.pills.important.fg },
                                    ]}
                                  >
                                    {t("noticeBoard.importantPill")}
                                  </Text>
                                </View>
                              ) : null}
                              <View
                                style={[
                                  styles.pillChip,
                                  { backgroundColor: catPill.bg },
                                ]}
                              >
                                <Text
                                  style={[styles.pillChipText, { color: catPill.fg }]}
                                >
                                  {catPill.label}
                                </Text>
                              </View>
                            </View>
                          </View>

                          {item.isArchived ? (
                            <View
                              style={[
                                styles.statusBadgePill,
                                { backgroundColor: tokens.pills.archived.bg },
                              ]}
                            >
                              <Archive size={11} color={tokens.pills.archived.fg} />
                              <Text
                                style={[
                                  styles.statusBadgeText,
                                  { color: tokens.pills.archived.fg },
                                ]}
                              >
                                {t("noticeBoard.archivedPill")}
                              </Text>
                            </View>
                          ) : item.isUnread ? (
                            <View
                              style={[
                                styles.statusBadgePill,
                                { backgroundColor: tokens.pills.newTag.bg },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusBadgeText,
                                  { color: tokens.pills.newTag.fg },
                                ]}
                              >
                                {t("noticeBoard.newBadge")}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <Text
                          style={[styles.cardDesc, { color: tokens.textMuted }]}
                          numberOfLines={2}
                        >
                          {item.shortDesc}
                        </Text>

                        <View style={styles.dateRow}>
                          <Calendar size={13} color={tokens.textAccent} />
                          <Text style={[styles.dateText, { color: tokens.textMuted }]}>
                            {item.dateLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.rightMetaCol}>
                        {activeTab === "important" || (activeTab !== "unread" && item.isImportant && !item.isArchived) ? (
                          <Star
                            size={15}
                            color={tokens.starGold}
                            fill={tokens.starGold}
                          />
                        ) : item.isUnread && !item.isArchived ? (
                          <View
                            style={[
                              styles.unreadCardDot,
                              { backgroundColor: tokens.unreadDotColor },
                            ]}
                          />
                        ) : (
                          <View style={styles.dotPlaceholder} />
                        )}
                        <ChevronRight size={19} color={tokens.textAccent} />
                      </View>
                    </Pressable>
                  </NoticeCardAnimated>
                );
              })
            )}
          </Animated.View>
        </Animated.View>
      </ScrollView>

      {/* Notice Detail Modal Sheet */}
      <Modal
        visible={Boolean(selectedNotice)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedNoticeId(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSelectedNoticeId(null)}
        >
          {selectedNotice ? (
            <Pressable
              onPress={() => {}}
              style={[
                styles.modalCard,
                {
                  backgroundColor: tokens.modalBg,
                  borderColor: tokens.cardBorder,
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <View style={styles.modalHeaderLeft}>
                  <View
                    style={[
                      styles.modalIconBox,
                      {
                        backgroundColor:
                          tokens.variants[selectedNotice.variantKey].iconBg,
                      },
                    ]}
                  >
                    {renderCategoryIcon(
                      selectedNotice.category,
                      selectedNotice.priority,
                      tokens.variants[selectedNotice.variantKey].iconFg,
                      20,
                    )}
                  </View>
                  <View style={styles.modalTitleCol}>
                    <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                      {selectedNotice.title}
                    </Text>
                    <Text style={[styles.modalDate, { color: tokens.textMuted }]}>
                      {selectedNotice.dateLabel}
                      {selectedNotice.circularNumber
                        ? ` · ${selectedNotice.circularNumber}`
                        : ""}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => setSelectedNoticeId(null)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t("noticeBoard.closeModal")}
                  style={webNoOutline}
                >
                  <X size={20} color={tokens.textMuted} />
                </Pressable>
              </View>

              <View style={styles.modalBadgesRow}>
                {selectedNotice.isImportant ? (
                  <View
                    style={[
                      styles.pillChip,
                      { backgroundColor: tokens.pills.important.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillChipText,
                        { color: tokens.pills.important.fg },
                      ]}
                    >
                      {t("noticeBoard.importantPill")}
                    </Text>
                  </View>
                ) : null}
                {(() => {
                  const p = pillForCategory(selectedNotice.category);
                  return (
                    <View style={[styles.pillChip, { backgroundColor: p.bg }]}>
                      <Text style={[styles.pillChipText, { color: p.fg }]}>
                        {p.label}
                      </Text>
                    </View>
                  );
                })()}
                {selectedNotice.isArchived ? (
                  <View
                    style={[
                      styles.statusBadgePill,
                      { backgroundColor: tokens.pills.archived.bg },
                    ]}
                  >
                    <Archive size={11} color={tokens.pills.archived.fg} />
                    <Text
                      style={[
                        styles.statusBadgeText,
                        { color: tokens.pills.archived.fg },
                      ]}
                    >
                      {t("noticeBoard.archivedPill")}
                    </Text>
                  </View>
                ) : null}
              </View>

              <ScrollView
                style={styles.modalBodyScroll}
                showsVerticalScrollIndicator={false}
              >
                <Text style={[styles.modalBodyText, { color: tokens.textPrimary }]}>
                  {selectedNotice.body}
                </Text>
              </ScrollView>

              {selectedNotice.attachments.length > 0
                ? selectedNotice.attachments.map((att) => (
                    <Pressable
                      key={att.id}
                      onPress={() => {
                        if (att.fileUrl) {
                          void Linking.openURL(att.fileUrl);
                        }
                      }}
                      style={[
                        styles.attachmentRow,
                        {
                          backgroundColor: tokens.attachmentBg,
                          borderColor: tokens.attachmentBorder,
                        },
                        webNoOutline,
                      ]}
                    >
                      <View style={styles.attachmentLeft}>
                        <FileText size={16} color={tokens.textPurple} />
                        <Text
                          style={[styles.attachmentName, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {att.name}
                        </Text>
                      </View>
                      <Text style={[styles.attachmentMeta, { color: tokens.textAccent }]}>
                        {t("noticeBoard.attachmentPdfLabel")}
                        {att.sizeKb ? ` • ${att.sizeKb} KB` : ""}
                      </Text>
                    </Pressable>
                  ))
                : null}

              {selectedNotice.requiresAcknowledgement ? (
                <Pressable
                  onPress={() => void handleAcknowledge(selectedNotice)}
                  disabled={busyAction || selectedNotice.isAcknowledgedByMe}
                  style={webNoOutline}
                >
                  <View
                    style={[
                      styles.ackBannerBtn,
                      {
                        backgroundColor: selectedNotice.isAcknowledgedByMe
                          ? tokens.pills.holiday.bg
                          : tokens.attachmentBg,
                        borderColor: selectedNotice.isAcknowledgedByMe
                          ? tokens.pills.holiday.fg
                          : tokens.attachmentBorder,
                      },
                    ]}
                  >
                    <Check
                      size={16}
                      color={
                        selectedNotice.isAcknowledgedByMe
                          ? tokens.pills.holiday.fg
                          : tokens.textPurple
                      }
                    />
                    <Text
                      style={[
                        styles.ackBannerText,
                        {
                          color: selectedNotice.isAcknowledgedByMe
                            ? tokens.pills.holiday.fg
                            : tokens.textPrimary,
                        },
                      ]}
                    >
                      {selectedNotice.isAcknowledgedByMe
                        ? t("noticeBoard.acknowledgedLabel")
                        : t("noticeBoard.acknowledgeBtn")}
                    </Text>
                  </View>
                </Pressable>
              ) : null}

              {selectedNotice.isSchoolArchived ? (
                <Pressable
                  onPress={() => setSelectedNoticeId(null)}
                  style={webNoOutline}
                >
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.modalSingleCloseBtn}
                  >
                    <Text style={styles.modalPrimaryBtnText}>
                      {t("noticeBoard.closeModal")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              ) : (
                <View style={styles.modalActionGrid}>
                  <Pressable
                    onPress={() => void handleToggleImportant(selectedNotice)}
                    disabled={busyAction}
                    style={[
                      styles.modalSecondaryBtn,
                      {
                        backgroundColor: tokens.cardBg,
                        borderColor: tokens.textPurple,
                      },
                      webNoOutline,
                    ]}
                  >
                    <Star
                      size={15}
                      color={
                        selectedNotice.isImportant ? tokens.starGold : tokens.textPurple
                      }
                      fill={
                        selectedNotice.isImportant ? tokens.starGold : "transparent"
                      }
                    />
                    <Text
                      style={[styles.modalSecondaryBtnText, { color: tokens.textAccent }]}
                      numberOfLines={1}
                    >
                      {selectedNotice.isImportant
                        ? t("noticeBoard.markedImportant")
                        : t("noticeBoard.markImportant")}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handleToggleArchive(selectedNotice)}
                    disabled={busyAction}
                    style={[{ flex: 1 }, webNoOutline]}
                  >
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.modalPrimaryBtn}
                    >
                      {selectedNotice.isArchived ? (
                        <ArchiveRestore size={15} color="#FFFFFF" />
                      ) : (
                        <Archive size={15} color="#FFFFFF" />
                      )}
                      <Text style={styles.modalPrimaryBtnText} numberOfLines={1}>
                        {selectedNotice.isArchived
                          ? t("noticeBoard.unarchiveNotice")
                          : t("noticeBoard.archiveNotice")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              )}
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: 148 },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 42,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  topAppBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.md,
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(129, 59, 255, 0.45)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.28)",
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
  headerSpacer: { width: 38, height: 38 },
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
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.9)",
  },
  guardianName: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 22,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: 28,
  },
  roleTag: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.85)",
  },
  buildingWrap: {
    marginRight: -4,
    marginBottom: -4,
  },
  mainBody: {
    paddingHorizontal: SPACING.lg,
    marginTop: -28,
    gap: 12,
  },
  switcherWrap: {
    position: "relative",
    zIndex: 30,
  },
  studentGlassCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    shadowColor: "#171638",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  studentLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  avatarImg: {
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  avatarFallback: {
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  avatarInitials: {
    color: "#FFFFFF",
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 16,
  },
  studentInfoCol: { flex: 1 },
  studentName: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 17,
    fontWeight: "700",
  },
  studentMeta: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 13,
    marginTop: 1,
  },
  dropdownList: {
    marginTop: 8,
    borderRadius: 18,
    borderWidth: 1,
    padding: 8,
    gap: 4,
    shadowColor: "#171638",
    shadowOpacity: 0.14,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 22,
    elevation: 6,
  },
  dropdownRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 2,
  },
  inlineBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 2,
  },
  pageTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 22,
    fontWeight: "700",
    flex: 1,
  },
  tabsRow: {
    gap: 8,
    paddingVertical: 2,
    alignItems: "center",
  },
  tabPillActive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabTextActive: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  tabPillIdle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  tabTextIdle: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 13,
    fontWeight: "600",
  },
  unreadTabBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadTabBadgeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  searchSectionWrap: {
    gap: 8,
    zIndex: 20,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchBox: {
    flex: 1,
    height: 42,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 14,
    paddingVertical: 4,
  },
  filterIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryPopover: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  popoverHeading: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 12,
    fontWeight: "700",
  },
  catChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  catChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  catChipText: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
    fontWeight: "600",
  },
  summaryCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  summaryIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTextCol: {
    flex: 1,
    gap: 2,
  },
  summaryTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 15,
    fontWeight: "700",
  },
  summarySub: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
  },
  listWrap: {
    gap: 12,
  },
  noticeCard: {
    position: "relative",
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 13,
    paddingRight: 12,
    paddingLeft: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 2,
  },
  accentBar: {
    position: "absolute",
    left: 0,
    top: 10,
    bottom: 10,
    width: 4,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  cardIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cardBodyCol: {
    flex: 1,
    gap: 5,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 6,
  },
  cardTitleGroup: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 15,
    fontWeight: "700",
  },
  pillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  pillChip: {
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillChipText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 11,
    fontWeight: "600",
  },
  statusBadgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 11,
    fontWeight: "700",
  },
  cardDesc: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12.5,
    lineHeight: 18,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 1,
  },
  dateText: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 11.5,
  },
  rightMetaCol: {
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "stretch",
    paddingVertical: 2,
  },
  unreadCardDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotPlaceholder: {
    width: 8,
    height: 8,
  },
  emptyCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyBody: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  emptyCta: {
    borderRadius: RADII.pill,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 4,
  },
  emptyCtaText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.45)",
    justifyContent: "flex-end",
    alignItems: "center",
    padding: 12,
  },
  modalCard: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 28,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  modalHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  modalIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitleCol: {
    flex: 1,
    gap: 2,
  },
  modalTitle: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 17,
    fontWeight: "700",
  },
  modalDate: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12,
  },
  modalBadgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  modalBodyScroll: {
    maxHeight: 220,
  },
  modalBodyText: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 14,
    lineHeight: 21,
  },
  attachmentRow: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  attachmentLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  attachmentName: {
    fontFamily: BRAND_FONT_FAMILY,
    fontSize: 12.5,
    fontWeight: "600",
    flex: 1,
  },
  attachmentMeta: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 11.5,
    fontWeight: "700",
  },
  ackBannerBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ackBannerText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 13,
    fontWeight: "700",
  },
  modalActionGrid: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  modalSecondaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalSecondaryBtnText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 12.5,
    fontWeight: "700",
  },
  modalPrimaryBtn: {
    height: 42,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalSingleCloseBtn: {
    height: 44,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  modalPrimaryBtnText: {
    fontFamily: BRAND_FONT_BOLD,
    fontSize: 12.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
