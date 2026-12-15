import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Calendar,
  CalendarCheck,
  CalendarX,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileText,
  Info,
  X,
} from "lucide-react-native";
import {
  RADII,
  SPACING,
  getAttendanceThemeTokens,
  type MobileLocale,
  type MobileSchoolSummary,
  type PortalAttendanceMonthlyItem,
  type PortalAttendanceRecordItem,
  type PortalStudentSummary,
  type PortalAttendanceSummary,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { useSmoothFocusEntrance, useSmoothKeyTransition } from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

type AttendanceTabKey = "overview" | "calendar" | "records" | "reports";
type RecordFilterKey = "All" | "PRESENT" | "ABSENT" | "LEAVE";

export interface AttendanceWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface AttendanceViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  school?: MobileSchoolSummary | null;
  baseUrl?: string | null;
  selectedChild: PortalStudentSummary | null;
  childrenList?: AttendanceWardOption[];
  selectedChildId?: string | null;
  attendanceSummary: PortalAttendanceSummary;
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => void;
  onSelectChild?: (studentId: string) => void;
  onBack: () => void;
  isFocused?: boolean;
}

const DONUT_RADIUS = 46;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();
}

function resolveLocaleTag(locale: MobileLocale): string {
  if (locale === "hi") return "hi-IN";
  if (locale === "ar") return "ar-EG";
  return "en-GB";
}

function formatMonthLabel(monthKey: string, locale: MobileLocale, longMonth = false): string {
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString(resolveLocaleTag(locale), {
    month: longMonth ? "long" : "short",
    year: "numeric",
  });
}

