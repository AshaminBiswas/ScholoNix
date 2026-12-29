import React, { startTransition, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  Calendar,
  CalendarOff,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Coffee,
  DoorOpen,
  FlaskConical,
  FolderOpen,
  Globe,
  Laptop,
  Layers,
  Music,
  Palette,
  Search,
  User,
  Users,
  X,
} from "lucide-react-native";
import type {
  AcademicsSubjectColorKey,
  AcademicsThemeTokens,
  MobileLocale,
  PortalEventItem,
  PortalTimetableSlotItem,
} from "@scholonix/mobile-shared";
import { AcademicDatePickerModal, formatIsoDate } from "./academics-date-modal";
import { USE_NATIVE_DRIVER, useSmoothKeyTransition } from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

export type RoutineTabKey = "daily" | "weekly" | "subject";
type WeekDayCode = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT";

const WEEK_DAYS: ReadonlyArray<{ code: WeekDayCode; shortLabel: string; fullName: string }> = [
  { code: "MON", shortLabel: "Mon", fullName: "Monday" },
  { code: "TUE", shortLabel: "Tue", fullName: "Tuesday" },
  { code: "WED", shortLabel: "Wed", fullName: "Wednesday" },
  { code: "THU", shortLabel: "Thu", fullName: "Thursday" },
  { code: "FRI", shortLabel: "Fri", fullName: "Friday" },
  { code: "SAT", shortLabel: "Sat", fullName: "Saturday" },
];

export interface AcademicsRoutineSectionProps {
  tokens: AcademicsThemeTokens;
  locale: MobileLocale;
  classBadgeLabel: string;
  timetableSlots: PortalTimetableSlotItem[];
  subjectTopicsMap?: Record<string, string>;
  upcomingEvents?: PortalEventItem[];
  onOpenStudyMaterial?: (subjectName: string) => void;
  onOpenHomework?: (subjectName: string) => void;
  onBack: () => void;
  isFocused?: boolean;
}

type RoutineListRow =
  | {
      kind: "period";
      id: string;
      periodNumber: number;
      startTime: string;
      endTime: string;
      timeRange: string;
      subjectName: string;
      topic: string;
      teacherName: string | null;
      roomNumber: string | null;
      colorKey: AcademicsSubjectColorKey;
    }
  | {
      kind: "break";
      id: string;
      startTime: string;
      endTime: string;
      timeRange: string;
    };

function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

