import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Calculator,
  Calendar,
  CalendarCheck,
  CalendarX,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardEdit,
  Clock,
  Coffee,
  FileText,
  FlaskConical,
  GraduationCap,
  Info,
  Languages,
  ListChecks,
  Utensils,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  SPACING,
  type PortalTimetableSlotItem,
  type ResolvedThemeMode,
  type TeacherDailyClassLogItem,
  type TeacherExamPaperOption,
  type TeacherRosterStudentItem,
} from "@scholonix/mobile-shared";

export type TeacherTimetableMainTab = "my" | "class" | "exam";

const WEEK_CODES = ["MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
const DAY_SHORT: Record<string, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
};
const DAY_FULL: Record<string, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
};

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function normalizeDayCode(raw: string): string {
  const c = (raw || "").trim().slice(0, 3).toUpperCase();
  return WEEK_CODES.includes(c as (typeof WEEK_CODES)[number]) ? c : "MON";
}

function getTodayDayCode(): string {
  const d = new Date().getDay();
  const map: Record<number, string> = { 1: "MON", 2: "TUE", 3: "WED", 4: "THU", 5: "FRI", 6: "SAT" };
  return map[d] ?? "MON";
}

function getCurrentWeekDates(): Record<string, Date> {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now);
  mon.setHours(0, 0, 0, 0);
  mon.setDate(now.getDate() + diffToMon);
  const out: Record<string, Date> = {};
  WEEK_CODES.forEach((code, idx) => {
    const dt = new Date(mon);
    dt.setDate(mon.getDate() + idx);
    out[code] = dt;
  });
  return out;
}