function formatRecordDate(isoDate: string, locale: MobileLocale): string {
  const dt = new Date(isoDate);
  if (!Number.isFinite(dt.getTime())) return isoDate.slice(0, 10);
  return dt.toLocaleDateString(resolveLocaleTag(locale), {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function normalizeStatusCategory(status: string): "PRESENT" | "ABSENT" | "LEAVE" {
  const upper = status.toUpperCase();
  if (upper === "ABSENT") return "ABSENT";
  if (upper === "LEAVE") return "LEAVE";
  return "PRESENT";
}

export function AttendanceView({
  mode,
  locale,
  selectedChild,
  childrenList = [],
  selectedChildId,
  attendanceSummary,
  loading,
  refreshing,
  errorMessage,
  onRefresh,
  onSelectChild,
  onBack,
  isFocused = true,
}: AttendanceViewProps) {
  const { t } = useTranslation();
  const tokens = getAttendanceThemeTokens(mode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);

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

  const [activeTab, setActiveTab] = useState<AttendanceTabKey>("overview");
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);
  const [monthModalOpen, setMonthModalOpen] = useState(false);
  const [recordFilter, setRecordFilter] = useState<RecordFilterKey>("All");
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const tabMotion = useSmoothKeyTransition(activeTab, 6);

  useHardwareBack(() => {
    if (monthModalOpen) {
      setMonthModalOpen(false);
      return true;
    }
    if (studentDropdownOpen) {
      setStudentDropdownOpen(false);
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  const allRecords: PortalAttendanceRecordItem[] = useMemo(() => {
    const src = attendanceSummary.records?.length
      ? attendanceSummary.records
      : (attendanceSummary.recent ?? []);
    return [...src].sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceSummary.recent, attendanceSummary.records]);

  const monthOptions: PortalAttendanceMonthlyItem[] = useMemo(() => {
    if (attendanceSummary.monthlyBreakdown?.length) {
      return attendanceSummary.monthlyBreakdown;
    }
    const now = new Date();
    const fallbackKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const latestKey = allRecords[0]?.date.slice(0, 7) || fallbackKey;
    const total =
      attendanceSummary.totalDays ??
      attendanceSummary.presentDays +
        attendanceSummary.absentDays +
        (attendanceSummary.lateDays ?? 0) +
        attendanceSummary.leaveDays;
    return [
      {
        monthKey: latestKey,
        presentDays: attendanceSummary.presentDays,
        absentDays: attendanceSummary.absentDays,
        lateDays: attendanceSummary.lateDays ?? 0,
        leaveDays: attendanceSummary.leaveDays,
        totalDays: total,
        attendancePct: attendanceSummary.attendancePct,
      },
    ];
  }, [allRecords, attendanceSummary]);

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(
    monthOptions[0]?.monthKey ?? new Date().toISOString().slice(0, 7),
  );

  const activeMonthKey = monthOptions.some((m) => m.monthKey === selectedMonthKey)
    ? selectedMonthKey
    : monthOptions[0]?.monthKey ?? selectedMonthKey;

  const activeMonthStats =
    monthOptions.find((m) => m.monthKey === activeMonthKey) ?? monthOptions[0];

  const monthRecords = useMemo(() => {
    const filtered = allRecords.filter((r) => r.date.startsWith(activeMonthKey));
    return filtered.length > 0 || allRecords.length === 0 ? filtered : allRecords;
  }, [activeMonthKey, allRecords]);

  const presentCount = activeMonthStats?.presentDays ?? attendanceSummary.presentDays;
  const absentCount = activeMonthStats?.absentDays ?? attendanceSummary.absentDays;
  const leaveCount = activeMonthStats?.leaveDays ?? attendanceSummary.leaveDays;
  const totalCount =
    activeMonthStats?.totalDays ??
    presentCount + absentCount + leaveCount;
  const displayPct = Math.round(
    activeMonthStats?.attendancePct ?? attendanceSummary.attendancePct,
  );

  const safeTotal = Math.max(totalCount, 1);
  const presentLen = (presentCount / safeTotal) * DONUT_CIRCUMFERENCE;
  const absentLen = (absentCount / safeTotal) * DONUT_CIRCUMFERENCE;
  const leaveLen = (leaveCount / safeTotal) * DONUT_CIRCUMFERENCE;

  const isStatusGood = displayPct >= 90;

  const calendarMeta = useMemo(() => {
    const [yStr, mStr] = activeMonthKey.split("-");
    const year = Number(yStr) || new Date().getFullYear();
    const monthIndex = Math.max(0, (Number(mStr) || 1) - 1);
    const firstDayJs = new Date(year, monthIndex, 1).getDay(); // 0=Sun..6=Sat
    const startOffset = (firstDayJs + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const dayRecordMap = new Map<number, PortalAttendanceRecordItem>();
    for (const rec of monthRecords) {
      const dayNum = Number(rec.date.slice(8, 10));
      if (Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= daysInMonth) {
        if (!dayRecordMap.has(dayNum)) dayRecordMap.set(dayNum, rec);
      }
    }
    return { year, monthIndex, startOffset, daysInMonth, dayRecordMap };
  }, [activeMonthKey, monthRecords]);

  const defaultSelectedDay =
    selectedDayNum ??
    (calendarMeta.dayRecordMap.size > 0
      ? Math.max(...Array.from(calendarMeta.dayRecordMap.keys()))
      : 1);

  const selectedDayRecord = calendarMeta.dayRecordMap.get(defaultSelectedDay) ?? null;

  const selectedDayCol =
    (calendarMeta.startOffset + defaultSelectedDay - 1) % 7;
  const selectedDayIsWeekend = selectedDayCol === 5 || selectedDayCol === 6;

  const filteredRecords = useMemo(() => {
    if (recordFilter === "All") return monthRecords;
    return monthRecords.filter(
      (rec) => normalizeStatusCategory(rec.status) === recordFilter,
    );
  }, [monthRecords, recordFilter]);

  const termAvgPct = useMemo(() => {
    if (monthOptions.length === 0) return displayPct;
    const sum = monthOptions.reduce((acc, m) => acc + m.attendancePct, 0);
    return Math.round(sum / monthOptions.length);
  }, [displayPct, monthOptions]);

  const activeWardId = selectedChildId || selectedChild?.id || childrenList[0]?.studentId;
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

  const handleDownloadSummary = async () => {
    const summaryText = [
      `ScholoNix — ${t("attendance.title")}`,
      `${wardDisplayName} (${wardMeta})`,
      `${formatMonthLabel(activeMonthKey, locale, true)}: ${displayPct}%`,
      `${t("campus.present")}: ${presentCount} | ${t("campus.absent")}: ${absentCount} | ${t("campus.leave")}: ${leaveCount} | ${t("attendance.totalDays")}: ${totalCount}`,
    ].join("\n");
    try {
      await Share.share({
        title: `${wardDisplayName} — ${t("attendance.title")}`,
        message: summaryText,
      });
    } catch {
      // Ignore Share dismissal
    }
    setToastText(t("attendance.summaryReady", { name: wardDisplayName }));
  };

  const renderStatusPill = (status: string) => {
    const norm = normalizeStatusCategory(status);
    if (norm === "ABSENT") {
      return (
        <View style={[styles.statusPill, { backgroundColor: tokens.pillAbsent.bg }]}>
          <X size={13} color={tokens.pillAbsent.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillAbsent.fg }]}>
            {t("campus.absent")}
          </Text>
        </View>
      );
    }
    if (norm === "LEAVE") {
      return (
        <View style={[styles.statusPill, { backgroundColor: tokens.pillLeave.bg }]}>
          <Clock size={13} color={tokens.pillLeave.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillLeave.fg }]}>
            {t("campus.leave")}
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.statusPill, { backgroundColor: tokens.pillPresent.bg }]}>
        <Check size={13} color={tokens.pillPresent.fg} strokeWidth={2.5} />
        <Text style={[styles.statusPillText, { color: tokens.pillPresent.fg }]}>
          {t("campus.present")}
        </Text>
      </View>
    );
  };

  const tabs: Array<{ key: AttendanceTabKey; label: string }> = [
    { key: "overview", label: t("attendance.overviewTab") },
    { key: "calendar", label: t("attendance.calendarTab") },
    { key: "records", label: t("attendance.recordsTab") },
    { key: "reports", label: t("attendance.reportsTab") },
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
        {/* Top Purple-Blue Gradient Header */}
        <LinearGradient
          colors={tokens.headerGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.headerContainer}
        >
          <Svg
            viewBox="0 0 390 190"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id="attHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#00D9FF" stopOpacity={0.75} />
                <Stop offset="50%" stopColor="#E83CFF" stopOpacity={0.85} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.9} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d="M0 165 C 95 158, 175 128, 240 98 C 298 72, 348 70, 390 86 L 390 190 L 0 190 Z"
              fill="#6815F5"
              fillOpacity={0.24}
            />
            <Path
              d="M0 165 C 95 158, 175 128, 240 98 C 298 72, 348 70, 390 86"
              fill="none"
              stroke="url(#attHdrWave)"
              strokeWidth={2}
            />
            <Path
              d="M180 185 C 245 155, 315 112, 390 116"
              fill="none"
              stroke="#00D9FF"
              strokeOpacity={0.45}
              strokeWidth={1.2}
            />
          </Svg>

          <SafeAreaView edges={["top"]}>
            <View style={styles.topAppBar}>
              <Pressable
                onPress={onBack}
                accessibilityRole="button"
                accessibilityLabel={t("notifications.backToDashboard")}
                hitSlop={10}
                style={styles.backBtn}
              >
                <ArrowLeft size={22} color="#FFFFFF" />
              </Pressable>

              <View style={styles.headerSpacer} />
            </View>

            <View style={styles.headingRow}>
              <CalendarCheck size={28} color="#FFFFFF" />
              <Text style={styles.headingTitle}>{t("attendance.title")}</Text>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Overlapping Student Glass Switcher Card */}
        <View style={styles.overlapWrap}>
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
              {selectedChild?.photoUrl ? (
                <Image
                  source={{ uri: selectedChild.photoUrl }}
                  alt={wardDisplayName}
                  style={styles.avatarImg}
                />
              ) : (
                <LinearGradient
                  colors={tokens.activeTabGradient}
                  style={styles.avatarFallback}
                >
                  <Text style={styles.avatarInitials}>
                    {getInitials(wardDisplayName)}
                  </Text>
                </LinearGradient>
              )}
              <View style={styles.studentInfoCol}>
                <Text
                  style={[styles.studentName, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {wardDisplayName}
                </Text>
                {wardMeta ? (
                  <Text
                    style={[styles.studentMeta, { color: tokens.textAccent }]}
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
                {
                  backgroundColor: tokens.cardBg,
                  borderColor: tokens.cardBorder,
                },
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
                      setSelectedDayNum(null);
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
                    {isSel ? (
                      <CheckCircle2 size={20} color="#6815F5" />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {loading ? (
            <View style={styles.loaderWrap}>
              <ActivityIndicator size="large" color="#6815F5" />
            </View>
          ) : null}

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

          {/* Segmented Attendance Tabs */}
          <View
            style={[
              styles.segmentedBar,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
            accessibilityRole="tablist"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={styles.tabTouch}
                >
                  {active ? (
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.tabActivePill}
                    >
                      <Text style={styles.tabActiveText} numberOfLines={1}>
                        {tab.label}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.tabInactiveInner}>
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

          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" ? (
            <Animated.View style={[styles.tabStack, tabMotion]}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("attendance.thisMonthOverview")}
                </Text>

                <Pressable
                  onPress={() => setMonthModalOpen(true)}
                  accessibilityRole="button"
                  style={[
                    styles.monthChip,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <Calendar size={14} color={tokens.textAccent} />
                  <Text style={[styles.monthChipText, { color: tokens.textPrimary }]}>
                    {formatMonthLabel(activeMonthKey, locale, false)}
                  </Text>
                  <ChevronDown size={15} color={tokens.textPrimary} />
                </Pressable>
              </View>

              {/* Monthly Attendance Summary Card with Donut Chart */}
              <View
                style={[
                  styles.dashCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                <View style={styles.donutSplitRow}>
                  {/* Circular Donut Chart */}
                  <View style={styles.donutWrap}>
                    <Svg width={126} height={126} viewBox="0 0 120 120">
                      <G transform="rotate(-90 60 60)">
                        <Circle
                          cx={60}
                          cy={60}
                          r={DONUT_RADIUS}
                          fill="none"
                          stroke={tokens.donutTrack}
                          strokeWidth={14}
                        />
                        {presentLen > 0 ? (
                          <Circle
                            cx={60}
                            cy={60}
                            r={DONUT_RADIUS}
                            fill="none"
                            stroke={tokens.donutPresent}
                            strokeWidth={14}
                            strokeDasharray={`${presentLen.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                            strokeDashoffset={0}
                          />
                        ) : null}
                        {absentLen > 0 ? (
                          <Circle
                            cx={60}
                            cy={60}
                            r={DONUT_RADIUS}
                            fill="none"
                            stroke={tokens.donutAbsent}
                            strokeWidth={14}
                            strokeDasharray={`${absentLen.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                            strokeDashoffset={-presentLen}
                          />
                        ) : null}
                        {leaveLen > 0 ? (
                          <Circle
                            cx={60}
                            cy={60}
                            r={DONUT_RADIUS}
                            fill="none"
                            stroke={tokens.donutLeave}
                            strokeWidth={14}
                            strokeDasharray={`${leaveLen.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                            strokeDashoffset={-(presentLen + absentLen)}
                          />
                        ) : null}
                      </G>
                    </Svg>
                    <View style={styles.donutCenterText}>
                      <Text style={[styles.donutPctText, { color: tokens.textPrimary }]}>
                        {displayPct}%
                      </Text>
                      <Text style={[styles.donutSubText, { color: tokens.textMuted }]}>
                        {t("attendance.title")}
                      </Text>
                    </View>
                  </View>

                  {/* Right Breakdown List */}
                  <View
                    style={[
                      styles.breakdownCol,
                      { borderLeftColor: tokens.divider },
                    ]}
                  >
                    <View style={[styles.breakdownRow, { borderBottomColor: tokens.divider }]}>
                      <View style={styles.dotLabel}>
                        <View style={[styles.dot, { backgroundColor: tokens.dotPresent }]} />
                        <Text style={[styles.breakdownLabel, { color: tokens.textPrimary }]}>
                          {t("campus.present")}
                        </Text>
                      </View>
                      <Text style={[styles.breakdownValue, { color: tokens.textPrimary }]}>
                        {presentCount}
                      </Text>
                    </View>

                    <View style={[styles.breakdownRow, { borderBottomColor: tokens.divider }]}>
                      <View style={styles.dotLabel}>
                        <View style={[styles.dot, { backgroundColor: tokens.dotAbsent }]} />
                        <Text style={[styles.breakdownLabel, { color: tokens.textPrimary }]}>
                          {t("campus.absent")}
                        </Text>
                      </View>
                      <Text style={[styles.breakdownValue, { color: tokens.textPrimary }]}>
                        {absentCount}
                      </Text>
                    </View>

                    <View style={[styles.breakdownRow, { borderBottomColor: tokens.divider }]}>
                      <View style={styles.dotLabel}>
                        <View style={[styles.dot, { backgroundColor: tokens.dotLeave }]} />
                        <Text style={[styles.breakdownLabel, { color: tokens.textPrimary }]}>
                          {t("campus.leave")}
                        </Text>
                      </View>
                      <Text style={[styles.breakdownValue, { color: tokens.textPrimary }]}>
                        {leaveCount}
                      </Text>
                    </View>

                    <View style={styles.breakdownRowLast}>
                      <View style={styles.dotLabel}>
                        <View style={[styles.dot, { backgroundColor: tokens.dotTotal }]} />
                        <Text style={[styles.breakdownLabel, { color: tokens.textPrimary }]}>
                          {t("attendance.totalDays")}
                        </Text>
                      </View>
                      <Text style={[styles.breakdownValue, { color: tokens.textPrimary }]}>
                        {totalCount}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Attendance Status Banner */}
                <LinearGradient
                  colors={
                    isStatusGood
                      ? tokens.bannerGoodGradient
                      : tokens.bannerWarnGradient
                  }
                  style={[
                    styles.statusBanner,
                    {
                      borderColor: isStatusGood
                        ? tokens.bannerGoodBorder
                        : tokens.bannerWarnBorder,
                    },
                  ]}
                >
                  {isStatusGood ? (
                    <BadgeCheck size={26} color={tokens.bannerGoodIcon} />
                  ) : (
                    <Info size={26} color={tokens.bannerWarnIcon} />
                  )}
                  <View style={styles.bannerCopy}>
                    <Text style={[styles.bannerHeading, { color: tokens.textPrimary }]}>
                      {t("attendance.statusLabel")}
                    </Text>
                    <Text style={[styles.bannerSub, { color: tokens.textMuted }]}>
                      {isStatusGood
                        ? t("attendance.statusExcellent")
                        : t("attendance.statusNeedsAttention")}
                    </Text>
                  </View>
                </LinearGradient>
              </View>

              {/* Recent Attendance List */}
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("attendance.recentAttendance")}
                </Text>
                <Pressable
                  onPress={() => setActiveTab("records")}
                  accessibilityRole="button"
                  style={styles.viewAllBtn}
                >
                  <Text style={[styles.viewAllText, { color: tokens.textAccent }]}>
                    {t("attendance.viewAll")}
                  </Text>
                  <ArrowRight size={15} color={tokens.textAccent} />
                </Pressable>
              </View>

              {monthRecords.length === 0 ? (
                <View
                  style={[
                    styles.dashCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <Text style={[styles.mutedText, { color: tokens.textMuted }]}>
                    {t("common.noData")}
                  </Text>
                </View>
              ) : (
                monthRecords.slice(0, 5).map((rec) => (
                  <View
                    key={rec.id}
                    style={[
                      styles.recordRowCard,
                      { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <View style={styles.recordLeft}>
                      <CalendarCheck size={19} color={tokens.textAccent} />
                      <Text
                        style={[styles.recordDateText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {formatRecordDate(rec.date, locale)}
                      </Text>
                    </View>
                    {renderStatusPill(rec.status)}
                  </View>
                ))
              )}
            </Animated.View>
          ) : null}

          {/* TAB 2: CALENDAR */}
          {activeTab === "calendar" ? (
            <Animated.View style={[styles.tabStack, tabMotion]}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {formatMonthLabel(activeMonthKey, locale, true)}
                </Text>
                <View style={styles.legendRow}>
                  <View style={[styles.legendPill, { backgroundColor: tokens.pillPresent.bg }]}>
                    <Text style={[styles.legendPillText, { color: tokens.pillPresent.fg }]}>
                      {t("attendance.shortPresent")}
                    </Text>
                  </View>
                  <View style={[styles.legendPill, { backgroundColor: tokens.pillAbsent.bg }]}>
                    <Text style={[styles.legendPillText, { color: tokens.pillAbsent.fg }]}>
                      {t("attendance.shortAbsent")}
                    </Text>
                  </View>
                  <View style={[styles.legendPill, { backgroundColor: tokens.pillLeave.bg }]}>
                    <Text style={[styles.legendPillText, { color: tokens.pillLeave.fg }]}>
                      {t("attendance.shortLeave")}
                    </Text>
                  </View>
                </View>
              </View>

              <View
                style={[
                  styles.dashCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                <View style={styles.weekHeaderRow}>
                  {[
                    t("attendance.mon"),
                    t("attendance.tue"),
                    t("attendance.wed"),
                    t("attendance.thu"),
                    t("attendance.fri"),
                    t("attendance.sat"),
                    t("attendance.sun"),
                  ].map((dayLabel, i) => (
                    <Text
                      key={dayLabel}
                      style={[
                        styles.weekDayText,
                        { color: i >= 5 ? tokens.textMuted : tokens.textAccent },
                      ]}
                    >
                      {dayLabel}
                    </Text>
                  ))}
                </View>

                <View style={styles.calendarGrid}>
                  {Array.from({ length: calendarMeta.startOffset }).map((_, idx) => (
                    <View key={`empty-${idx}`} style={styles.calCellWrap} />
                  ))}

                  {Array.from({ length: calendarMeta.daysInMonth }).map((_, idx) => {
                    const day = idx + 1;
                    const col = (calendarMeta.startOffset + idx) % 7;
                    const isWeekend = col === 5 || col === 6;
                    const rec = calendarMeta.dayRecordMap.get(day);
                    let tone = tokens.pillWeekend;
                    if (rec) {
                      const norm = normalizeStatusCategory(rec.status);
                      tone =
                        norm === "ABSENT"
                          ? tokens.pillAbsent
                          : norm === "LEAVE"
                            ? tokens.pillLeave
                            : tokens.pillPresent;
                    } else if (!isWeekend) {
                      tone = tokens.pillHoliday;
                    }
                    const selected = defaultSelectedDay === day;

                    return (
                      <View key={`day-${day}`} style={styles.calCellWrap}>
                        <Pressable
                          onPress={() => setSelectedDayNum(day)}
                          style={[
                            styles.calCell,
                            {
                              backgroundColor: tone.bg,
                              borderColor: selected ? "#6815F5" : tone.border,
                              borderWidth: selected ? 2 : 1,
                            },
                          ]}
                        >
                          <Text style={[styles.calCellText, { color: tone.fg }]}>
                            {day}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Selected Day Detail Card */}
              <View
                style={[
                  styles.dashCard,
                  styles.dayDetailRow,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                <View style={styles.dayDetailLeft}>
                  <View style={styles.dayIconBox}>
                    <FileText size={19} color="#6815F5" />
                  </View>
                  <View style={styles.dayTextWrap}>
                    <Text style={[styles.recordDateText, { color: tokens.textPrimary }]}>
                      {selectedDayRecord
                        ? formatRecordDate(selectedDayRecord.date, locale)
                        : `${String(defaultSelectedDay).padStart(2, "0")} ${formatMonthLabel(activeMonthKey, locale, false)}`}
                    </Text>
                    <Text style={[styles.mutedText, { color: tokens.textMuted }]}>
                      {selectedDayRecord
                        ? selectedDayRecord.remarks || t("attendance.checkedInNote")
                        : selectedDayIsWeekend
                          ? t("attendance.weekendNote")
                          : t("attendance.scheduledNote")}
                    </Text>
                  </View>
                </View>
                {selectedDayRecord ? (
                  renderStatusPill(selectedDayRecord.status)
                ) : (
                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: selectedDayIsWeekend
                          ? tokens.pillHoliday.bg
                          : tokens.pillWeekend.bg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        {
                          color: selectedDayIsWeekend
                            ? tokens.pillHoliday.fg
                            : tokens.pillWeekend.fg,
                        },
                      ]}
                    >
                      {selectedDayIsWeekend
                        ? t("attendance.holidayBadge")
                        : t("attendance.unmarkedBadge")}
                    </Text>
                  </View>
                )}
              </View>
            </Animated.View>
          ) : null}

          {/* TAB 3: RECORDS */}
          {activeTab === "records" ? (
            <Animated.View style={[styles.tabStack, tabMotion]}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("attendance.attendanceLog")}
                </Text>
                <Text style={[styles.recordsCountText, { color: tokens.textAccent }]}>
                  {t("attendance.recordsCount", { count: filteredRecords.length })}
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterPillsRow}
              >
                {(
                  [
                    { key: "All", label: t("notifications.filterAll") },
                    { key: "PRESENT", label: t("campus.present") },
                    { key: "ABSENT", label: t("campus.absent") },
                    { key: "LEAVE", label: t("campus.leave") },
                  ] as const
                ).map((pill) => {
                  const selected = recordFilter === pill.key;
                  if (selected) {
                    return (
                      <Pressable
                        key={pill.key}
                        onPress={() => setRecordFilter(pill.key)}
                      >
                        <LinearGradient
                          colors={tokens.activeTabGradient}
                          style={styles.filterPillActive}
                        >
                          <Text style={styles.filterPillActiveText}>{pill.label}</Text>
                        </LinearGradient>
                      </Pressable>
                    );
                  }
                  return (
                    <Pressable
                      key={pill.key}
                      onPress={() => setRecordFilter(pill.key)}
                      style={[
                        styles.filterPillInactive,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillInactiveText,
                          { color: tokens.textPrimary },
                        ]}
                      >
                        {pill.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {filteredRecords.length === 0 ? (
                <View
                  style={[
                    styles.dashCard,
                    styles.emptyFilterCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <CalendarX size={30} color={tokens.textAccent} />
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {t("attendance.noRecordsFilter", {
                      month: formatMonthLabel(activeMonthKey, locale, false),
                    })}
                  </Text>
                </View>
              ) : (
                filteredRecords.map((rec) => (
                  <View
                    key={rec.id}
                    style={[
                      styles.recordRowCard,
                      { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <View style={styles.recordLeft}>
                      <CalendarCheck size={19} color={tokens.textAccent} />
                      <View style={styles.dayTextWrap}>
                        <Text
                          style={[styles.recordDateText, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {formatRecordDate(rec.date, locale)}
                        </Text>
                        {rec.remarks ? (
                          <Text
                            style={[styles.mutedText, { color: tokens.textMuted }]}
                            numberOfLines={1}
                          >
                            {rec.remarks}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    {renderStatusPill(rec.status)}
                  </View>
                ))
              )}
            </Animated.View>
          ) : null}

          {/* TAB 4: REPORTS */}
          {activeTab === "reports" ? (
            <Animated.View style={[styles.tabStack, tabMotion]}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("attendance.termReport")}
                </Text>
                {selectedChild?.currentAcademicYear ? (
                  <Text style={[styles.recordsCountText, { color: tokens.textAccent }]}>
                    {selectedChild.currentAcademicYear}
                  </Text>
                ) : null}
              </View>

              <View
                style={[
                  styles.dashCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.bannerHeading, { color: tokens.textPrimary }]}>
                    {t("attendance.monthlyComparison")}
                  </Text>
                  <View
                    style={[
                      styles.statusPill,
                      { backgroundColor: tokens.pillPresent.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        { color: tokens.pillPresent.fg },
                      ]}
                    >
                      {t("attendance.avgBadge", { pct: termAvgPct })}
                    </Text>
                  </View>
                </View>

                <View style={styles.barsList}>
                  {monthOptions.map((m, idx) => {
                    const pct = Math.min(100, Math.max(0, Math.round(m.attendancePct)));
                    return (
                      <View key={m.monthKey} style={styles.barItem}>
                        <View style={styles.sectionHeaderRow}>
                          <Text style={[styles.recordDateText, { color: tokens.textPrimary }]}>
                            {formatMonthLabel(m.monthKey, locale, true)}
                          </Text>
                          <Text style={[styles.breakdownValue, { color: tokens.textPrimary }]}>
                            {pct}%
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.barTrack,
                            { backgroundColor: tokens.barTrackBg },
                          ]}
                        >
                          <LinearGradient
                            colors={
                              idx % 2 === 1
                                ? ["#22C55E", "#16A34A"]
                                : tokens.activeTabGradient
                            }
                            start={{ x: 0, y: 0.5 }}
                            end={{ x: 1, y: 0.5 }}
                            style={[styles.barFill, { width: `${pct}%` }]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              <Pressable onPress={() => void handleDownloadSummary()}>
                <LinearGradient
                  colors={tokens.activeTabGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.downloadCta}
                >
                  <Download size={19} color="#FFFFFF" />
                  <Text style={styles.downloadCtaText}>
                    {t("attendance.downloadSummary")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </Animated.View>
          ) : null}
        </Animated.View>
      </ScrollView>

      {/* Month Picker Modal */}
      <Modal
        visible={monthModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMonthModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("attendance.thisMonthOverview")}
              </Text>
              <Pressable onPress={() => setMonthModalOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.monthList}>
              {monthOptions.map((m) => {
                const isSel = m.monthKey === activeMonthKey;
                return (
                  <Pressable
                    key={m.monthKey}
                    onPress={() => {
                      setSelectedMonthKey(m.monthKey);
                      setMonthModalOpen(false);
                      setSelectedDayNum(null);
                    }}
                    style={[
                      styles.monthOptionRow,
                      {
                        backgroundColor: isSel
                          ? "rgba(104, 21, 245, 0.12)"
                          : "transparent",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.recordDateText, { color: tokens.textPrimary }]}>
                      {formatMonthLabel(m.monthKey, locale, true)}
                    </Text>
                    <Text style={[styles.recordsCountText, { color: tokens.textAccent }]}>
                      {Math.round(m.attendancePct)}%
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Confirmation Toast */}
      {toastText ? (
        <View style={styles.toastBanner}>
          <CheckCircle2 size={16} color="#00D9FF" />
          <Text style={styles.toastText}>{toastText}</Text>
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
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  brandCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  brandSub: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 11,
  },
  headerSpacer: { width: 38 },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 4,
  },
  headingTitle: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  overlapWrap: {
    paddingHorizontal: SPACING.lg,
    marginTop: -26,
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
    gap: SPACING.sm,
    shadowColor: "#080B63",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 4,
  },
  studentLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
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
  avatarInitials: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  studentInfoCol: { flex: 1 },
  studentName: { fontSize: 17, fontWeight: "800" },
  studentMeta: { fontSize: 13, fontWeight: "600", marginTop: 2 },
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
  mainBody: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  loaderWrap: { paddingVertical: 20, alignItems: "center" },
  segmentedBar: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    flexDirection: "row",
    gap: 4,
  },
  tabTouch: { flex: 1 },
  tabActivePill: {
    borderRadius: RADII.pill,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  tabActiveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabInactiveInner: {
    borderRadius: RADII.pill,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  tabInactiveText: { fontSize: 12, fontWeight: "600" },
  tabStack: { gap: SPACING.md },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitle: { fontSize: 17, fontWeight: "800" },
  monthChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  monthChipText: { fontSize: 12, fontWeight: "700" },
  dashCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  donutSplitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  donutWrap: {
    width: 126,
    height: 126,
    alignItems: "center",
    justifyContent: "center",
  },
  donutCenterText: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  donutPctText: { fontSize: 22, fontWeight: "800" },
  donutSubText: { fontSize: 11, fontWeight: "600", marginTop: 1 },
  breakdownCol: {
    flex: 1,
    borderLeftWidth: 1,
    paddingLeft: SPACING.md,
  },
  breakdownRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  breakdownRowLast: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 6,
  },
  dotLabel: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  breakdownLabel: { fontSize: 13, fontWeight: "500" },
  breakdownValue: { fontSize: 15, fontWeight: "800" },
  statusBanner: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerCopy: { flex: 1, gap: 2 },
  bannerHeading: { fontSize: 15, fontWeight: "800" },
  bannerSub: { fontSize: 13, lineHeight: 18 },
  viewAllBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  viewAllText: { fontSize: 12, fontWeight: "700" },
  recordRowCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  recordLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  recordDateText: { fontSize: 14, fontWeight: "700" },
  mutedText: { fontSize: 12, lineHeight: 17 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  statusPillText: { fontSize: 12, fontWeight: "700" },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendPill: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 4 },
  legendPillText: { fontSize: 11, fontWeight: "700" },
  weekHeaderRow: { flexDirection: "row" },
  weekDayText: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  calCellWrap: {
    width: "14.285%",
    padding: 3,
  },
  calCell: {
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  calCellText: { fontSize: 12, fontWeight: "700" },
  dayDetailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  dayDetailLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  dayIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "rgba(104, 21, 245, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  dayTextWrap: { flex: 1, gap: 2 },
  recordsCountText: { fontSize: 12, fontWeight: "700" },
  filterPillsRow: { gap: 8, paddingVertical: 2 },
  filterPillActive: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterPillActiveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  filterPillInactive: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterPillInactiveText: { fontSize: 12, fontWeight: "600" },
  emptyFilterCard: { alignItems: "center", paddingVertical: SPACING.xxl },
  barsList: { gap: 14 },
  barItem: { gap: 6 },
  barTrack: {
    width: "100%",
    height: 10,
    borderRadius: 5,
    overflow: "hidden",
  },
  barFill: { height: "100%", borderRadius: 5 },
  downloadCta: {
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: SPACING.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#6815F5",
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 5,
  },
  downloadCtaText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.lg,
  },
  modalCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  monthList: { gap: 8 },
  monthOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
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