function format12Hour(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return hhmm;
  const h24 = Number(m[1]);
  const min = m[2];
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${min} ${suffix}`;
}

function formatDurationMinutes(totalMinutes: number): string {
  if (totalMinutes <= 0) return "0m";
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function normalizeDayCode(raw: string): WeekDayCode | "SUN" | null {
  const up = raw.trim().toUpperCase();
  if (up.startsWith("MON")) return "MON";
  if (up.startsWith("TUE")) return "TUE";
  if (up.startsWith("WED")) return "WED";
  if (up.startsWith("THU")) return "THU";
  if (up.startsWith("FRI")) return "FRI";
  if (up.startsWith("SAT")) return "SAT";
  if (up.startsWith("SUN")) return "SUN";
  return null;
}

function resolveSubjectColorKey(subject: string, idx: number): AcademicsSubjectColorKey {
  const lower = subject.toLowerCase();
  if (lower.includes("eng") || lower.includes("lit")) return "blue";
  if (lower.includes("math") || lower.includes("alg") || lower.includes("geom")) return "pink";
  if (lower.includes("sci") || lower.includes("bio") || lower.includes("chem") || lower.includes("phys")) {
    return "green";
  }
  if (lower.includes("soc") || lower.includes("hist") || lower.includes("geog") || lower.includes("hin")) {
    return "purple";
  }
  if (lower.includes("art") || lower.includes("draw") || lower.includes("craft")) return "cyan";
  if (lower.includes("pe") || lower.includes("phys") || lower.includes("sport") || lower.includes("yoga")) {
    return "teal";
  }
  if (lower.includes("music")) return "pink";
  const cycle: AcademicsSubjectColorKey[] = ["blue", "pink", "green", "purple", "cyan", "teal", "orange"];
  return cycle[idx % cycle.length] ?? "purple";
}

function renderSubjectIcon(subject: string, color: string, size = 18): React.ReactNode {
  const lower = subject.toLowerCase();
  if (lower.includes("math") || lower.includes("alg") || lower.includes("geom")) {
    return <Calculator size={size} color={color} />;
  }
  if (lower.includes("sci") || lower.includes("bio") || lower.includes("chem") || lower.includes("phys")) {
    return <FlaskConical size={size} color={color} />;
  }
  if (lower.includes("soc") || lower.includes("hist") || lower.includes("geog")) {
    return <Globe size={size} color={color} />;
  }
  if (lower.includes("comp") || lower.includes("coding") || lower.includes("it")) {
    return <Laptop size={size} color={color} />;
  }
  if (lower.includes("art") || lower.includes("draw") || lower.includes("craft")) {
    return <Palette size={size} color={color} />;
  }
  if (lower.includes("music")) {
    return <Music size={size} color={color} />;
  }
  if (lower.includes("physical") || lower.includes("sport") || lower === "pe") {
    return <Activity size={size} color={color} />;
  }
  return <BookOpen size={size} color={color} />;
}

function RoutineCalendarClockSvg() {
  return (
    <Svg width={64} height={54} viewBox="0 0 68 58" fill="none">
      <Rect x="6" y="10" width="46" height="38" rx="7" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="1.5" />
      <Rect x="6" y="10" width="46" height="11" rx="5" fill="#6815F5" />
      <Rect x="16" y="6" width="4" height="8" rx="2" fill="#4310C8" />
      <Rect x="27" y="6" width="4" height="8" rx="2" fill="#4310C8" />
      <Rect x="38" y="6" width="4" height="8" rx="2" fill="#4310C8" />
      <Rect x="13" y="25" width="7" height="6" rx="1.5" fill="#E0E7FF" />
      <Rect x="24" y="25" width="7" height="6" rx="1.5" fill="#E0E7FF" />
      <Rect x="35" y="25" width="7" height="6" rx="1.5" fill="#E0E7FF" />
      <Circle cx="48" cy="40" r="11" fill="#4310C8" />
      <Circle cx="48" cy="40" r="8.5" fill="#FDE047" />
      <Path d="M48 35V40L51.5 42" stroke="#171638" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function buildRowsWithBreaks(
  slots: PortalTimetableSlotItem[],
  topicsMap: Record<string, string>,
): {
  rows: RoutineListRow[];
  periodCount: number;
  timingLabel: string;
  breakLabel: string;
  roomLabel: string;
  totalMinutes: number;
} {
  const sorted = [...slots].sort((a, b) => {
    if (a.periodNumber !== b.periodNumber) return a.periodNumber - b.periodNumber;
    return toMinutes(a.startTime) - toMinutes(b.startTime);
  });

  if (sorted.length === 0) {
    return {
      rows: [],
      periodCount: 0,
      timingLabel: "—",
      breakLabel: "—",
      roomLabel: "—",
      totalMinutes: 0,
    };
  }

  const rows: RoutineListRow[] = [];
  let detectedBreak: string | null = null;
  let totalMinutes = 0;
  const roomFreq = new Map<string, number>();

  sorted.forEach((slot, idx) => {
    const startMin = toMinutes(slot.startTime);
    const endMin = toMinutes(slot.endTime);
    if (endMin > startMin) totalMinutes += endMin - startMin;

    const cleanRoom = slot.roomNumber?.trim();
    if (cleanRoom) {
      roomFreq.set(cleanRoom, (roomFreq.get(cleanRoom) ?? 0) + 1);
    }

    if (idx > 0) {
      const prev = sorted[idx - 1]!;
      const prevEndMin = toMinutes(prev.endTime);
      if (startMin - prevEndMin >= 15) {
        const bRange = `${format12Hour(prev.endTime)} – ${format12Hour(slot.startTime)}`;
        if (!detectedBreak) detectedBreak = format12Hour(prev.endTime);
        rows.push({
          kind: "break",
          id: `break-${prev.id}-${slot.id}`,
          startTime: prev.endTime,
          endTime: slot.startTime,
          timeRange: bRange,
        });
      }
    }

    const subjKey = slot.subjectName.trim().toLowerCase();
    rows.push({
      kind: "period",
      id: slot.id,
      periodNumber: slot.periodNumber,
      startTime: slot.startTime,
      endTime: slot.endTime,
      timeRange: `${format12Hour(slot.startTime)} – ${format12Hour(slot.endTime)}`,
      subjectName: slot.subjectName,
      topic: topicsMap[subjKey] || slot.className || "Regular Session",
      teacherName: slot.teacherName ?? null,
      roomNumber: cleanRoom || null,
      colorKey: resolveSubjectColorKey(slot.subjectName, idx),
    });
  });

  let topRoom = "—";
  let topCount = 0;
  for (const [room, count] of roomFreq.entries()) {
    if (count > topCount) {
      topRoom = room;
      topCount = count;
    }
  }

  const firstStart = format12Hour(sorted[0]!.startTime);
  const lastEnd = format12Hour(sorted[sorted.length - 1]!.endTime);

  return {
    rows,
    periodCount: sorted.length,
    timingLabel: `${firstStart} – ${lastEnd}`,
    breakLabel: detectedBreak ?? "—",
    roomLabel: topRoom,
    totalMinutes,
  };
}

export function AcademicsRoutineSection({
  tokens,
  locale,
  classBadgeLabel,
  timetableSlots,
  subjectTopicsMap = {},
  upcomingEvents = [],
  onOpenStudyMaterial,
  onOpenHomework,
  onBack,
  isFocused = true,
}: AcademicsRoutineSectionProps) {
  const { t } = useTranslation();
  const isRtl = locale === "ar";
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  const today = useMemo(() => new Date(), []);
  const todayIso = formatIsoDate(today.getFullYear(), today.getMonth(), today.getDate());
  const defaultWeekdayCode: WeekDayCode = useMemo(() => {
    const idx = today.getDay(); // 0=Sun..6=Sat
    const map: Record<number, WeekDayCode> = {
      1: "MON",
      2: "TUE",
      3: "WED",
      4: "THU",
      5: "FRI",
      6: "SAT",
    };
    return map[idx] ?? "MON";
  }, [today]);

  const [activeTab, setActiveTab] = useState<RoutineTabKey>("daily");
  const [selectedDateIso, setSelectedDateIso] = useState(todayIso);
  const [selectedWeekDay, setSelectedWeekDay] = useState<WeekDayCode>(defaultWeekdayCode);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState("");
  const [modalPeriod, setModalPeriod] = useState<Extract<RoutineListRow, { kind: "period" }> | null>(
    null,
  );

  const tabAnim = useSmoothKeyTransition(`${activeTab}-${selectedDateIso}-${selectedWeekDay}`, 6);
  const modalSheetAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (modalPeriod) {
      modalSheetAnim.setValue(0);
      Animated.timing(modalSheetAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }
  }, [modalPeriod, modalSheetAnim]);

  useHardwareBack(() => {
    if (modalPeriod) {
      setModalPeriod(null);
      return true;
    }
    if (dateModalOpen) {
      setDateModalOpen(false);
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedDateIso.split("-").map(Number);
    return new Date(y || today.getFullYear(), (m || 1) - 1, d || 1);
  }, [selectedDateIso, today]);

  const selectedDateWeekday = useMemo<WeekDayCode | "SUN">(() => {
    const map: Record<number, WeekDayCode | "SUN"> = {
      0: "SUN",
      1: "MON",
      2: "TUE",
      3: "WED",
      4: "THU",
      5: "FRI",
      6: "SAT",
    };
    return map[selectedDateObj.getDay()] ?? "MON";
  }, [selectedDateObj]);

  const isHolidayDate = useMemo(() => {
    if (selectedDateWeekday === "SUN") return true;
    return upcomingEvents.some((ev) => {
      const evIso = ev.startDate.slice(0, 10);
      const isHolidayType = ev.eventType.toUpperCase().includes("HOLIDAY");
      return isHolidayType && evIso === selectedDateIso;
    });
  }, [selectedDateIso, selectedDateWeekday, upcomingEvents]);

  const dailySummary = useMemo(() => {
    if (isHolidayDate) {
      return {
        rows: [] as RoutineListRow[],
        periodCount: 0,
        timingLabel: "—",
        breakLabel: "—",
        roomLabel: "—",
        totalMinutes: 0,
      };
    }
    const daySlots = timetableSlots.filter(
      (s) => normalizeDayCode(s.dayOfWeek) === selectedDateWeekday,
    );
    return buildRowsWithBreaks(daySlots, subjectTopicsMap);
  }, [isHolidayDate, selectedDateWeekday, subjectTopicsMap, timetableSlots]);

  const weeklySummary = useMemo(() => {
    const daySlots = timetableSlots.filter(
      (s) => normalizeDayCode(s.dayOfWeek) === selectedWeekDay,
    );
    return buildRowsWithBreaks(daySlots, subjectTopicsMap);
  }, [selectedWeekDay, subjectTopicsMap, timetableSlots]);

  const subjectWiseList = useMemo(() => {
    const map = new Map<
      string,
      {
        subjectName: string;
        teacherName: string | null;
        roomNumber: string | null;
        days: Set<string>;
        slots: PortalTimetableSlotItem[];
        colorKey: AcademicsSubjectColorKey;
      }
    >();

    timetableSlots.forEach((slot, idx) => {
      const sName = slot.subjectName.trim();
      if (!sName) return;
      const key = sName.toLowerCase();
      const dayCode = normalizeDayCode(slot.dayOfWeek);
      const dayShort =
        WEEK_DAYS.find((d) => d.code === dayCode)?.shortLabel ?? slot.dayOfWeek.slice(0, 3);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          subjectName: sName,
          teacherName: slot.teacherName ?? null,
          roomNumber: slot.roomNumber ?? null,
          days: new Set([dayShort]),
          slots: [slot],
          colorKey: resolveSubjectColorKey(sName, idx),
        });
      } else {
        if (!existing.teacherName && slot.teacherName) existing.teacherName = slot.teacherName;
        if (!existing.roomNumber && slot.roomNumber) existing.roomNumber = slot.roomNumber;
        existing.days.add(dayShort);
        existing.slots.push(slot);
      }
    });

    const q = subjectSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((item) => {
        if (!q) return true;
        return `${item.subjectName} ${item.teacherName ?? ""} ${item.roomNumber ?? ""}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  }, [subjectSearch, timetableSlots]);

  const formattedDateLabel = useMemo(() => {
    const localeTag = locale === "hi" ? "hi-IN" : locale === "bn" ? "bn-IN" : locale === "ar" ? "ar-EG" : "en-GB";
    try {
      const formatted = new Intl.DateTimeFormat(localeTag, {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(selectedDateObj);
      return selectedDateIso === todayIso
        ? `${t("academics.todayPrefix")}${formatted}`
        : formatted;
    } catch {
      return selectedDateIso;
    }
  }, [locale, selectedDateIso, selectedDateObj, t, todayIso]);

  const shiftSelectedDate = (delta: number) => {
    const next = new Date(selectedDateObj);
    next.setDate(next.getDate() + delta);
    setSelectedDateIso(formatIsoDate(next.getFullYear(), next.getMonth(), next.getDate()));
  };

  const switchTab = (next: RoutineTabKey) => {
    if (next === activeTab) return;
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    startTransition(() => {
      setActiveTab(next);
    });
  };

  const renderPeriodAndBreakRows = (rows: RoutineListRow[]) => {
    if (timetableSlots.length === 0) {
      return (
        <View
          style={[
            styles.emptyInnerBox,
            { backgroundColor: tokens.modalSummaryBg },
          ]}
        >
          <View
            style={[
              styles.emptyIconCircle,
              { backgroundColor: tokens.subjectTiles.purple.bg },
            ]}
          >
            <CalendarOff size={24} color={tokens.subjectTiles.purple.fg} />
          </View>
          <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
            {t("academics.noRoutineTitle")}
          </Text>
          <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
            {t("academics.noRoutineBody")}
          </Text>
        </View>
      );
    }

    if (rows.length === 0) {
      return (
        <View
          style={[
            styles.emptyInnerBox,
            { backgroundColor: tokens.modalSummaryBg },
          ]}
        >
          <View
            style={[
              styles.emptyIconCircle,
              { backgroundColor: tokens.subjectTiles.purple.bg },
            ]}
          >
            <CalendarOff size={24} color={tokens.subjectTiles.purple.fg} />
          </View>
          <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
            {t("academics.holidayTitle")}
          </Text>
          <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
            {t("academics.holidayBody")}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.rowsStack}>
        {rows.map((row) => {
          if (row.kind === "break") {
            return (
              <LinearGradient
                key={row.id}
                colors={tokens.breakBanner.gradient}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={[
                  styles.breakRow,
                  { borderColor: tokens.breakBanner.border },
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <View
                  style={[
                    styles.breakLeft,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.breakIconBox,
                      { backgroundColor: tokens.breakBanner.iconBg },
                    ]}
                  >
                    <Coffee size={16} color={tokens.breakBanner.iconFg} />
                  </View>
                  <View>
                    <Text style={[styles.breakTitle, { color: tokens.textPrimary }]}>
                      {t("academics.breakTimeLabel")}
                    </Text>
                    <Text style={[styles.breakSub, { color: tokens.textMuted }]}>
                      {t("academics.breakRefreshment")}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.breakTimeText, { color: tokens.textPrimary }]}>
                  {row.timeRange}
                </Text>
              </LinearGradient>
            );
          }

          const tile = tokens.subjectTiles[row.colorKey];
          return (
            <Pressable
              key={row.id}
              onPress={() => setModalPeriod(row)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.periodRowCard,
                {
                  backgroundColor: tokens.innerCardBg,
                  borderColor: tokens.innerCardBorder,
                  transform: [{ scale: pressed ? 0.99 : 1 }],
                },
                webNoOutline,
              ]}
            >
              <View
                style={[
                  styles.periodTopBar,
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <View
                  style={[
                    styles.periodTopLeft,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.periodBadge,
                      { backgroundColor: tokens.periodBadge.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.periodBadgeText,
                        { color: tokens.periodBadge.fg },
                      ]}
                    >
                      {t("academics.periodNum", { num: row.periodNumber })}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.timeInline,
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <Clock size={12} color={tokens.textRoyal} />
                    <Text style={[styles.timeText, { color: tokens.textMuted }]}>
                      {row.timeRange}
                    </Text>
                  </View>
                </View>
                {isRtl ? (
                  <ChevronLeft size={18} color={tokens.textRoyal} />
                ) : (
                  <ChevronRight size={18} color={tokens.textRoyal} />
                )}
              </View>

              <View
                style={[
                  styles.periodBottomRow,
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <View style={[styles.subjectTile, { backgroundColor: tile.bg }]}>
                  {renderSubjectIcon(row.subjectName, tile.fg, 18)}
                </View>
                <View style={styles.periodMiddleCol}>
                  <Text
                    style={[
                      styles.periodSubjectTitle,
                      { color: tokens.textPrimary, textAlign: isRtl ? "right" : "left" },
                    ]}
                    numberOfLines={1}
                  >
                    {row.subjectName}
                  </Text>
                  <Text
                    style={[
                      styles.periodTopicSub,
                      { color: tokens.textMuted, textAlign: isRtl ? "right" : "left" },
                    ]}
                    numberOfLines={1}
                  >
                    {row.topic}
                  </Text>
                </View>
                {row.teacherName ? (
                  <View
                    style={[
                      styles.teacherTagRow,
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <User size={12} color={tokens.textRoyal} />
                    <Text
                      style={[styles.teacherTagText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {row.teacherName}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    );
  };

  const activeWeekDayInfo =
    WEEK_DAYS.find((d) => d.code === selectedWeekDay) ?? WEEK_DAYS[0]!;

  return (
    <View style={styles.wrap}>
      {/* Back Button + Title + Calendar/Clock Illustration */}
      <View
        style={[
          styles.sectionHeaderRow,
          isRtl ? styles.rowReverse : styles.rowNormal,
        ]}
      >
        <View
          style={[
            styles.headerLeft,
            isRtl ? styles.rowReverse : styles.rowNormal,
          ]}
        >
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            style={({ pressed }) => [
              styles.backCircleBtn,
              {
                backgroundColor: tokens.cardBg,
                borderColor: tokens.cardBorder,
                opacity: pressed ? 0.85 : 1,
              },
              webNoOutline,
            ]}
          >
            {isRtl ? (
              <ArrowRight size={20} color={tokens.textRoyal} />
            ) : (
              <ArrowLeft size={20} color={tokens.textRoyal} />
            )}
          </Pressable>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            {activeTab === "weekly"
              ? t("academics.routineTitleWeekly")
              : t("academics.routineTitleDaily")}
          </Text>
        </View>
        <RoutineCalendarClockSvg />
      </View>

      {/* 3 Routine Navigation Tabs */}
      <View
        style={[
          styles.segmentedCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
          isRtl ? styles.rowReverse : styles.rowNormal,
        ]}
      >
        {(
          [
            { key: "daily", label: t("academics.tabDailyRoutine") },
            { key: "weekly", label: t("academics.tabWeeklyRoutine") },
            { key: "subject", label: t("academics.tabSubjectWise") },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => switchTab(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.segmentedTabSlot, webNoOutline]}
            >
              {active ? (
                <LinearGradient
                  colors={tokens.activeTabGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.segmentedActivePill}
                >
                  <Text style={styles.segmentedActiveText} numberOfLines={1}>
                    {tab.label}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={styles.segmentedIdlePill}>
                  <Text
                    style={[styles.segmentedIdleText, { color: tokens.textPrimary }]}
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

      <Animated.View style={[styles.tabContentStack, tabAnim]}>
        {activeTab === "daily" ? (
          <>
            {/* Date Selector Bar */}
            <View
              style={[
                styles.dateBarCard,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <Pressable
                onPress={() => shiftSelectedDate(-1)}
                accessibilityRole="button"
                style={[styles.dateArrowBtn, webNoOutline]}
              >
                {isRtl ? (
                  <ChevronRight size={18} color={tokens.textRoyal} />
                ) : (
                  <ChevronLeft size={18} color={tokens.textRoyal} />
                )}
              </Pressable>

              <Pressable
                onPress={() => setDateModalOpen(true)}
                accessibilityRole="button"
                style={[
                  styles.dateCenterBtn,
                  isRtl ? styles.rowReverse : styles.rowNormal,
                  webNoOutline,
                ]}
              >
                <Calendar size={17} color={tokens.textRoyal} />
                <Text
                  style={[styles.dateCenterLabel, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {formattedDateLabel}
                </Text>
                <ChevronDown size={17} color={tokens.textPrimary} />
              </Pressable>

              <Pressable
                onPress={() => shiftSelectedDate(1)}
                accessibilityRole="button"
                style={[styles.dateArrowBtn, webNoOutline]}
              >
                {isRtl ? (
                  <ChevronLeft size={18} color={tokens.textRoyal} />
                ) : (
                  <ChevronRight size={18} color={tokens.textRoyal} />
                )}
              </Pressable>
            </View>

            {/* 4 Compact Summary Cards (2x2) */}
            <View style={styles.summaryGrid}>
              <View style={styles.summaryGridRow}>
                <View
                  style={[
                    styles.summaryCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.summaryIconBox,
                      { backgroundColor: tokens.subjectTiles.purple.bg },
                    ]}
                  >
                    <Layers size={18} color={tokens.subjectTiles.purple.fg} />
                  </View>
                  <View style={styles.summaryTextCol}>
                    <Text style={[styles.summaryVal, { color: tokens.textPrimary }]}>
                      {dailySummary.periodCount}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: tokens.textMuted }]} numberOfLines={1}>
                      {t("academics.totalPeriodsLabel")}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.summaryCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.summaryIconBox,
                      { backgroundColor: tokens.subjectTiles.blue.bg },
                    ]}
                  >
                    <Clock size={18} color={tokens.subjectTiles.blue.fg} />
                  </View>
                  <View style={styles.summaryTextCol}>
                    <Text
                      style={[styles.summaryValSmall, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {dailySummary.timingLabel}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: tokens.textMuted }]} numberOfLines={1}>
                      {t("academics.classTimingLabel")}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.summaryGridRow}>
                <View
                  style={[
                    styles.summaryCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.summaryIconBox,
                      { backgroundColor: tokens.subjectTiles.pink.bg },
                    ]}
                  >
                    <Coffee size={18} color={tokens.subjectTiles.pink.fg} />
                  </View>
                  <View style={styles.summaryTextCol}>
                    <Text style={[styles.summaryVal, { color: tokens.textPrimary }]}>
                      {dailySummary.breakLabel}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: tokens.textMuted }]} numberOfLines={1}>
                      {t("academics.breakTimeLabel")}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.summaryCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.summaryIconBox,
                      { backgroundColor: tokens.subjectTiles.green.bg },
                    ]}
                  >
                    <DoorOpen size={18} color={tokens.subjectTiles.green.fg} />
                  </View>
                  <View style={styles.summaryTextCol}>
                    <Text style={[styles.summaryVal, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {dailySummary.roomLabel}
                    </Text>
                    <Text style={[styles.summaryLbl, { color: tokens.textMuted }]} numberOfLines={1}>
                      {t("academics.classroomLabel")}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Daily Timetable Card */}
            <View
              style={[
                styles.dashCard,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
              ]}
            >
              <View
                style={[
                  styles.cardHeadingRow,
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <Text style={[styles.cardHeadingTitle, { color: tokens.textPrimary }]}>
                  {t("academics.todaysClasses")}
                </Text>
                <View
                  style={[
                    styles.classBadgePill,
                    { backgroundColor: tokens.classBadge.bg },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <Users size={13} color={tokens.classBadge.fg} />
                  <Text
                    style={[styles.classBadgeText, { color: tokens.classBadge.fg }]}
                    numberOfLines={1}
                  >
                    {classBadgeLabel}
                  </Text>
                </View>
              </View>
              {renderPeriodAndBreakRows(dailySummary.rows)}
            </View>
          </>
        ) : activeTab === "weekly" ? (
          <>
            {/* 6 Weekday Pills */}
            <View
              style={[
                styles.weekdayPillRow,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              {WEEK_DAYS.map((day) => {
                const active = selectedWeekDay === day.code;
                return (
                  <Pressable
                    key={day.code}
                    onPress={() => {
                      if (Platform.OS !== "web") {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                      }
                      setSelectedWeekDay(day.code);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[styles.weekdaySlot, webNoOutline]}
                  >
                    {active ? (
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.weekdayActivePill}
                      >
                        <Text style={styles.weekdayActiveText}>{day.shortLabel}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.weekdayIdlePill}>
                        <Text
                          style={[styles.weekdayIdleText, { color: tokens.textPrimary }]}
                        >
                          {day.shortLabel}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Weekly Day Summary Bar */}
            <View style={styles.summaryGridRow}>
              <View
                style={[
                  styles.summaryCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <View
                  style={[
                    styles.summaryIconBox,
                    { backgroundColor: tokens.subjectTiles.purple.bg },
                  ]}
                >
                  <Layers size={18} color={tokens.subjectTiles.purple.fg} />
                </View>
                <View style={styles.summaryTextCol}>
                  <Text
                    style={[styles.summaryValSmall, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {t("academics.periodsDurationSummary", {
                      count: weeklySummary.periodCount,
                      duration: formatDurationMinutes(weeklySummary.totalMinutes),
                    })}
                  </Text>
                  <Text style={[styles.summaryLbl, { color: tokens.textMuted }]}>
                    {t("academics.dailyScheduleLabel")}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.summaryCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <View
                  style={[
                    styles.summaryIconBox,
                    { backgroundColor: tokens.subjectTiles.green.bg },
                  ]}
                >
                  <DoorOpen size={18} color={tokens.subjectTiles.green.fg} />
                </View>
                <View style={styles.summaryTextCol}>
                  <Text style={[styles.summaryVal, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {weeklySummary.roomLabel}
                  </Text>
                  <Text style={[styles.summaryLbl, { color: tokens.textMuted }]}>
                    {t("academics.classroomLabel")}
                  </Text>
                </View>
              </View>
            </View>

            {/* Selected Day Timetable Card */}
            <View
              style={[
                styles.dashCard,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
              ]}
            >
              <View
                style={[
                  styles.cardHeadingRow,
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <Text style={[styles.cardHeadingTitle, { color: tokens.textPrimary }]}>
                  {t("academics.dayClassesHeading", { day: activeWeekDayInfo.fullName })}
                </Text>
                <View
                  style={[
                    styles.classBadgePill,
                    { backgroundColor: tokens.classBadge.bg },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <Users size={13} color={tokens.classBadge.fg} />
                  <Text
                    style={[styles.classBadgeText, { color: tokens.classBadge.fg }]}
                    numberOfLines={1}
                  >
                    {classBadgeLabel}
                  </Text>
                </View>
              </View>
              {renderPeriodAndBreakRows(weeklySummary.rows)}
            </View>
          </>
        ) : (
          /* TAB 3: Subject Wise */
          <>
            <View
              style={[
                styles.searchWrap,
                { backgroundColor: tokens.inputBg, borderColor: tokens.inputBorder },
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <Search size={17} color={tokens.textMuted} />
              <TextInput
                value={subjectSearch}
                onChangeText={setSubjectSearch}
                placeholder={t("academics.searchSubjectsPlaceholder")}
                placeholderTextColor={tokens.placeholderText}
                style={[
                  styles.searchInput,
                  { color: tokens.textPrimary, textAlign: isRtl ? "right" : "left" },
                  webNoOutline,
                ]}
              />
              {subjectSearch.length > 0 ? (
                <Pressable onPress={() => setSubjectSearch("")} style={webNoOutline}>
                  <X size={16} color={tokens.textMuted} />
                </Pressable>
              ) : null}
            </View>

            {subjectWiseList.length === 0 ? (
              <View
                style={[
                  styles.dashCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                {renderPeriodAndBreakRows([])}
              </View>
            ) : (
              <View style={styles.rowsStack}>
                {subjectWiseList.map((entry) => {
                  const tile = tokens.subjectTiles[entry.colorKey];
                  const firstSlot = entry.slots[0]!;
                  const daysLabel = Array.from(entry.days).join(", ");
                  const timeLabel = `${format12Hour(firstSlot.startTime)} – ${format12Hour(
                    firstSlot.endTime,
                  )}`;
                  return (
                    <Pressable
                      key={entry.subjectName}
                      onPress={() =>
                        setModalPeriod({
                          kind: "period",
                          id: firstSlot.id,
                          periodNumber: firstSlot.periodNumber,
                          startTime: firstSlot.startTime,
                          endTime: firstSlot.endTime,
                          timeRange: timeLabel,
                          subjectName: entry.subjectName,
                          topic:
                            subjectTopicsMap[entry.subjectName.toLowerCase()] ||
                            firstSlot.className ||
                            "Regular Session",
                          teacherName: entry.teacherName,
                          roomNumber: entry.roomNumber,
                          colorKey: entry.colorKey,
                        })
                      }
                      style={[
                        styles.subjectWiseCard,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        isRtl ? styles.rowReverse : styles.rowNormal,
                        webNoOutline,
                      ]}
                    >
                      <View style={[styles.subjectTileLarge, { backgroundColor: tile.bg }]}>
                        {renderSubjectIcon(entry.subjectName, tile.fg, 20)}
                      </View>
                      <View style={styles.subjectWiseMid}>
                        <Text
                          style={[
                            styles.periodSubjectTitle,
                            { color: tokens.textPrimary, textAlign: isRtl ? "right" : "left" },
                          ]}
                          numberOfLines={1}
                        >
                          {entry.subjectName}
                        </Text>
                        <Text
                          style={[
                            styles.periodTopicSub,
                            { color: tokens.textMuted, textAlign: isRtl ? "right" : "left" },
                          ]}
                          numberOfLines={1}
                        >
                          {entry.teacherName || t("academics.teacherLabel")}
                          {entry.roomNumber ? ` • ${entry.roomNumber}` : ""}
                        </Text>
                        <Text
                          style={[
                            styles.subjectFreqText,
                            { color: tokens.textRoyal, textAlign: isRtl ? "right" : "left" },
                          ]}
                          numberOfLines={1}
                        >
                          {t("academics.subjectFrequencyLabel", {
                            days: daysLabel,
                            time: timeLabel,
                          })}
                        </Text>
                      </View>
                      {isRtl ? (
                        <ChevronLeft size={18} color={tokens.textRoyal} />
                      ) : (
                        <ChevronRight size={18} color={tokens.textRoyal} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        )}
      </Animated.View>

      {/* Date Picker Modal */}
      <AcademicDatePickerModal
        visible={dateModalOpen}
        valueIso={selectedDateIso}
        locale={locale}
        tokens={tokens}
        title={t("academics.routineTitleDaily")}
        onSelect={(iso) => setSelectedDateIso(iso)}
        onClose={() => setDateModalOpen(false)}
      />

      {/* Period Details Bottom Sheet Modal */}
      <Modal
        visible={Boolean(modalPeriod)}
        transparent
        animationType="fade"
        onRequestClose={() => setModalPeriod(null)}
      >
        <Pressable
          onPress={() => setModalPeriod(null)}
          style={[styles.modalBackdrop, { backgroundColor: tokens.modalOverlayBg }]}
        >
          {modalPeriod ? (
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={styles.modalSheetOuter}
            >
              <Animated.View
                style={[
                  styles.modalSheetCard,
                  {
                    backgroundColor: tokens.modalBg,
                    borderColor: tokens.modalBorder,
                    opacity: modalSheetAnim,
                    transform: [
                      {
                        translateY: modalSheetAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [26, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View
                  style={[
                    styles.modalHeaderRow,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.modalHeaderLeft,
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <View
                      style={[
                        styles.subjectTileLarge,
                        {
                          backgroundColor: tokens.subjectTiles[modalPeriod.colorKey].bg,
                        },
                      ]}
                    >
                      {renderSubjectIcon(
                        modalPeriod.subjectName,
                        tokens.subjectTiles[modalPeriod.colorKey].fg,
                        22,
                      )}
                    </View>
                    <View style={styles.modalTitleCol}>
                      <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                        {modalPeriod.subjectName}
                      </Text>
                      <Text style={[styles.modalMeta, { color: tokens.textMuted }]}>
                        {t("academics.periodNum", { num: modalPeriod.periodNumber })} •{" "}
                        {modalPeriod.timeRange}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setModalPeriod(null)}
                    accessibilityLabel={t("academics.closePeriodDetails")}
                    style={[styles.modalCloseBtn, webNoOutline]}
                  >
                    <X size={20} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.modalInfoBox,
                    {
                      backgroundColor: tokens.modalSummaryBg,
                      borderColor: tokens.modalSummaryBorder,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.modalInfoRow,
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <Text style={[styles.modalInfoLabel, { color: tokens.textMuted }]}>
                      {t("academics.topicLabel")}
                    </Text>
                    <Text style={[styles.modalInfoValue, { color: tokens.textPrimary }]}>
                      {modalPeriod.topic}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.modalInfoRow,
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <Text style={[styles.modalInfoLabel, { color: tokens.textMuted }]}>
                      {t("academics.teacherLabel")}
                    </Text>
                    <Text style={[styles.modalInfoValue, { color: tokens.textPrimary }]}>
                      {modalPeriod.teacherName || "—"}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.modalInfoRow,
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <Text style={[styles.modalInfoLabel, { color: tokens.textMuted }]}>
                      {t("academics.classroomLabel")}
                    </Text>
                    <Text style={[styles.modalInfoValue, { color: tokens.textPrimary }]}>
                      {modalPeriod.roomNumber || "—"}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.modalActionsRow,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      const sName = modalPeriod.subjectName;
                      setModalPeriod(null);
                      onOpenStudyMaterial?.(sName);
                    }}
                    style={[
                      styles.modalOutlineBtn,
                      {
                        backgroundColor: tokens.outlineBtnBg,
                        borderColor: tokens.outlineBtnBorder,
                      },
                      isRtl ? styles.rowReverse : styles.rowNormal,
                      webNoOutline,
                    ]}
                  >
                    <FolderOpen size={16} color={tokens.textPurple} />
                    <Text style={[styles.modalOutlineText, { color: tokens.textRoyal }]}>
                      {t("academics.studyMaterialBtn")}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const sName = modalPeriod.subjectName;
                      setModalPeriod(null);
                      onOpenHomework?.(sName);
                    }}
                    style={[styles.modalPrimaryWrap, webNoOutline]}
                  >
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[
                        styles.modalPrimaryBtn,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <ClipboardList size={16} color="#FFFFFF" />
                      <Text style={styles.modalPrimaryText}>
                        {t("academics.homeworkBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </Animated.View>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  rowNormal: { flexDirection: "row" },
  rowReverse: { flexDirection: "row-reverse" },
  sectionHeaderRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerLeft: {
    flex: 1,
    alignItems: "center",
    gap: 10,
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "700",
    flexShrink: 1,
  },
  segmentedCard: {
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentedTabSlot: { flex: 1 },
  segmentedActivePill: {
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentedActiveText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  segmentedIdlePill: {
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentedIdleText: {
    fontSize: 12,
    fontWeight: "600",
  },
  tabContentStack: { gap: 10 },
  dateBarCard: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  dateArrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  dateCenterBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  dateCenterLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  summaryGrid: { gap: 8 },
  summaryGridRow: { flexDirection: "row", gap: 8 },
  summaryCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    alignItems: "center",
    gap: 9,
  },
  summaryIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTextCol: { flex: 1, minWidth: 0 },
  summaryVal: {
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  summaryValSmall: {
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  summaryLbl: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  dashCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  cardHeadingRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardHeadingTitle: {
    fontSize: 17,
    fontWeight: "700",
    flexShrink: 1,
  },
  classBadgePill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: "center",
    gap: 5,
  },
  classBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  rowsStack: { gap: 9 },
  periodRowCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 11,
    gap: 8,
  },
  periodTopBar: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  periodTopLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 8,
  },
  periodBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  periodBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  timeInline: {
    alignItems: "center",
    gap: 4,
  },
  timeText: {
    fontSize: 12,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  periodBottomRow: {
    alignItems: "center",
    gap: 10,
  },
  subjectTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  subjectTileLarge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  periodMiddleCol: {
    flex: 1,
    minWidth: 0,
  },
  periodSubjectTitle: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  periodTopicSub: {
    fontSize: 12,
    fontWeight: "500",
  },
  teacherTagRow: {
    alignItems: "center",
    gap: 4,
    maxWidth: "36%",
  },
  teacherTagText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  breakRow: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  breakLeft: {
    alignItems: "center",
    gap: 10,
  },
  breakIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  breakTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  breakSub: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  breakTimeText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  weekdayPillRow: {
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 3,
  },
  weekdaySlot: { flex: 1 },
  weekdayActivePill: {
    borderRadius: 999,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  weekdayActiveText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  weekdayIdlePill: {
    borderRadius: 999,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  weekdayIdleText: {
    fontSize: 12,
    fontWeight: "600",
  },
  searchWrap: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 42,
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "500",
    paddingVertical: 6,
  },
  subjectWiseCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 12,
  },
  subjectWiseMid: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  subjectFreqText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  emptyInnerBox: {
    borderRadius: 16,
    padding: 20,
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
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 12.5,
    fontWeight: "500",
    textAlign: "center",
    lineHeight: 18,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    padding: 14,
  },
  modalSheetOuter: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  modalSheetCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  modalHeaderRow: {
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  modalHeaderLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 10,
  },
  modalTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  modalMeta: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  modalInfoBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 7,
  },
  modalInfoRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  modalInfoLabel: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  modalInfoValue: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  modalActionsRow: { gap: 8 },
  modalOutlineBtn: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalOutlineText: {
    fontSize: 13,
    fontWeight: "700",
  },
  modalPrimaryWrap: { flex: 1 },
  modalPrimaryBtn: {
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalPrimaryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});