function parseMinutes(hhmm: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec((hhmm || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

function formatTime12(hhmm: string | null | undefined): string {
  const mins = parseMinutes(hhmm);
  if (mins === null) return hhmm || "—";
  const h24 = Math.floor(mins / 60) % 24;
  const min = mins % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(min).padStart(2, "0")} ${period}`;
}

function subtractMinutesLabel(hhmm: string | null | undefined, subtract: number): string {
  const mins = parseMinutes(hhmm);
  if (mins === null) return "—";
  const target = Math.max(0, mins - subtract);
  const h24 = Math.floor(target / 60) % 24;
  const min = target % 60;
  return formatTime12(`${String(h24).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
}

function durationLabel(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
): string {
  const s = parseMinutes(startTime);
  const e = parseMinutes(endTime);
  if (s === null || e === null || e <= s) return "—";
  const diff = e - s;
  const hrs = Math.floor(diff / 60);
  const rem = diff % 60;
  if (hrs === 0) return `${diff} Mins`;
  if (rem === 0) return hrs === 1 ? "1 Hour" : `${hrs} Hours`;
  return `${hrs}h ${rem}m`;
}

function getPeriodLiveStatus(
  dayCode: string,
  startTime: string,
  endTime: string,
): "Current" | "Upcoming" | "Completed" {
  const today = getTodayDayCode();
  const todayIdx = WEEK_CODES.indexOf(today as (typeof WEEK_CODES)[number]);
  const dayIdx = WEEK_CODES.indexOf(dayCode as (typeof WEEK_CODES)[number]);
  if (dayIdx < todayIdx) return "Completed";
  if (dayIdx > todayIdx) return "Upcoming";
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const s = parseMinutes(startTime);
  const e = parseMinutes(endTime);
  if (s === null || e === null) return "Upcoming";
  if (nowMin >= s && nowMin < e) return "Current";
  if (nowMin >= e) return "Completed";
  return "Upcoming";
}

function subjectVisual(subjectName: string) {
  const s = (subjectName || "").toLowerCase();
  if (s.includes("math")) return { Icon: Calculator, tone: "purple" as const };
  if (s.includes("sci") || s.includes("phys") || s.includes("chem") || s.includes("bio")) {
    return { Icon: FlaskConical, tone: "green" as const };
  }
  if (s.includes("eng") || s.includes("hindi") || s.includes("lang") || s.includes("lit")) {
    return { Icon: Languages, tone: "blue" as const };
  }
  return { Icon: BookOpen, tone: "purple" as const };
}

type TimelineItem =
  | { kind: "period"; slot: PortalTimetableSlotItem }
  | { kind: "break"; key: string; name: string; startTime: string; endTime: string; isLunch: boolean };

function buildScheduleWithBreaks(slots: PortalTimetableSlotItem[]): TimelineItem[] {
  const sorted = [...slots].sort(
    (a, b) => a.periodNumber - b.periodNumber || a.startTime.localeCompare(b.startTime),
  );
  const items: TimelineItem[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const curr = sorted[i]!;
    if (i > 0) {
      const prev = sorted[i - 1]!;
      const prevEnd = parseMinutes(prev.endTime);
      const currStart = parseMinutes(curr.startTime);
      if (prevEnd !== null && currStart !== null && currStart - prevEnd >= 10) {
        const gap = currStart - prevEnd;
        const isLunch = gap >= 30 && prevEnd >= 11 * 60 + 30 && currStart <= 15 * 60;
        items.push({
          kind: "break",
          key: `break-${prev.id}-${curr.id}`,
          name: isLunch ? "Lunch Break" : "Short Break",
          startTime: prev.endTime,
          endTime: curr.startTime,
          isLunch,
        });
      }
    }
    items.push({ kind: "period", slot: curr });
  }
  return items;
}

function formatExamDate(iso: string | null | undefined): string {
  if (!iso) return "TBD";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function examDisplayStatus(paper: TeacherExamPaperOption): {
  label: string;
  tone: "blue" | "green" | "amber";
} {
  const today = new Date().toISOString().slice(0, 10);
  if (paper.paperStatus === "COMPLETED" || (paper.examDate && paper.examDate < today)) {
    return { label: "Completed", tone: "green" };
  }
  if (paper.paperStatus === "DRAFT") {
    return { label: "Draft", tone: "amber" };
  }
  return { label: "Upcoming", tone: "blue" };
}

export function TimetableHeroIllustration() {
  return (
    <Svg width={92} height={72} viewBox="0 0 104 82" fill="none">
      <Rect x={70} y={54} width={28} height={8} rx={2.5} fill="#C4B5FD" />
      <Rect x={72} y={45} width={24} height={8} rx={2.5} fill="#FBBF24" />
      <Rect x={14} y={14} width={60} height={54} rx={10} fill="#FFFFFF" fillOpacity={0.96} />
      <Path
        d="M14 24C14 18.4772 18.4772 14 24 14H64C69.5228 14 74 18.4772 74 24V28H14V24Z"
        fill="#A78BFA"
      />
      <Rect x={26} y={8} width={5} height={12} rx={2.5} fill="#EDE9FE" />
      <Rect x={41} y={8} width={5} height={12} rx={2.5} fill="#EDE9FE" />
      <Rect x={56} y={8} width={5} height={12} rx={2.5} fill="#EDE9FE" />
      <Rect x={22} y={34} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={36} y={34} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={50} y={34} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={22} y={46} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={36} y={46} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={50} y={46} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Circle cx={67} cy={60} r={14} fill="#7C3AED" stroke="#EDE9FE" strokeWidth={2.5} />
      <Circle cx={67} cy={60} r={10.5} fill="#F5F3FF" />
      <Path
        d="M67 54V60L71 63"
        stroke="#4920B8"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PickerSheetModal({
  visible,
  title,
  mode,
  options,
  selectedValue,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  mode: ResolvedThemeMode;
  options: Array<{ value: string; label: string }>;
  selectedValue: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <Pressable
          style={[
            styles.pickerSheet,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
          onPress={(e) => e.stopPropagation?.()}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>{title}</Text>
            <Pressable onPress={onClose} style={webNoOutline}>
              <X size={20} color={tokens.textMuted} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 8 }}>
            {options.map((opt) => {
              const active = opt.value === selectedValue;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  style={[
                    styles.pickerOption,
                    webNoOutline,
                    {
                      backgroundColor: active ? tokens.lavenderBg : tokens.surfaceCard,
                      borderColor: active ? tokens.primary : tokens.surfaceBorder,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: active ? "800" : "600",
                      color: active ? tokens.primary : tokens.textPrimary,
                    }}
                  >
                    {opt.label}
                  </Text>
                  {active ? <CheckCircle2 size={16} color={tokens.primary} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function TeacherTimetableView({
  mode,
  activeTab,
  onSelectTab,
  tabLabels,
  teacherName,
  mySlots,
  classSlots,
  examPapers,
  rosterStudents,
  dailyClassLogs,
  onOpenAttendance,
  onOpenHomework,
  onOpenExams,
  onSaveDailyLog,
  savingLog,
}: {
  mode: ResolvedThemeMode;
  activeTab: TeacherTimetableMainTab;
  onSelectTab: (tab: TeacherTimetableMainTab) => void;
  tabLabels?: Partial<Record<TeacherTimetableMainTab, string>>;
  teacherName: string;
  mySlots: PortalTimetableSlotItem[];
  classSlots: PortalTimetableSlotItem[];
  examPapers: TeacherExamPaperOption[];
  rosterStudents: TeacherRosterStudentItem[];
  dailyClassLogs: TeacherDailyClassLogItem[];
  onOpenAttendance: (ctx?: { className?: string; sectionName?: string }) => void;
  onOpenHomework: (ctx?: { className?: string; sectionName?: string; subjectName?: string }) => void;
  onOpenExams: () => void;
  onSaveDailyLog: (payload: {
    sessionDate: string;
    periodNumber: number;
    className: string;
    sectionName: string;
    subjectName: string;
    topicTaught: string;
    summary: string | null;
  }) => Promise<void>;
  savingLog: boolean;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const weekDates = useMemo(() => getCurrentWeekDates(), []);

  const [selectedDay, setSelectedDay] = useState<string>(getTodayDayCode);
  const [selectedSession, setSelectedSession] = useState<string>("ALL");
  const [selectedClass, setSelectedClass] = useState<string>("ALL");
  const [selectedSection, setSelectedSection] = useState<string>("ALL");
  const [selectedExamId, setSelectedExamId] = useState<string>("ALL");
  const [selectedExamClass, setSelectedExamClass] = useState<string>("ALL");

  // Picker modal states
  const [pickerOpen, setPickerOpen] = useState<
    null | "session" | "class" | "section" | "exam" | "examClass"
  >(null);

  // Detail modal states
  const [selectedPeriod, setSelectedPeriod] = useState<PortalTimetableSlotItem | null>(null);
  const [selectedExamPaper, setSelectedExamPaper] = useState<TeacherExamPaperOption | null>(null);
  const [logFormOpen, setLogFormOpen] = useState(false);
  const [topicDraft, setTopicDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");

  const activeSourceSlots = activeTab === "class" ? classSlots : mySlots;

  const sessionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of [...mySlots, ...classSlots]) {
      if (s.academicYear) set.add(s.academicYear);
    }
    return Array.from(set).sort().reverse();
  }, [classSlots, mySlots]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of [...mySlots, ...classSlots]) {
      if (s.className) set.add(s.className);
    }
    for (const r of rosterStudents) {
      if (r.className) set.add(r.className);
    }
    return Array.from(set).sort();
  }, [classSlots, mySlots, rosterStudents]);

  const sectionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of [...mySlots, ...classSlots]) {
      if (s.sectionName) set.add(s.sectionName);
    }
    for (const r of rosterStudents) {
      if (r.sectionName) set.add(r.sectionName);
    }
    return Array.from(set).sort();
  }, [classSlots, mySlots, rosterStudents]);

  // Default class timetable to first available class+section if "ALL"
  const effectiveClass = selectedClass === "ALL" && activeTab === "class" ? (classOptions[0] ?? "ALL") : selectedClass;
  const effectiveSection =
    selectedSection === "ALL" && activeTab === "class" ? (sectionOptions[0] ?? "ALL") : selectedSection;

  const dayFilteredSlots = useMemo(() => {
    return activeSourceSlots.filter((s) => {
      if (normalizeDayCode(s.dayOfWeek) !== selectedDay) return false;
      if (selectedSession !== "ALL" && s.academicYear && s.academicYear !== selectedSession) {
        return false;
      }
      if (
        effectiveClass !== "ALL" &&
        (s.className ?? "").trim().toLowerCase() !== effectiveClass.toLowerCase()
      ) {
        return false;
      }
      if (
        effectiveSection !== "ALL" &&
        (s.sectionName ?? "A").trim().toLowerCase() !== effectiveSection.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [activeSourceSlots, effectiveClass, effectiveSection, selectedDay, selectedSession]);

  const timelineItems = useMemo(() => buildScheduleWithBreaks(dayFilteredSlots), [dayFilteredSlots]);
  const teachingCount = dayFilteredSlots.length;

  const examOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of examPapers) {
      map.set(p.examId, `${p.examTitle} (${p.academicYear})`);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [examPapers]);

  const examClassOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of examPapers) {
      set.add(`${p.className}::${p.sectionName || "A"}`);
    }
    return Array.from(set).sort();
  }, [examPapers]);

  const filteredExamPapers = useMemo(() => {
    return [...examPapers]
      .filter((p) => {
        if (selectedExamId !== "ALL" && p.examId !== selectedExamId) return false;
        if (selectedExamClass !== "ALL") {
          const key = `${p.className}::${p.sectionName || "A"}`;
          if (key !== selectedExamClass) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          (a.examDate ?? "").localeCompare(b.examDate ?? "") ||
          (a.startTime ?? "").localeCompare(b.startTime ?? ""),
      );
  }, [examPapers, selectedExamClass, selectedExamId]);

  const activeDateObj = weekDates[selectedDay] ?? new Date();
  const activeDateIso = `${activeDateObj.getFullYear()}-${String(activeDateObj.getMonth() + 1).padStart(2, "0")}-${String(activeDateObj.getDate()).padStart(2, "0")}`;
  const activeDateHeading = activeDateObj.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const shiftDay = (delta: number) => {
    const idx = WEEK_CODES.indexOf(selectedDay as (typeof WEEK_CODES)[number]);
    const next = WEEK_CODES[(idx + delta + WEEK_CODES.length) % WEEK_CODES.length]!;
    setSelectedDay(next);
  };

  const countStudentsInClass = (cls?: string, sec?: string) => {
    if (!cls) return 0;
    return rosterStudents.filter(
      (r) =>
        r.className.trim().toLowerCase() === cls.trim().toLowerCase() &&
        (!sec || r.sectionName.trim().toLowerCase() === sec.trim().toLowerCase()),
    ).length;
  };

  const matchingLogForPeriod = (slot: PortalTimetableSlotItem | null) => {
    if (!slot) return null;
    return (
      dailyClassLogs.find(
        (l) =>
          l.sessionDate === activeDateIso &&
          l.periodNumber === slot.periodNumber &&
          l.className.trim().toLowerCase() === (slot.className ?? "").trim().toLowerCase(),
      ) ?? null
    );
  };

  const selectedPeriodLog = matchingLogForPeriod(selectedPeriod);

  const tabs: Array<{ key: TeacherTimetableMainTab; label: string }> = [
    { key: "my", label: tabLabels?.my ?? "My Timetable" },
    { key: "class", label: tabLabels?.class ?? "Class Timetable" },
    { key: "exam", label: tabLabels?.exam ?? "Exam Timetable" },
  ];

  const badgeToneColors = (tone: "purple" | "blue" | "green" | "amber") => {
    if (tone === "green") return { bg: tokens.successTintBg, fg: tokens.successTintText };
    if (tone === "blue") return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
    if (tone === "amber") return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
    return { bg: tokens.lavenderBg, fg: tokens.primary };
  };

  return (
    <View style={{ gap: 12 }}>
      {/* 3 Main Navigation Pill Tabs */}
      <View
        accessibilityRole="tablist"
        style={[
          styles.tabBarWrap,
          { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
        ]}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          if (active) {
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: true }}
                onPress={() => onSelectTab(tab.key)}
                style={[{ flex: 1 }, webNoOutline]}
              >
                <LinearGradient
                  colors={[tokens.primary, tokens.deepPurple]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.tabPillActive}
                >
                  <Text style={styles.tabTextActive} numberOfLines={1}>
                    {tab.label}
                  </Text>
                </LinearGradient>
              </Pressable>
            );
          }
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: false }}
              onPress={() => onSelectTab(tab.key)}
              style={[styles.tabPill, { flex: 1 }, webNoOutline]}
            >
              <Text style={[styles.tabText, { color: tokens.textPrimary }]} numberOfLines={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeTab !== "exam" ? (
        <>
          {/* 3 Academic Filter Selection Cards */}
          <View style={styles.filterGrid3}>
            <Pressable
              onPress={() => setPickerOpen("session")}
              style={[
                styles.filterCard,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Session</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {selectedSession === "ALL" ? "All Sessions" : selectedSession}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setPickerOpen("class")}
              style={[
                styles.filterCard,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Class</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {effectiveClass === "ALL" ? "All Classes" : effectiveClass}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setPickerOpen("section")}
              style={[
                styles.filterCard,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Section</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {effectiveSection === "ALL" ? "All" : `Sec ${effectiveSection}`}
              </Text>
            </Pressable>
          </View>

          {/* Horizontally Scrollable Weekly Day Selector */}
          <View style={styles.dayStripRow}>
            <Pressable
              onPress={() => shiftDay(-1)}
              accessibilityLabel="Previous day"
              style={[
                styles.dayArrowBtn,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <ChevronLeft size={16} color={tokens.textPrimary} />
            </Pressable>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
              style={{ flex: 1 }}
            >
              {WEEK_CODES.map((code) => {
                const active = selectedDay === code;
                const d = weekDates[code]!;
                const dateShort = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
                if (active) {
                  return (
                    <Pressable key={code} onPress={() => setSelectedDay(code)} style={webNoOutline}>
                      <LinearGradient
                        colors={[tokens.primary, tokens.deepPurple]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.dayPillActive}
                      >
                        <Text style={styles.dayCodeActive}>{DAY_SHORT[code]}</Text>
                        <Text style={styles.dayDateActive}>{dateShort}</Text>
                      </LinearGradient>
                    </Pressable>
                  );
                }
                return (
                  <Pressable
                    key={code}
                    onPress={() => setSelectedDay(code)}
                    style={[
                      styles.dayPill,
                      webNoOutline,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text style={[styles.dayCode, { color: tokens.textPrimary }]}>
                      {DAY_SHORT[code]}
                    </Text>
                    <Text style={[styles.dayDate, { color: tokens.textMuted }]}>{dateShort}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              onPress={() => shiftDay(1)}
              accessibilityLabel="Next day"
              style={[
                styles.dayArrowBtn,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <ChevronRight size={16} color={tokens.textPrimary} />
            </Pressable>
          </View>

          {/* Daily / Class Schedule Card */}
          <View
            style={[
              styles.scheduleCard,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.scheduleCardHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                <Calendar size={17} color={tokens.primary} />
                <Text
                  style={[styles.scheduleHeading, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {activeTab === "class"
                    ? `${effectiveClass === "ALL" ? "All Classes" : effectiveClass}${effectiveSection !== "ALL" ? ` – Section ${effectiveSection}` : ""}`
                    : activeDateHeading}
                </Text>
              </View>
              <View style={[styles.countPill, { backgroundColor: tokens.lavenderBg }]}>
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                  {activeTab === "class"
                    ? DAY_FULL[selectedDay]
                    : `${teachingCount} ${teachingCount === 1 ? "Period" : "Periods"}`}
                </Text>
              </View>
            </View>

            {timelineItems.length === 0 ? (
              <View style={styles.emptyBox}>
                <CalendarX size={28} color={tokens.primary} />
                <Text style={{ fontSize: 14.5, fontWeight: "800", color: tokens.textPrimary }}>
                  No Classes Scheduled
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                  {activeTab === "class"
                    ? "No published timetable periods found for this class and day."
                    : "You don't have any teaching periods scheduled for this day."}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {timelineItems.map((item) => {
                  if (item.kind === "break") {
                    return (
                      <View
                        key={item.key}
                        style={[
                          styles.breakRow,
                          {
                            backgroundColor: item.isLunch
                              ? tokens.pinkTintBg
                              : tokens.warningTintBg,
                          },
                        ]}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <View
                            style={[
                              styles.breakIconBox,
                              { backgroundColor: tokens.surfaceElevated },
                            ]}
                          >
                            {item.isLunch ? (
                              <Utensils size={14} color={tokens.pinkTintText} />
                            ) : (
                              <Coffee size={14} color={tokens.warningTintText} />
                            )}
                          </View>
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: "700",
                              color: item.isLunch ? tokens.pinkTintText : tokens.warningTintText,
                            }}
                          >
                            {item.name}
                          </Text>
                        </View>
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: "600",
                            color: item.isLunch ? tokens.pinkTintText : tokens.warningTintText,
                          }}
                        >
                          {formatTime12(item.startTime)} – {formatTime12(item.endTime)}
                        </Text>
                      </View>
                    );
                  }

                  const slot = item.slot;
                  const vis = subjectVisual(slot.subjectName);
                  const IconComp = vis.Icon;
                  const badgeTone = badgeToneColors(vis.tone);
                  const liveStatus = getPeriodLiveStatus(
                    selectedDay,
                    slot.startTime,
                    slot.endTime,
                  );

                  return (
                    <Pressable
                      key={slot.id}
                      onPress={() => {
                        setLogFormOpen(false);
                        setTopicDraft("");
                        setNotesDraft("");
                        setSelectedPeriod(slot);
                      }}
                      style={[
                        styles.periodRow,
                        webNoOutline,
                        { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={[styles.periodNumBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.primary }}>
                          P{slot.periodNumber}
                        </Text>
                      </View>

                      {activeTab === "my" ? (
                        <View
                          style={[
                            styles.timeStack,
                            { borderRightColor: tokens.surfaceBorder },
                          ]}
                        >
                          <Text style={[styles.timeText, { color: tokens.textPrimary }]}>
                            {formatTime12(slot.startTime)} –
                          </Text>
                          <Text style={[styles.timeText, { color: tokens.textPrimary }]}>
                            {formatTime12(slot.endTime)}
                          </Text>
                        </View>
                      ) : null}

                      <View style={[styles.subjectIconBox, { backgroundColor: badgeTone.bg }]}>
                        <IconComp size={16} color={badgeTone.fg} />
                      </View>

                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text
                            style={[styles.periodTitle, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {slot.subjectName}
                          </Text>
                          {liveStatus === "Current" ? (
                            <View style={[styles.nowPill, { backgroundColor: tokens.successTintBg }]}>
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: "800",
                                  color: tokens.successTintText,
                                }}
                              >
                                Now
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <Text
                          style={[styles.periodSub, { color: tokens.textMuted }]}
                          numberOfLines={1}
                        >
                          {activeTab === "class"
                            ? `${formatTime12(slot.startTime)} – ${formatTime12(slot.endTime)}${slot.teacherName ? ` • ${slot.teacherName}` : ""}${slot.roomNumber ? ` • Room ${slot.roomNumber}` : ""}`
                            : `${slot.className ?? ""} – ${slot.sectionName ?? "A"}${slot.roomNumber ? ` • Room ${slot.roomNumber}` : ""}`}
                        </Text>
                      </View>

                      <ChevronRight size={17} color={tokens.textMuted} />
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </>
      ) : (
        /* Exam Timetable Tab */
        <View style={{ gap: 12 }}>
          <View style={styles.filterGrid2}>
            <Pressable
              onPress={() => setPickerOpen("exam")}
              style={[
                styles.filterCard,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Examination</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {selectedExamId === "ALL"
                  ? "All Examinations"
                  : examOptions.find((e) => e.value === selectedExamId)?.label ?? "Exam"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setPickerOpen("examClass")}
              style={[
                styles.filterCard,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Class & Section</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {selectedExamClass === "ALL"
                  ? "All Assigned"
                  : selectedExamClass.replace("::", " – Sec ")}
              </Text>
            </Pressable>
          </View>

          {filteredExamPapers.length === 0 ? (
            <View
              style={[
                styles.scheduleCard,
                styles.emptyBox,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <CalendarX size={28} color={tokens.primary} />
              <Text style={{ fontSize: 14.5, fontWeight: "800", color: tokens.textPrimary }}>
                No Exams Scheduled
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                Published exam schedules for your assigned classes will appear here.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {filteredExamPapers.map((paper) => {
                const st = examDisplayStatus(paper);
                const c = badgeToneColors(st.tone);
                return (
                  <Pressable
                    key={paper.paperId}
                    onPress={() => setSelectedExamPaper(paper)}
                    style={[
                      styles.examCard,
                      webNoOutline,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={styles.scheduleCardHeader}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={[styles.periodTitle, { color: tokens.textPrimary, fontSize: 14.5 }]}
                          numberOfLines={1}
                        >
                          {paper.subjectName} – {paper.examTitle}
                        </Text>
                        <Text
                          style={[styles.periodSub, { color: tokens.textMuted }]}
                          numberOfLines={1}
                        >
                          {paper.className} – Sec {paper.sectionName || "A"}
                          {paper.roomName ? ` • ${paper.roomName}` : ""}
                        </Text>
                      </View>
                      <View style={[styles.countPill, { backgroundColor: c.bg }]}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: c.fg }}>
                          {st.label}
                        </Text>
                      </View>
                    </View>
                    <View
                      style={[
                        styles.examCardFooter,
                        { borderTopColor: tokens.surfaceBorder },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                        {formatExamDate(paper.examDate)} • {formatTime12(paper.startTime)} –{" "}
                        {formatTime12(paper.endTime)}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: tokens.textMuted, fontWeight: "600" }}>
                        {durationLabel(paper.startTime, paper.endTime)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Period Details Modal (matches ScholoNixPeriodDetails.html) */}
      <Modal
        visible={Boolean(selectedPeriod)}
        animationType="slide"
        onRequestClose={() => setSelectedPeriod(null)}
      >
        {selectedPeriod ? (
          <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
            <LinearGradient
              colors={[tokens.deepPurple, tokens.primary, tokens.electricBlue]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.detailHeader}
            >
              <View style={styles.detailHeaderRow}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <Pressable
                    onPress={() => setSelectedPeriod(null)}
                    style={[styles.headerBackBtn, webNoOutline]}
                  >
                    <ArrowLeft size={18} color="#FFFFFF" />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailHeaderTitle}>Period Details</Text>
                    <Text style={styles.detailHeaderSub} numberOfLines={1}>
                      {selectedPeriod.className} · Sec {selectedPeriod.sectionName || "A"} ·{" "}
                      {selectedPeriod.subjectName}
                    </Text>
                  </View>
                </View>
                <View style={styles.headerBadgePill}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                    P{selectedPeriod.periodNumber}
                  </Text>
                </View>
              </View>
            </LinearGradient>

            <ScrollView
              contentContainerStyle={{ padding: SPACING.md, gap: 12, paddingBottom: 36 }}
              style={{ marginTop: -22 }}
            >
              {/* Hero Summary Card */}
              {(() => {
                const live = getPeriodLiveStatus(
                  selectedDay,
                  selectedPeriod.startTime,
                  selectedPeriod.endTime,
                );
                const vis = subjectVisual(selectedPeriod.subjectName);
                const IconComp = vis.Icon;
                const liveColors =
                  live === "Current"
                    ? { bg: tokens.successTintBg, fg: tokens.successTintText }
                    : live === "Completed"
                      ? { bg: tokens.lavenderBg, fg: tokens.primary }
                      : { bg: tokens.blueTintBg, fg: tokens.blueTintText };
                const stuCount = countStudentsInClass(
                  selectedPeriod.className,
                  selectedPeriod.sectionName,
                );
                return (
                  <View
                    style={[
                      styles.detailCard,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={styles.scheduleCardHeader}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                        <View style={[styles.heroIconBox, { backgroundColor: tokens.lavenderBg }]}>
                          <IconComp size={24} color={tokens.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                            {selectedPeriod.subjectName}
                          </Text>
                          <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                            {formatTime12(selectedPeriod.startTime)} –{" "}
                            {formatTime12(selectedPeriod.endTime)} ·{" "}
                            {durationLabel(selectedPeriod.startTime, selectedPeriod.endTime)}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.countPill, { backgroundColor: liveColors.bg }]}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: liveColors.fg }}>
                          {live}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.grid3Stats,
                        { borderTopColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={styles.grid3Cell}>
                        <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Class</Text>
                        <Text style={[styles.filterValue, { color: tokens.textPrimary }]}>
                          {selectedPeriod.className} – {selectedPeriod.sectionName || "A"}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.grid3Cell,
                          { borderLeftWidth: 1, borderRightWidth: 1, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Room</Text>
                        <Text style={[styles.filterValue, { color: tokens.textPrimary }]}>
                          {selectedPeriod.roomNumber ? `Room ${selectedPeriod.roomNumber}` : "TBD"}
                        </Text>
                      </View>
                      <View style={styles.grid3Cell}>
                        <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                          Students
                        </Text>
                        <Text style={[styles.filterValue, { color: tokens.textPrimary }]}>
                          {stuCount}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })()}

              {/* Period Information */}
              <View
                style={[
                  styles.detailCard,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.sectionHeadRow, { borderBottomColor: tokens.surfaceBorder }]}>
                  <Clock size={17} color={tokens.primary} />
                  <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                    Period Information
                  </Text>
                </View>
                {[
                  ["Period Number", `Period ${selectedPeriod.periodNumber} (P${selectedPeriod.periodNumber})`],
                  ["Start Time", formatTime12(selectedPeriod.startTime)],
                  ["End Time", formatTime12(selectedPeriod.endTime)],
                  ["Duration", durationLabel(selectedPeriod.startTime, selectedPeriod.endTime)],
                  [
                    "Subject",
                    selectedPeriod.subjectCode
                      ? `${selectedPeriod.subjectName} (${selectedPeriod.subjectCode})`
                      : selectedPeriod.subjectName,
                  ],
                ].map(([k, v], idx, arr) => (
                  <View
                    key={k}
                    style={[
                      styles.kvRow,
                      {
                        borderBottomColor: tokens.surfaceBorder,
                        borderBottomWidth: idx === arr.length - 1 ? 0 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.kvKey, { color: tokens.textMuted }]}>{k}</Text>
                    <Text style={[styles.kvVal, { color: tokens.textPrimary }]}>{v}</Text>
                  </View>
                ))}
              </View>

              {/* Academic Information */}
              <View
                style={[
                  styles.detailCard,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.sectionHeadRow, { borderBottomColor: tokens.surfaceBorder }]}>
                  <GraduationCap size={17} color={tokens.primary} />
                  <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                    Academic Information
                  </Text>
                </View>
                {[
                  ["Academic Session", selectedPeriod.academicYear || "Current Session"],
                  ["Class", selectedPeriod.className || "—"],
                  ["Section", `Section ${selectedPeriod.sectionName || "A"}`],
                  ["Room / Hall", selectedPeriod.roomNumber ? `Room ${selectedPeriod.roomNumber}` : "—"],
                  ["Assigned Teacher", selectedPeriod.teacherName || teacherName || "—"],
                ].map(([k, v], idx, arr) => (
                  <View
                    key={k}
                    style={[
                      styles.kvRow,
                      {
                        borderBottomColor: tokens.surfaceBorder,
                        borderBottomWidth: idx === arr.length - 1 ? 0 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.kvKey, { color: tokens.textMuted }]}>{k}</Text>
                    <Text style={[styles.kvVal, { color: tokens.textPrimary }]}>{v}</Text>
                  </View>
                ))}
              </View>

              {/* Additional Information + Daily Session Logger */}
              <View
                style={[
                  styles.detailCard,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.sectionHeadRow, { borderBottomColor: tokens.surfaceBorder }]}>
                  <Info size={17} color={tokens.primary} />
                  <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                    Additional Information
                  </Text>
                </View>
                <View style={[styles.kvRow, { borderBottomColor: tokens.surfaceBorder }]}>
                  <Text style={[styles.kvKey, { color: tokens.textMuted }]}>Period Date</Text>
                  <Text style={[styles.kvVal, { color: tokens.textPrimary }]}>
                    {activeDateHeading}
                  </Text>
                </View>
                <View style={{ paddingTop: 6, gap: 6 }}>
                  <Text style={[styles.kvKey, { color: tokens.textMuted }]}>
                    Daily Session Log / Notes
                  </Text>
                  {selectedPeriodLog ? (
                    <View style={[styles.noteBox, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                        {selectedPeriodLog.topicTaught}
                      </Text>
                      {selectedPeriodLog.summary ? (
                        <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                          {selectedPeriodLog.summary}
                        </Text>
                      ) : null}
                    </View>
                  ) : (
                    <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                      No session log recorded for this period yet.
                    </Text>
                  )}

                  {logFormOpen ? (
                    <View style={{ gap: 8, marginTop: 4 }}>
                      <TextInput
                        value={topicDraft}
                        onChangeText={setTopicDraft}
                        placeholder="Topic taught today"
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.inputBox,
                          webNoOutline,
                          {
                            backgroundColor: tokens.surfaceCard,
                            borderColor: tokens.surfaceBorder,
                            color: tokens.textPrimary,
                          },
                        ]}
                      />
                      <TextInput
                        value={notesDraft}
                        onChangeText={setNotesDraft}
                        placeholder="Notes or special instructions (optional)"
                        placeholderTextColor={tokens.textMuted}
                        multiline
                        style={[
                          styles.inputBox,
                          webNoOutline,
                          {
                            minHeight: 60,
                            textAlignVertical: "top",
                            backgroundColor: tokens.surfaceCard,
                            borderColor: tokens.surfaceBorder,
                            color: tokens.textPrimary,
                          },
                        ]}
                      />
                      <Pressable
                        disabled={savingLog || topicDraft.trim().length < 2}
                        onPress={async () => {
                          await onSaveDailyLog({
                            sessionDate: activeDateIso,
                            periodNumber: selectedPeriod.periodNumber,
                            className: selectedPeriod.className || "General",
                            sectionName: selectedPeriod.sectionName || "A",
                            subjectName: selectedPeriod.subjectName,
                            topicTaught: topicDraft.trim(),
                            summary: notesDraft.trim() || null,
                          });
                          setLogFormOpen(false);
                          setTopicDraft("");
                          setNotesDraft("");
                        }}
                        style={webNoOutline}
                      >
                        <LinearGradient
                          colors={[tokens.primary, tokens.deepPurple]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={[
                            styles.actionGradBtn,
                            { opacity: savingLog || topicDraft.trim().length < 2 ? 0.6 : 1 },
                          ]}
                        >
                          {savingLog ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.actionGradText}>Save Session Log</Text>
                          )}
                        </LinearGradient>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => setLogFormOpen(true)}
                      style={[
                        styles.inlineGhostBtn,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <ClipboardEdit size={14} color={tokens.primary} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                        {selectedPeriodLog ? "Update Session Log" : "Log Class Session"}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>

              {/* Quick Teaching Shortcuts */}
              <View style={styles.filterGrid2}>
                <Pressable
                  onPress={() => {
                    const cls = selectedPeriod.className;
                    const sec = selectedPeriod.sectionName;
                    setSelectedPeriod(null);
                    onOpenAttendance({ className: cls, sectionName: sec });
                  }}
                  style={[{ flex: 1 }, webNoOutline]}
                >
                  <LinearGradient
                    colors={[tokens.primary, tokens.deepPurple]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.actionGradBtn}
                  >
                    <ClipboardCheck size={16} color="#FFFFFF" />
                    <Text style={styles.actionGradText}>Mark Attendance</Text>
                  </LinearGradient>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const cls = selectedPeriod.className;
                    const sec = selectedPeriod.sectionName;
                    const subj = selectedPeriod.subjectName;
                    setSelectedPeriod(null);
                    onOpenHomework({ className: cls, sectionName: sec, subjectName: subj });
                  }}
                  style={[
                    styles.actionOutlineBtn,
                    webNoOutline,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <FileText size={16} color={tokens.primary} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                    Add Homework
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Exam Timetable Details Modal (matches ScholoNixExamTimetableDetails.html) */}
      <Modal
        visible={Boolean(selectedExamPaper)}
        animationType="slide"
        onRequestClose={() => setSelectedExamPaper(null)}
      >
        {selectedExamPaper ? (
          <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
            <LinearGradient
              colors={[tokens.deepPurple, tokens.primary, tokens.electricBlue]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.detailHeader}
            >
              <View style={styles.detailHeaderRow}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <Pressable
                    onPress={() => setSelectedExamPaper(null)}
                    style={[styles.headerBackBtn, webNoOutline]}
                  >
                    <ArrowLeft size={18} color="#FFFFFF" />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailHeaderTitle}>Exam Details</Text>
                    <Text style={styles.detailHeaderSub} numberOfLines={1}>
                      {selectedExamPaper.examTitle} · {selectedExamPaper.className}
                    </Text>
                  </View>
                </View>
                <View style={styles.headerBadgePill}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                    {selectedExamPaper.roomName || "Hall TBD"}
                  </Text>
                </View>
              </View>
            </LinearGradient>

            <ScrollView
              contentContainerStyle={{ padding: SPACING.md, gap: 12, paddingBottom: 36 }}
              style={{ marginTop: -22 }}
            >
              {/* Exam Hero Summary */}
              {(() => {
                const st = examDisplayStatus(selectedExamPaper);
                const c = badgeToneColors(st.tone);
                const candidates = countStudentsInClass(
                  selectedExamPaper.className,
                  selectedExamPaper.sectionName,
                );
                return (
                  <>
                    <View
                      style={[
                        styles.detailCard,
                        { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={styles.scheduleCardHeader}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                          <View style={[styles.heroIconBox, { backgroundColor: tokens.lavenderBg }]}>
                            <FileText size={24} color={tokens.primary} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                              {selectedExamPaper.subjectName}
                            </Text>
                            <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                              {formatExamDate(selectedExamPaper.examDate)} ·{" "}
                              {formatTime12(selectedExamPaper.startTime)} –{" "}
                              {formatTime12(selectedExamPaper.endTime)}
                            </Text>
                          </View>
                        </View>
                        <View style={[styles.countPill, { backgroundColor: c.bg }]}>
                          <Text style={{ fontSize: 11, fontWeight: "700", color: c.fg }}>
                            {st.label}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.grid3Stats, { borderTopColor: tokens.surfaceBorder }]}>
                        <View style={styles.grid3Cell}>
                          <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                            Duration
                          </Text>
                          <Text style={[styles.filterValue, { color: tokens.textPrimary }]}>
                            {durationLabel(selectedExamPaper.startTime, selectedExamPaper.endTime)}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.grid3Cell,
                            { borderLeftWidth: 1, borderRightWidth: 1, borderColor: tokens.surfaceBorder },
                          ]}
                        >
                          <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Hall</Text>
                          <Text style={[styles.filterValue, { color: tokens.textPrimary }]}>
                            {selectedExamPaper.roomName || "TBD"}
                          </Text>
                        </View>
                        <View style={styles.grid3Cell}>
                          <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                            Max Marks
                          </Text>
                          <Text style={[styles.filterValue, { color: tokens.textPrimary }]}>
                            {selectedExamPaper.maxMarks}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Examination Schedule */}
                    <View
                      style={[
                        styles.detailCard,
                        { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View
                        style={[styles.sectionHeadRow, { borderBottomColor: tokens.surfaceBorder }]}
                      >
                        <Calendar size={17} color={tokens.primary} />
                        <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                          Examination Schedule
                        </Text>
                      </View>
                      {[
                        ["Exam Name", selectedExamPaper.examTitle],
                        ["Date", formatExamDate(selectedExamPaper.examDate)],
                        ["Subject", selectedExamPaper.subjectName],
                        [
                          "Class / Section",
                          `${selectedExamPaper.className} – Sec ${selectedExamPaper.sectionName || "A"}`,
                        ],
                        [
                          "Start / End Time",
                          `${formatTime12(selectedExamPaper.startTime)} – ${formatTime12(selectedExamPaper.endTime)}`,
                        ],
                        [
                          "Duration",
                          durationLabel(selectedExamPaper.startTime, selectedExamPaper.endTime),
                        ],
                        ["Room / Hall", selectedExamPaper.roomName || "TBD"],
                        ["Passing Marks", `${selectedExamPaper.passingMarks} / ${selectedExamPaper.maxMarks}`],
                        ["Status", st.label],
                      ].map(([k, v], idx, arr) => (
                        <View
                          key={k}
                          style={[
                            styles.kvRow,
                            {
                              borderBottomColor: tokens.surfaceBorder,
                              borderBottomWidth: idx === arr.length - 1 ? 0 : 1,
                            },
                          ]}
                        >
                          <Text style={[styles.kvKey, { color: tokens.textMuted }]}>{k}</Text>
                          <Text style={[styles.kvVal, { color: tokens.textPrimary }]}>{v}</Text>
                        </View>
                      ))}
                    </View>

                    {/* Invigilation & Seating */}
                    <View
                      style={[
                        styles.detailCard,
                        { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View
                        style={[styles.sectionHeadRow, { borderBottomColor: tokens.surfaceBorder }]}
                      >
                        <BadgeCheck size={17} color={tokens.primary} />
                        <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                          Invigilation & Seating
                        </Text>
                      </View>
                      {[
                        ["Assigned Invigilator", teacherName || "Assigned Faculty"],
                        ["Total Candidates", `${candidates} Students`],
                        ["Reporting Time", subtractMinutesLabel(selectedExamPaper.startTime, 30)],
                      ].map(([k, v], idx, arr) => (
                        <View
                          key={k}
                          style={[
                            styles.kvRow,
                            {
                              borderBottomColor: tokens.surfaceBorder,
                              borderBottomWidth: idx === arr.length - 1 ? 0 : 1,
                            },
                          ]}
                        >
                          <Text style={[styles.kvKey, { color: tokens.textMuted }]}>{k}</Text>
                          <Text style={[styles.kvVal, { color: tokens.textPrimary }]}>{v}</Text>
                        </View>
                      ))}
                    </View>

                    {/* Invigilation Instructions */}
                    <View
                      style={[
                        styles.detailCard,
                        { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View
                        style={[styles.sectionHeadRow, { borderBottomColor: tokens.surfaceBorder }]}
                      >
                        <ListChecks size={17} color={tokens.primary} />
                        <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>
                          Invigilation Instructions
                        </Text>
                      </View>
                      <View style={{ gap: 8, paddingTop: 4 }}>
                        {(selectedExamPaper.instructions
                          ? [selectedExamPaper.instructions]
                          : []
                        )
                          .concat([
                            "Verify student admit cards and school ID badges at hall entry.",
                            "Distribute question papers 10 minutes before start for reading.",
                            "Collect attendance sheets and seal unused booklets after roll call.",
                          ])
                          .map((line, i) => (
                            <View
                              key={i}
                              style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}
                            >
                              <CheckCircle2 size={15} color={tokens.primary} style={{ marginTop: 1 }} />
                              <Text
                                style={{
                                  fontSize: 12.5,
                                  color: tokens.textPrimary,
                                  flex: 1,
                                  lineHeight: 18,
                                }}
                              >
                                {line}
                              </Text>
                            </View>
                          ))}
                      </View>
                    </View>

                    {/* Exam Actions */}
                    <View style={styles.filterGrid2}>
                      <Pressable
                        onPress={() => {
                          const cls = selectedExamPaper.className;
                          const sec = selectedExamPaper.sectionName;
                          setSelectedExamPaper(null);
                          onOpenAttendance({ className: cls, sectionName: sec });
                        }}
                        style={[{ flex: 1 }, webNoOutline]}
                      >
                        <LinearGradient
                          colors={[tokens.primary, tokens.deepPurple]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.actionGradBtn}
                        >
                          <CalendarCheck size={16} color="#FFFFFF" />
                          <Text style={styles.actionGradText}>Exam Attendance</Text>
                        </LinearGradient>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setSelectedExamPaper(null);
                          onOpenExams();
                        }}
                        style={[
                          styles.actionOutlineBtn,
                          webNoOutline,
                          {
                            backgroundColor: tokens.surfaceElevated,
                            borderColor: tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <Calendar size={16} color={tokens.primary} />
                        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                          All Exams
                        </Text>
                      </Pressable>
                    </View>
                  </>
                );
              })()}
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Filter Picker Modals */}
      <PickerSheetModal
        visible={pickerOpen === "session"}
        title="Select Academic Session"
        mode={mode}
        selectedValue={selectedSession}
        options={[
          { value: "ALL", label: "All Sessions" },
          ...sessionOptions.map((s) => ({ value: s, label: s })),
        ]}
        onSelect={setSelectedSession}
        onClose={() => setPickerOpen(null)}
      />

      <PickerSheetModal
        visible={pickerOpen === "class"}
        title="Select Class"
        mode={mode}
        selectedValue={effectiveClass}
        options={[
          ...(activeTab === "my" ? [{ value: "ALL", label: "All Classes" }] : []),
          ...classOptions.map((c) => ({ value: c, label: c })),
        ]}
        onSelect={setSelectedClass}
        onClose={() => setPickerOpen(null)}
      />

      <PickerSheetModal
        visible={pickerOpen === "section"}
        title="Select Section"
        mode={mode}
        selectedValue={effectiveSection}
        options={[
          ...(activeTab === "my" ? [{ value: "ALL", label: "All Sections" }] : []),
          ...sectionOptions.map((s) => ({ value: s, label: `Section ${s}` })),
        ]}
        onSelect={setSelectedSection}
        onClose={() => setPickerOpen(null)}
      />

      <PickerSheetModal
        visible={pickerOpen === "exam"}
        title="Select Examination"
        mode={mode}
        selectedValue={selectedExamId}
        options={[{ value: "ALL", label: "All Examinations" }, ...examOptions]}
        onSelect={setSelectedExamId}
        onClose={() => setPickerOpen(null)}
      />

      <PickerSheetModal
        visible={pickerOpen === "examClass"}
        title="Select Class & Section"
        mode={mode}
        selectedValue={selectedExamClass}
        options={[
          { value: "ALL", label: "All Assigned Classes" },
          ...examClassOptions.map((k) => ({
            value: k,
            label: k.replace("::", " – Sec "),
          })),
        ]}
        onSelect={setSelectedExamClass}
        onClose={() => setPickerOpen(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tabBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    gap: 4,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 3,
  },
  tabPillActive: {
    borderRadius: RADII.pill,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabPill: {
    borderRadius: RADII.pill,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  tabText: { fontSize: 12, fontWeight: "600" },
  filterGrid3: { flexDirection: "row", gap: 6 },
  filterGrid2: { flexDirection: "row", gap: 8 },
  filterCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  filterLabel: { fontSize: 11, fontWeight: "600" },
  filterValue: { fontSize: 12.5, fontWeight: "700" },
  dayStripRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dayArrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dayPillActive: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: "center",
  },
  dayPill: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: "center",
  },
  dayCodeActive: { fontSize: 12, fontWeight: "800", color: "#FFFFFF" },
  dayDateActive: { fontSize: 10.5, fontWeight: "600", color: "#FFFFFF" },
  dayCode: { fontSize: 12, fontWeight: "700" },
  dayDate: { fontSize: 10.5, fontWeight: "600" },
  scheduleCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 3,
  },
  scheduleCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  scheduleHeading: { fontSize: 14.5, fontWeight: "800", flex: 1 },
  countPill: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 4 },
  emptyBox: { paddingVertical: 26, alignItems: "center", gap: 6 },
  periodRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 10,
  },
  periodNumBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  timeStack: {
    paddingRight: 8,
    borderRightWidth: 1,
    minWidth: 74,
  },
  timeText: { fontSize: 10.5, fontWeight: "600", lineHeight: 14 },
  subjectIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  periodTitle: { fontSize: 13.5, fontWeight: "700", flexShrink: 1 },
  periodSub: { fontSize: 11.5, fontWeight: "500", marginTop: 1 },
  nowPill: { borderRadius: RADII.pill, paddingHorizontal: 6, paddingVertical: 2 },
  breakRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  breakIconBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  examCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#4920B8",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  examCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 8,
  },
  detailHeader: {
    paddingTop: Platform.OS === "ios" ? 56 : 36,
    paddingBottom: 38,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  detailHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  detailHeaderTitle: { fontSize: 19, fontWeight: "800", color: "#FFFFFF" },
  detailHeaderSub: { fontSize: 12, color: "rgba(255,255,255,0.9)" },
  headerBadgePill: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  detailCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 6,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  heroIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTitle: { fontSize: 15, fontWeight: "800" },
  grid3Stats: {
    flexDirection: "row",
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 6,
  },
  grid3Cell: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4 },
  sectionHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingBottom: 8,
    borderBottomWidth: 1,
    marginBottom: 2,
  },
  kvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
  },
  kvKey: { fontSize: 12, fontWeight: "600" },
  kvVal: { fontSize: 12.5, fontWeight: "700", textAlign: "right", flexShrink: 1 },
  noteBox: { borderRadius: 12, padding: 10, gap: 3 },
  inputBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  inlineGhostBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.pill,
    paddingVertical: 9,
    paddingHorizontal: 14,
    alignSelf: "flex-start",
  },
  actionGradBtn: {
    minHeight: 46,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  actionGradText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  actionOutlineBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.48)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 16, fontWeight: "800" },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
