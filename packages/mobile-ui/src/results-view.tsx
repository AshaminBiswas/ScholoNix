import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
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
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileText,
  FlaskConical,
  Globe,
  Languages,
  Monitor,
  Palette,
  Share2,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react-native";
import {
  RADII,
  SPACING,
  getResultsThemeTokens,
  type BuildExamResultPdfInput,
  type MobileLocale,
  type MobileSchoolSummary,
  type PortalExamResultItem,
  type PortalExamScheduleItem,
  type PortalStudentSummary,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { ResultsSkeleton } from "./skeleton";
import { StudentAvatar } from "./student-avatar";
import {
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

type ResultsTabKey = "overview" | "exams";
type NormalizedExamStatus = "COMPLETED" | "PENDING" | "FAILED";

export interface ResultsWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface ResultsViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  school?: MobileSchoolSummary | null;
  selectedChild: PortalStudentSummary | null;
  childrenList?: ResultsWardOption[];
  selectedChildId?: string | null;
  examResults: PortalExamResultItem[];
  publishedExamSchedules?: PortalExamScheduleItem[];
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => void;
  onSelectChild?: (studentId: string) => void;
  onDownloadPdf?: (input: BuildExamResultPdfInput) => Promise<void> | void;
  onBack: () => void;
  isFocused?: boolean;
}

interface GroupedSubjectLine {
  id: string;
  subject: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  remarks?: string | null;
}

interface GroupedExamRecord {
  key: string;
  title: string;
  term: string;
  academicYear: string;
  dateLabel: string;
  rawDate: string | null;
  status: NormalizedExamStatus;
  obtainedMarks: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  subjects: GroupedSubjectLine[];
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
  if (locale === "bn") return "bn-IN";
  if (locale === "ar") return "ar-EG";
  return "en-GB";
}

function computeLetterGrade(pct: number): string {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C";
  if (pct >= 35) return "D";
  return "F";
}

function formatExamMonthLabel(
  isoDate: string | null | undefined,
  fallbackTerm: string,
  locale: MobileLocale,
): string {
  if (isoDate) {
    const dt = new Date(isoDate);
    if (Number.isFinite(dt.getTime())) {
      return dt.toLocaleDateString(resolveLocaleTag(locale), {
        month: "short",
        year: "numeric",
      });
    }
  }
  return fallbackTerm;
}

function normalizeExamStatus(raw?: string): NormalizedExamStatus {
  const upper = (raw || "").toUpperCase();
  if (upper.includes("PEND") || upper.includes("SCHED") || upper.includes("UPCOM")) {
    return "PENDING";
  }
  if (upper.includes("FAIL")) return "FAILED";
  return "COMPLETED";
}

function formatShortSubjectName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 10) return trimmed;
  return trimmed.split(/\s+/)[0] ?? trimmed.slice(0, 10);
}

function renderSubjectIcon(subjectName: string, color: string) {
  const lower = subjectName.toLowerCase();
  if (/math|algebra|geometry|calculus|arith/.test(lower)) {
    return <Calculator size={17} color={color} />;
  }
  if (/science|physics|chem|bio|lab/.test(lower)) {
    return <FlaskConical size={17} color={color} />;
  }
  if (/social|history|geo|civic|politic|econ/.test(lower)) {
    return <Globe size={17} color={color} />;
  }
  if (/hindi|sanskrit|urdu|french|spanish|arabic|lang/.test(lower)) {
    return <Languages size={17} color={color} />;
  }
  if (/art|craft|draw|paint|music|dance/.test(lower)) {
    return <Palette size={17} color={color} />;
  }
  if (/computer|coding|tech|it\b|informatics/.test(lower)) {
    return <Monitor size={17} color={color} />;
  }
  return <BookOpen size={17} color={color} />;
}

export function ResultsView({
  mode,
  locale,
  school,
  selectedChild,
  childrenList = [],
  selectedChildId,
  examResults,
  publishedExamSchedules = [],
  loading,
  refreshing,
  errorMessage,
  onRefresh,
  onSelectChild,
  onDownloadPdf,
  onBack,
  isFocused = true,
}: ResultsViewProps) {
  const { t } = useTranslation();
  const tokens = getResultsThemeTokens(mode);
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

  const [activeTab, setActiveTab] = useState<ResultsTabKey>("overview");
  const [detailExamKey, setDetailExamKey] = useState<string | null>(null);
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);
  const [examPickerOpen, setExamPickerOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const viewTransition = useSmoothKeyTransition(
    detailExamKey ? `detail:${detailExamKey}` : activeTab,
    6,
  );

  useHardwareBack(() => {
    if (examPickerOpen) {
      setExamPickerOpen(false);
      return true;
    }
    if (monthPickerOpen) {
      setMonthPickerOpen(false);
      return true;
    }
    if (yearPickerOpen) {
      setYearPickerOpen(false);
      return true;
    }
    if (studentDropdownOpen) {
      setStudentDropdownOpen(false);
      return true;
    }
    if (detailExamKey) {
      setDetailExamKey(null);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  useEffect(() => {
    if (!toastText) return;
    const timer = setTimeout(() => setToastText(null), 2400);
    return () => clearTimeout(timer);
  }, [toastText]);

  const fallbackAcademicYear = selectedChild?.currentAcademicYear || "2026–27";

  // Group SaaS examResults + pending published schedules by Academic Year & Exam Title
  const groupedExams: GroupedExamRecord[] = useMemo(() => {
    const bucketMap = new Map<
      string,
      {
        title: string;
        term: string;
        academicYear: string;
        rawDate: string | null;
        statuses: NormalizedExamStatus[];
        subjects: GroupedSubjectLine[];
      }
    >();

    for (const item of examResults) {
      const title = (item.examTitle || item.term || "Examination").trim();
      const academicYear = (item.academicYear || fallbackAcademicYear).trim();
      const key = `${academicYear}::${title.toLowerCase()}`;
      const maxMarks = Math.max(1, Number(item.maxMarks) || 100);
      const obtained = Math.max(0, Number(item.marksObtained) || 0);
      const pct = Math.round((obtained / maxMarks) * 100);
      const grade = item.grade?.trim() || computeLetterGrade(pct);
      const status = normalizeExamStatus(item.status);

      const existing = bucketMap.get(key);
      const subjectRow: GroupedSubjectLine = {
        id: item.id,
        subject: item.subject,
        marksObtained: obtained,
        maxMarks,
        percentage: pct,
        grade,
        remarks: item.remarks ?? null,
      };

      if (existing) {
        existing.subjects.push(subjectRow);
        existing.statuses.push(status);
        if (!existing.rawDate && item.examDate) {
          existing.rawDate = item.examDate;
        }
      } else {
        bucketMap.set(key, {
          title,
          term: item.term,
          academicYear,
          rawDate: item.examDate ?? null,
          statuses: [status],
          subjects: [subjectRow],
        });
      }
    }

    // Add published upcoming/pending exam schedules that don't yet have marks
    for (const sched of publishedExamSchedules) {
      const title = (sched.examTitle || sched.term || "Scheduled Exam").trim();
      const year = (sched.academicYear || fallbackAcademicYear).trim();
      const key = `${year}::${title.toLowerCase()}`;
      if (!bucketMap.has(key)) {
        bucketMap.set(key, {
          title,
          term: sched.term || title,
          academicYear: year,
          rawDate: sched.examDate || null,
          statuses: ["PENDING"],
          subjects: [],
        });
      }
    }

    const result: GroupedExamRecord[] = Array.from(bucketMap.entries()).map(
      ([key, b]) => {
        const obtainedMarks = b.subjects.reduce((acc, s) => acc + s.marksObtained, 0);
        const maxMarks = b.subjects.reduce((acc, s) => acc + s.maxMarks, 0);
        const percentage = maxMarks > 0 ? Math.round((obtainedMarks / maxMarks) * 100) : 0;
        const status: NormalizedExamStatus =
          b.subjects.length === 0 || b.statuses.every((s) => s === "PENDING")
            ? "PENDING"
            : b.statuses.some((s) => s === "FAILED")
              ? "FAILED"
              : "COMPLETED";

        return {
          key,
          title: b.title,
          term: b.term,
          academicYear: b.academicYear,
          rawDate: b.rawDate,
          dateLabel: formatExamMonthLabel(b.rawDate, b.term, locale),
          status,
          obtainedMarks,
          maxMarks,
          percentage,
          grade: status === "PENDING" ? "—" : computeLetterGrade(percentage),
          subjects: b.subjects,
        };
      },
    );

    return result.sort((a, b) => {
      if (a.academicYear !== b.academicYear) {
        return b.academicYear.localeCompare(a.academicYear);
      }
      if (a.rawDate && b.rawDate) {
        return b.rawDate.localeCompare(a.rawDate);
      }
      return 0;
    });
  }, [examResults, fallbackAcademicYear, locale, publishedExamSchedules]);

  const yearOptions = useMemo(() => {
    const years = Array.from(new Set(groupedExams.map((e) => e.academicYear)));
    if (years.length === 0) return [fallbackAcademicYear];
    return years;
  }, [fallbackAcademicYear, groupedExams]);

  const [selectedYear, setSelectedYear] = useState<string>(yearOptions[0] ?? fallbackAcademicYear);
  const activeYear = yearOptions.includes(selectedYear) ? selectedYear : yearOptions[0];

  const yearFilteredExams = useMemo(
    () => groupedExams.filter((e) => e.academicYear === activeYear),
    [activeYear, groupedExams],
  );

  const completedExams = useMemo(
    () => groupedExams.filter((e) => e.status !== "PENDING" && e.subjects.length > 0),
    [groupedExams],
  );

  const selectableOverviewExams = completedExams.length > 0 ? completedExams : groupedExams;
  const [selectedExamKey, setSelectedExamKey] = useState<string>(
    selectableOverviewExams[0]?.key ?? "",
  );

  const activeOverviewExam =
    selectableOverviewExams.find((e) => e.key === selectedExamKey) ??
    selectableOverviewExams[0] ??
    null;

  const activeWardId =
    selectedChildId || selectedChild?.id || childrenList[0]?.studentId;

  useEffect(() => {
    setDetailExamKey(null);
  }, [activeWardId]);

  const activeDetailExam = detailExamKey
    ? groupedExams.find((e) => e.key === detailExamKey) ?? null
    : null;

  const monthOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const ex of selectableOverviewExams) {
      if (!seen.has(ex.dateLabel)) {
        seen.set(ex.dateLabel, ex.key);
      }
    }
    return Array.from(seen.entries()).map(([dateLabel, examKey]) => ({
      dateLabel,
      examKey,
    }));
  }, [selectableOverviewExams]);

  const wardDisplayName =
    selectedChild?.studentName ||
    childrenList.find((w) => w.studentId === activeWardId)?.studentName ||
    "—";
  const wardFirstName = wardDisplayName.trim().split(/\s+/)[0] || wardDisplayName;
  const wardMeta = selectedChild
    ? `${selectedChild.currentGrade}  •  ${selectedChild.currentSection}`
    : (() => {
        const match = childrenList.find((w) => w.studentId === activeWardId);
        return match ? `${match.grade}  •  ${match.section}` : "";
      })();

  const openExamDetails = (examKey: string) => {
    setSelectedExamKey(examKey);
    setDetailExamKey(examKey);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleTriggerPdf = async (exam: GroupedExamRecord | null) => {
    if (!exam) return;
    const pdfPayload: BuildExamResultPdfInput = {
      schoolName: school?.name,
      studentName: wardDisplayName,
      studentMeta: wardMeta,
      examTitle: exam.title,
      examDate: exam.dateLabel,
      academicYear: exam.academicYear,
      obtainedMarks: exam.obtainedMarks,
      maxMarks: exam.maxMarks,
      percentage: exam.percentage,
      grade: exam.grade,
      subjects: exam.subjects.map((s) => ({
        subject: s.subject,
        marksObtained: s.marksObtained,
        maxMarks: s.maxMarks,
        percentage: s.percentage,
        grade: s.grade,
      })),
    };
    try {
      if (onDownloadPdf) {
        await onDownloadPdf(pdfPayload);
      } else {
        await Share.share({
          title: `${wardDisplayName} — ${exam.title}`,
          message: [
            `${school?.name || "ScholoNix"} — ${exam.title} (${exam.dateLabel})`,
            `${wardDisplayName} (${wardMeta})`,
            `${t("results.totalMarks")}: ${exam.obtainedMarks} / ${exam.maxMarks} (${exam.percentage}%, ${t("results.grade")} ${exam.grade})`,
            ...exam.subjects.map(
              (s) => `• ${s.subject}: ${s.marksObtained}/${s.maxMarks} (${s.percentage}%, ${s.grade})`,
            ),
          ].join("\n"),
        });
      }
    } catch {
      // Ignore Share sheet dismissal
    }
    setToastText(
      t("results.pdfReadyToast", { name: wardFirstName, exam: exam.title }),
    );
  };

  const handleShareResult = async (exam: GroupedExamRecord | null) => {
    if (!exam) return;
    try {
      await Share.share({
        title: `${wardDisplayName} — ${exam.title}`,
        message: `${wardDisplayName} (${wardMeta}) scored ${exam.percentage}% (${t("results.grade")} ${exam.grade}, ${exam.obtainedMarks}/${exam.maxMarks}) in ${exam.title}.`,
      });
    } catch {
      // Ignore dismissal
    }
    setToastText(t("results.shareCopiedToast", { name: wardFirstName }));
  };

  const renderExamStatusPill = (status: NormalizedExamStatus) => {
    if (status === "PENDING") {
      return (
        <View style={[styles.statusPill, { backgroundColor: tokens.pillPending.bg }]}>
          <Clock size={12} color={tokens.pillPending.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillPending.fg }]}>
            {t("results.pending")}
          </Text>
        </View>
      );
    }
    if (status === "FAILED") {
      return (
        <View style={[styles.statusPill, { backgroundColor: tokens.pillFailed.bg }]}>
          <X size={12} color={tokens.pillFailed.fg} strokeWidth={2.5} />
          <Text style={[styles.statusPillText, { color: tokens.pillFailed.fg }]}>
            {t("results.failed")}
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.statusPill, { backgroundColor: tokens.pillCompleted.bg }]}>
        <Check size={12} color={tokens.pillCompleted.fg} strokeWidth={2.6} />
        <Text style={[styles.statusPillText, { color: tokens.pillCompleted.fg }]}>
          {t("results.completed")}
        </Text>
      </View>
    );
  };

  const renderGradeBadge = (pct: number, grade: string) => {
    const tone =
      pct >= 70
        ? tokens.pillCompleted
        : pct >= 45
          ? tokens.pillPending
          : tokens.pillFailed;
    return (
      <View style={[styles.gradeBadge, { backgroundColor: tone.bg }]}>
        <Text style={[styles.gradeBadgeText, { color: tone.fg }]}>{grade}</Text>
      </View>
    );
  };

  const renderSummaryCard = (exam: GroupedExamRecord, isDetailCard: boolean) => {
    const isGood = exam.percentage >= 75;
    const arcLen =
      exam.status === "PENDING"
        ? 0
        : (Math.min(100, Math.max(0, exam.percentage)) / 100) * DONUT_CIRCUMFERENCE;
    const strokeColor = isGood ? tokens.donutScoreGood : tokens.donutScoreWarn;

    const bannerHeading =
      exam.percentage >= 85
        ? t("results.excellentPerformance")
        : exam.percentage >= 60
          ? t("results.goodPerformance")
          : t("results.needsAttentionPerformance");

    return (
      <View
        style={[
          styles.dashCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <View style={styles.donutSplitRow}>
          <View style={styles.donutWrap}>
            <Svg width={126} height={126} viewBox="0 0 120 120">
              <G transform="rotate(-90 60 60)">
                <Circle
                  cx={60}
                  cy={60}
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke={tokens.donutTrack}
                  strokeWidth={13}
                />
                {arcLen > 0 ? (
                  <Circle
                    cx={60}
                    cy={60}
                    r={DONUT_RADIUS}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={13}
                    strokeLinecap="round"
                    strokeDasharray={`${arcLen.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                    strokeDashoffset={0}
                  />
                ) : null}
              </G>
            </Svg>
            <View style={styles.donutCenterText}>
              <Text style={[styles.donutPctText, { color: tokens.textPrimary }]}>
                {exam.status === "PENDING" ? "—" : `${exam.percentage}%`}
              </Text>
              <Text style={[styles.donutSubText, { color: tokens.textMuted }]}>
                {t("results.overallScore")}
              </Text>
            </View>
          </View>

          <View style={[styles.miniCardsCol, { borderLeftColor: tokens.divider }]}>
            <View
              style={[
                styles.miniCard,
                { backgroundColor: tokens.miniCardBg, borderColor: tokens.miniCardBorder },
              ]}
            >
              <Trophy size={18} color={tokens.textAccent} />
              <View style={styles.miniCardTextWrap}>
                <Text style={[styles.miniCardValue, { color: tokens.textPrimary }]}>
                  {exam.status === "PENDING"
                    ? "—"
                    : `${exam.obtainedMarks} / ${exam.maxMarks}`}
                </Text>
                <Text style={[styles.miniCardLabel, { color: tokens.textAccent }]}>
                  {t("results.totalMarks")}
                </Text>
              </View>
            </View>

            {isDetailCard ? (
              <>
                <View
                  style={[
                    styles.miniCard,
                    { backgroundColor: tokens.miniCardBg, borderColor: tokens.miniCardBorder },
                  ]}
                >
                  <Award size={18} color={tokens.textAccent} />
                  <View style={styles.miniCardTextWrap}>
                    <Text style={[styles.miniCardValue, { color: tokens.textPrimary }]}>
                      {exam.grade}
                    </Text>
                    <Text style={[styles.miniCardLabel, { color: tokens.textAccent }]}>
                      {t("results.grade")}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.miniCard,
                    { backgroundColor: tokens.miniCardBg, borderColor: tokens.miniCardBorder },
                  ]}
                >
                  <BarChart3 size={18} color="#075BFF" />
                  <View style={styles.miniCardTextWrap}>
                    <Text style={[styles.miniCardValue, { color: tokens.textPrimary }]}>
                      {`${exam.subjects.length} / ${exam.subjects.length}`}
                    </Text>
                    <Text style={[styles.miniCardLabel, { color: tokens.textAccent }]}>
                      {t("results.subjects")}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              <>
                <View
                  style={[
                    styles.miniCard,
                    { backgroundColor: tokens.miniCardBg, borderColor: tokens.miniCardBorder },
                  ]}
                >
                  <BarChart3 size={18} color="#075BFF" />
                  <View style={styles.miniCardTextWrap}>
                    <Text style={[styles.miniCardValue, { color: tokens.textPrimary }]}>
                      {exam.status === "PENDING" ? "—" : `${exam.percentage}%`}
                    </Text>
                    <Text style={[styles.miniCardLabel, { color: tokens.textAccent }]}>
                      {t("results.percentage")}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.miniCard,
                    { backgroundColor: tokens.miniCardBg, borderColor: tokens.miniCardBorder },
                  ]}
                >
                  <Award size={18} color={tokens.textAccent} />
                  <View style={styles.miniCardTextWrap}>
                    <Text style={[styles.miniCardValue, { color: tokens.textPrimary }]}>
                      {exam.grade}
                    </Text>
                    <Text style={[styles.miniCardLabel, { color: tokens.textAccent }]}>
                      {t("results.grade")}
                    </Text>
                  </View>
                </View>
              </>
            )}
          </View>
        </View>

        <LinearGradient
          colors={isGood ? tokens.bannerGoodGradient : tokens.bannerWarnGradient}
          style={[
            styles.statusBanner,
            { borderColor: isGood ? tokens.bannerGoodBorder : tokens.bannerWarnBorder },
          ]}
        >
          <Award size={26} color={isGood ? tokens.bannerGoodIcon : tokens.bannerWarnIcon} />
          <View style={styles.bannerCopy}>
            <Text style={[styles.bannerHeading, { color: tokens.textPrimary }]}>
              {bannerHeading}
            </Text>
            <Text style={[styles.bannerSub, { color: tokens.textMuted }]}>
              {t("results.securedSummary", {
                name: wardFirstName,
                grade: exam.grade,
                pct: exam.percentage,
              })}
            </Text>
          </View>
        </LinearGradient>
      </View>
    );
  };

  const renderSubjectTable = (exam: GroupedExamRecord) => (
    <View
      style={[
        styles.tableCard,
        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
      ]}
    >
      <View
        style={[
          styles.tableHeaderRow,
          { backgroundColor: tokens.tableHeaderBg, borderBottomColor: tokens.divider },
        ]}
      >
        <Text style={[styles.thText, styles.colSubject, { color: tokens.textPrimary }]}>
          {t("results.subjectCol")}
        </Text>
        <Text style={[styles.thText, styles.colNum, { color: tokens.textPrimary }]}>
          {t("results.marksCol")}
        </Text>
        <Text style={[styles.thText, styles.colNum, { color: tokens.textPrimary }]}>
          {t("results.totalCol")}
        </Text>
        <Text style={[styles.thText, styles.colNum, { color: tokens.textPrimary }]}>
          {t("results.pctCol")}
        </Text>
        <Text style={[styles.thText, styles.colGrade, { color: tokens.textPrimary }]}>
          {t("results.gradeCol")}
        </Text>
      </View>

      {exam.subjects.map((sub, idx) => (
        <View
          key={sub.id}
          style={[
            styles.tableRow,
            idx < exam.subjects.length - 1
              ? { borderBottomWidth: 1, borderBottomColor: tokens.divider }
              : null,
          ]}
        >
          <View style={[styles.subjectCell, styles.colSubject]}>
            {renderSubjectIcon(sub.subject, tokens.textAccent)}
            <Text
              style={[styles.subjectNameText, { color: tokens.textPrimary }]}
              numberOfLines={1}
            >
              {sub.subject}
            </Text>
          </View>
          <Text style={[styles.marksBoldCell, styles.colNum, { color: tokens.textPrimary }]}>
            {sub.marksObtained}
          </Text>
          <Text style={[styles.totalMutedCell, styles.colNum, { color: tokens.textMuted }]}>
            {sub.maxMarks}
          </Text>
          <Text style={[styles.pctCell, styles.colNum, { color: tokens.textPrimary }]}>
            {sub.percentage}%
          </Text>
          <View style={[styles.gradeCellWrap, styles.colGrade]}>
            {renderGradeBadge(sub.percentage, sub.grade)}
          </View>
        </View>
      ))}
    </View>
  );

  const tabs: Array<{ key: ResultsTabKey; label: string }> = [
    { key: "overview", label: t("results.overviewTab") },
    { key: "exams", label: t("results.examResultsTab") },
  ];

  const detailSortedSubjects = useMemo(() => {
    if (!activeDetailExam || activeDetailExam.subjects.length === 0) return null;
    const sorted = [...activeDetailExam.subjects].sort(
      (a, b) => b.percentage - a.percentage || b.marksObtained - a.marksObtained,
    );
    const highest = sorted[0];
    const lowest = sorted[sorted.length - 1];
    if (!highest || !lowest) return null;
    return { highest, lowest };
  }, [activeDetailExam]);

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
              <SvgLinearGradient id="resHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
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
              stroke="url(#resHdrWave)"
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
                onPress={() => {
                  if (detailExamKey) {
                    setDetailExamKey(null);
                    scrollRef.current?.scrollTo({ y: 0, animated: true });
                  } else {
                    onBack();
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={
                  detailExamKey
                    ? t("results.backToResults")
                    : t("notifications.backToDashboard")
                }
                hitSlop={10}
                style={styles.backBtn}
              >
                <ArrowLeft size={22} color="#FFFFFF" />
              </Pressable>
              <View style={styles.headerSpacer} />
            </View>

            <View style={styles.headingRow}>
              {detailExamKey ? (
                <FileText size={28} color="#FFFFFF" />
              ) : (
                <BarChart3 size={30} color="#FFFFFF" />
              )}
              <Text style={styles.headingTitle}>
                {detailExamKey ? t("results.detailsTitle") : t("results.title")}
              </Text>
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
              <StudentAvatar
                photoUrl={selectedChild?.photoUrl}
                name={wardDisplayName}
                size={48}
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
                      setDetailExamKey(null);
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
                          {ward.grade}  •  {ward.section}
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

        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {loading ? (
            <ResultsSkeleton mode={mode} />
          ) : activeDetailExam ? (
            /* SUB-VIEW: RESULT DETAILS */
            <Animated.View style={[styles.tabStack, viewTransition]}>
              {/* Examination Information Card */}
              <View
                style={[
                  styles.examInfoCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                <View style={styles.examInfoLeft}>
                  <View style={[styles.examDocBadge, { backgroundColor: "rgba(104, 21, 245, 0.12)" }]}>
                    <FileText size={20} color="#6815F5" />
                  </View>
                  <View style={styles.dayTextWrap}>
                    <Text style={[styles.examCardTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {activeDetailExam.title}
                    </Text>
                    <View style={styles.examDateRow}>
                      <Calendar size={13} color={tokens.textAccent} />
                      <Text style={[styles.examDateText, { color: tokens.textMuted }]}>
                        {activeDetailExam.dateLabel}
                      </Text>
                    </View>
                  </View>
                </View>
                {renderExamStatusPill(activeDetailExam.status)}
              </View>

              {/* Overall Result Summary Card */}
              {renderSummaryCard(activeDetailExam, true)}

              {/* Subject wise Result OR Upcoming Exam Schedule */}
              {activeDetailExam.subjects.length === 0 ? (
                <View style={styles.tabStack}>
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    Exam Timetable ({publishedExamSchedules.filter((s) => (s.examTitle || s.term || "").trim().toLowerCase() === activeDetailExam.title.trim().toLowerCase()).length})
                  </Text>
                  {publishedExamSchedules
                    .filter(
                      (s) =>
                        (s.examTitle || s.term || "").trim().toLowerCase() ===
                        activeDetailExam.title.trim().toLowerCase(),
                    )
                    .map((s) => (
                      <View
                        key={s.id}
                        style={[
                          styles.scheduleCardItem,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        ]}
                      >
                        <View style={styles.scheduleTopRow}>
                          <Text style={[styles.scheduleSubject, { color: tokens.textPrimary }]}>
                            {s.subjectName}
                          </Text>
                          <View style={[styles.statusPill, { backgroundColor: tokens.pillPending.bg }]}>
                            <Clock size={12} color={tokens.pillPending.fg} />
                            <Text style={[styles.statusPillText, { color: tokens.pillPending.fg }]}>
                              {s.status || "Published"}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.scheduleMetaLine, { color: tokens.textMuted }]}>
                          {s.examDate} · {s.startTime} – {s.endTime}
                          {s.roomName ? ` · ${s.roomName}` : ""}
                        </Text>
                        <Text style={[styles.scheduleMetaLine, { color: tokens.textAccent }]}>
                          Max {s.maxMarks} Marks
                          {s.passingMarks ? ` · Pass ${s.passingMarks}` : ""}
                        </Text>
                        {s.instructions ? (
                          <Text style={[styles.scheduleInstr, { color: tokens.textMuted }]}>
                            {s.instructions}
                          </Text>
                        ) : null}
                      </View>
                    ))}
                </View>
              ) : (
                <View style={styles.tabStack}>
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {t("results.subjectWiseResult")}
                  </Text>
                  {renderSubjectTable(activeDetailExam)}
                </View>
              )}

              {/* Two-Column Highlights Cards (Highest & Lowest Marks) */}
              {detailSortedSubjects ? (
                <View style={styles.highlightsGrid}>
                  <LinearGradient
                    colors={tokens.highCardGradient}
                    style={[styles.highlightCard, { borderColor: tokens.highCardBorder }]}
                  >
                    <View
                      style={[
                        styles.highlightBadgeCircle,
                        { backgroundColor: tokens.highBadgeBg },
                      ]}
                    >
                      <TrendingUp size={18} color={tokens.highBadgeFg} />
                    </View>
                    <View style={styles.highlightTextCol}>
                      <Text style={[styles.highlightLabel, { color: tokens.textMuted }]}>
                        {t("results.highestMarks")}
                      </Text>
                      <Text
                        style={[styles.highlightValue, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {`${detailSortedSubjects.highest.marksObtained} (${formatShortSubjectName(detailSortedSubjects.highest.subject)})`}
                      </Text>
                    </View>
                  </LinearGradient>

                  <LinearGradient
                    colors={tokens.lowCardGradient}
                    style={[styles.highlightCard, { borderColor: tokens.lowCardBorder }]}
                  >
                    <View
                      style={[
                        styles.highlightBadgeCircle,
                        { backgroundColor: tokens.lowBadgeBg },
                      ]}
                    >
                      <TrendingDown size={18} color={tokens.lowBadgeFg} />
                    </View>
                    <View style={styles.highlightTextCol}>
                      <Text style={[styles.highlightLabel, { color: tokens.textMuted }]}>
                        {t("results.lowestMarks")}
                      </Text>
                      <Text
                        style={[styles.highlightValue, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {`${detailSortedSubjects.lowest.marksObtained} (${formatShortSubjectName(detailSortedSubjects.lowest.subject)})`}
                      </Text>
                    </View>
                  </LinearGradient>
                </View>
              ) : null}

              {/* Action Buttons Row: Download Result (PDF) & Share Result */}
              <View style={styles.detailsActionsRow}>
                <Pressable
                  onPress={() => void handleTriggerPdf(activeDetailExam)}
                  accessibilityRole="button"
                  style={styles.detailDownloadTouch}
                >
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.detailDownloadGrad}
                  >
                    <Download size={17} color="#FFFFFF" />
                    <Text style={styles.detailDownloadText} numberOfLines={1}>
                      {t("results.downloadPdf")}
                    </Text>
                  </LinearGradient>
                </Pressable>

                <Pressable
                  onPress={() => void handleShareResult(activeDetailExam)}
                  accessibilityRole="button"
                  style={[
                    styles.detailShareBtn,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <Share2 size={17} color="#6815F5" />
                  <Text
                    style={[styles.detailShareText, { color: tokens.textAccent }]}
                    numberOfLines={1}
                  >
                    {t("results.shareResult")}
                  </Text>
                </Pressable>
              </View>
            </Animated.View>
          ) : (
            /* MAIN VIEW: OVERVIEW & EXAM RESULTS */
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

              {/* Segmented 2-Tab Pill Bar (Overview | Exam Results) */}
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
                <Animated.View style={[styles.tabStack, viewTransition]}>
                  {activeOverviewExam ? (
                    <>
                      {/* Examination & Month Selectors Row */}
                      <View style={styles.dualSelectorRow}>
                        <Pressable
                          onPress={() => setExamPickerOpen(true)}
                          accessibilityRole="button"
                          style={[
                            styles.selectorPillFlex,
                            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                          ]}
                        >
                          <View style={styles.selectorPillLeft}>
                            <CalendarCheck size={15} color={tokens.textAccent} />
                            <Text
                              style={[styles.selectorPillText, { color: tokens.textPrimary }]}
                              numberOfLines={1}
                            >
                              {activeOverviewExam.title}
                            </Text>
                          </View>
                          <ChevronDown size={15} color={tokens.textPrimary} />
                        </Pressable>

                        <Pressable
                          onPress={() => setMonthPickerOpen(true)}
                          accessibilityRole="button"
                          style={[
                            styles.selectorPillShrink,
                            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                          ]}
                        >
                          <Calendar size={14} color={tokens.textAccent} />
                          <Text style={[styles.selectorPillText, { color: tokens.textPrimary }]}>
                            {activeOverviewExam.dateLabel}
                          </Text>
                          <ChevronDown size={15} color={tokens.textPrimary} />
                        </Pressable>
                      </View>

                      {/* Overall Performance Summary Card */}
                      {renderSummaryCard(activeOverviewExam, false)}

                      {/* Subject wise Results Table Section */}
                      <View style={styles.tabStack}>
                        <View style={styles.sectionHeaderRow}>
                          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                            {t("results.subjectWiseResults")}
                          </Text>
                          <Pressable
                            onPress={() => openExamDetails(activeOverviewExam.key)}
                            accessibilityRole="button"
                            style={styles.viewDetailsBtn}
                          >
                            <Text style={[styles.viewDetailsText, { color: tokens.textAccent }]}>
                              {t("results.viewDetails")}
                            </Text>
                            <ArrowRight size={15} color={tokens.textAccent} />
                          </Pressable>
                        </View>

                        {activeOverviewExam.subjects.length > 0 ? (
                          renderSubjectTable(activeOverviewExam)
                        ) : (
                          <View
                            style={[
                              styles.dashCard,
                              styles.emptyStateCard,
                              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                            ]}
                          >
                            <BarChart3 size={30} color={tokens.textAccent} />
                            <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                              {t("results.noResultsBody")}
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* Centered Download Result (PDF) Pill */}
                      <Pressable
                        onPress={() => void handleTriggerPdf(activeOverviewExam)}
                        accessibilityRole="button"
                        style={styles.downloadPillOuter}
                      >
                        <LinearGradient
                          colors={tokens.downloadPillGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[
                            styles.downloadPillInner,
                            { borderColor: tokens.downloadPillBorder },
                          ]}
                        >
                          <FileText size={18} color="#6815F5" />
                          <Text
                            style={[
                              styles.downloadPillText,
                              { color: tokens.downloadPillText },
                            ]}
                          >
                            {t("results.downloadPdf")}
                          </Text>
                          <Download size={18} color="#6815F5" />
                        </LinearGradient>
                      </Pressable>
                    </>
                  ) : (
                    <View
                      style={[
                        styles.dashCard,
                        styles.emptyStateCard,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <BarChart3 size={34} color={tokens.textAccent} />
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        {t("results.noResultsTitle")}
                      </Text>
                      <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                        {t("results.noResultsBody")}
                      </Text>
                    </View>
                  )}
                </Animated.View>
              ) : null}

              {/* TAB 2: EXAM RESULTS LIST */}
              {activeTab === "exams" ? (
                <Animated.View style={[styles.tabStack, viewTransition]}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                      {t("results.examResultsTab")}
                    </Text>

                    <Pressable
                      onPress={() => setYearPickerOpen(true)}
                      accessibilityRole="button"
                      style={[
                        styles.selectorPillShrink,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Calendar size={14} color={tokens.textAccent} />
                      <Text style={[styles.selectorPillText, { color: tokens.textAccent }]}>
                        {t("results.academicYearPill", { year: activeYear })}
                      </Text>
                      <ChevronDown size={15} color={tokens.textPrimary} />
                    </Pressable>
                  </View>

                  {/* Upcoming Published Exam Schedules */}
                  {publishedExamSchedules.length > 0 ? (
                    <View style={styles.tabStack}>
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        Published Exam Schedule ({publishedExamSchedules.length})
                      </Text>
                      {publishedExamSchedules.slice(0, 6).map((s) => (
                        <View
                          key={`sched-${s.id}`}
                          style={[
                            styles.scheduleCardItem,
                            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                          ]}
                        >
                          <View style={styles.scheduleTopRow}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text
                                style={[styles.scheduleSubject, { color: tokens.textPrimary }]}
                                numberOfLines={1}
                              >
                                {s.subjectName}
                              </Text>
                              <Text
                                style={[styles.scheduleMetaLine, { color: tokens.textMuted }]}
                                numberOfLines={1}
                              >
                                {s.examTitle}
                              </Text>
                            </View>
                            <View
                              style={[styles.statusPill, { backgroundColor: tokens.pillCompleted.bg }]}
                            >
                              <CalendarCheck size={12} color={tokens.pillCompleted.fg} />
                              <Text
                                style={[styles.statusPillText, { color: tokens.pillCompleted.fg }]}
                              >
                                {s.status || "Published"}
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.scheduleMetaLine, { color: tokens.textPrimary }]}>
                            {s.examDate} · {s.startTime} – {s.endTime}
                            {s.roomName ? ` · ${s.roomName}` : ""}
                          </Text>
                          <Text style={[styles.scheduleMetaLine, { color: tokens.textAccent }]}>
                            Max {s.maxMarks}
                            {s.passingMarks ? ` · Pass ${s.passingMarks}` : ""}
                          </Text>
                          {s.instructions ? (
                            <Text style={[styles.scheduleInstr, { color: tokens.textMuted }]}>
                              {s.instructions}
                            </Text>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {/* Colorful Tinted Examination Cards List */}
                  {yearFilteredExams.length === 0 ? (
                    <View
                      style={[
                        styles.dashCard,
                        styles.emptyStateCard,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <BarChart3 size={34} color={tokens.textAccent} />
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        {t("results.noResultsTitle")}
                      </Text>
                      <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                        {t("results.noResultsBody")}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.examCardsList}>
                      {yearFilteredExams.map((ex, idx) => {
                      const theme =
                        tokens.examCardThemes[idx % tokens.examCardThemes.length] ??
                        tokens.examCardThemes[0];
                      const isDone = ex.status !== "PENDING";
                      return (
                        <Pressable
                          key={ex.key}
                          onPress={() => openExamDetails(ex.key)}
                          accessibilityRole="button"
                        >
                          <LinearGradient
                            colors={theme.gradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={[styles.examCard, { borderColor: theme.border }]}
                          >
                            {/* Card Header */}
                            <View style={styles.examCardTopRow}>
                              <View style={styles.examInfoLeft}>
                                <View
                                  style={[
                                    styles.examDocBadge,
                                    { backgroundColor: tokens.iconBoxBg },
                                  ]}
                                >
                                  <FileText size={20} color="#6815F5" />
                                </View>
                                <View style={styles.dayTextWrap}>
                                  <Text
                                    style={[
                                      styles.examCardTitle,
                                      { color: tokens.textPrimary },
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {ex.title}
                                  </Text>
                                  <View style={styles.examDateRow}>
                                    <Calendar size={12} color={tokens.textAccent} />
                                    <Text
                                      style={[
                                        styles.examDateText,
                                        { color: tokens.textMuted },
                                      ]}
                                    >
                                      {ex.dateLabel}
                                    </Text>
                                  </View>
                                </View>
                              </View>

                              <View style={styles.examRightMeta}>
                                {renderExamStatusPill(ex.status)}
                                <ChevronRight size={18} color={tokens.textAccent} />
                              </View>
                            </View>

                            {/* Bottom 3-Column Stats Container */}
                            <View
                              style={[
                                styles.examStatsInner,
                                {
                                  backgroundColor: tokens.statsInnerBg,
                                  borderColor: tokens.statsInnerBorder,
                                },
                              ]}
                            >
                              <View style={styles.examStatCol}>
                                <Trophy size={18} color={tokens.textAccent} />
                                <View style={styles.examStatCopy}>
                                  <Text
                                    style={[
                                      styles.examStatVal,
                                      { color: tokens.textPrimary },
                                    ]}
                                  >
                                    {isDone
                                      ? `${ex.obtainedMarks} / ${ex.maxMarks}`
                                      : "—"}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.examStatSub,
                                      { color: tokens.textMuted },
                                    ]}
                                  >
                                    {t("results.totalMarks")}
                                  </Text>
                                </View>
                              </View>

                              <View
                                style={[
                                  styles.examStatCol,
                                  styles.examStatDivider,
                                  { borderLeftColor: tokens.divider },
                                ]}
                              >
                                <BarChart3 size={18} color="#075BFF" />
                                <View style={styles.examStatCopy}>
                                  <Text
                                    style={[
                                      styles.examStatVal,
                                      { color: tokens.textPrimary },
                                    ]}
                                  >
                                    {isDone ? `${ex.percentage}%` : "—"}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.examStatSub,
                                      { color: tokens.textMuted },
                                    ]}
                                  >
                                    {t("results.percentage")}
                                  </Text>
                                </View>
                              </View>

                              <View
                                style={[
                                  styles.examStatCol,
                                  styles.examStatDivider,
                                  { borderLeftColor: tokens.divider },
                                ]}
                              >
                                <Award size={18} color={tokens.textAccent} />
                                <View style={styles.examStatCopy}>
                                  <Text
                                    style={[
                                      styles.examStatVal,
                                      { color: tokens.textPrimary },
                                    ]}
                                  >
                                    {isDone ? ex.grade : "—"}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.examStatSub,
                                      { color: tokens.textMuted },
                                    ]}
                                  >
                                    {t("results.grade")}
                                  </Text>
                                </View>
                              </View>
                            </View>
                          </LinearGradient>
                        </Pressable>
                      );
                    })}
                    </View>
                  )}
                </Animated.View>
              ) : null}
            </>
          )}
        </Animated.View>
      </ScrollView>

      {/* Examination Picker Modal */}
      <Modal
        visible={examPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setExamPickerOpen(false)}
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
                {t("results.selectExam")}
              </Text>
              <Pressable onPress={() => setExamPickerOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {selectableOverviewExams.map((ex) => {
                const isSel = ex.key === activeOverviewExam?.key;
                return (
                  <Pressable
                    key={ex.key}
                    onPress={() => {
                      setSelectedExamKey(ex.key);
                      setExamPickerOpen(false);
                    }}
                    style={[
                      styles.modalOptionRow,
                      {
                        backgroundColor: isSel
                          ? "rgba(104, 21, 245, 0.12)"
                          : "transparent",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <View style={styles.dayTextWrap}>
                      <Text
                        style={[styles.examCardTitle, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {ex.title}
                      </Text>
                      <Text style={[styles.examDateText, { color: tokens.textMuted }]}>
                        {ex.dateLabel}
                      </Text>
                    </View>
                    <Text style={[styles.viewDetailsText, { color: tokens.textAccent }]}>
                      {ex.status === "PENDING" ? "—" : `${ex.percentage}%`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Month Picker Modal */}
      <Modal
        visible={monthPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMonthPickerOpen(false)}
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
                {t("results.selectMonth")}
              </Text>
              <Pressable onPress={() => setMonthPickerOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {monthOptions.map((m) => {
                const isSel = m.dateLabel === activeOverviewExam?.dateLabel;
                return (
                  <Pressable
                    key={m.dateLabel}
                    onPress={() => {
                      setSelectedExamKey(m.examKey);
                      setMonthPickerOpen(false);
                    }}
                    style={[
                      styles.modalOptionRow,
                      {
                        backgroundColor: isSel
                          ? "rgba(104, 21, 245, 0.12)"
                          : "transparent",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.examCardTitle, { color: tokens.textPrimary }]}>
                      {m.dateLabel}
                    </Text>
                    {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Academic Year Picker Modal */}
      <Modal
        visible={yearPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setYearPickerOpen(false)}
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
                {t("results.selectAcademicYear")}
              </Text>
              <Pressable onPress={() => setYearPickerOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {yearOptions.map((yr) => {
                const isSel = yr === activeYear;
                return (
                  <Pressable
                    key={yr}
                    onPress={() => {
                      setSelectedYear(yr);
                      setYearPickerOpen(false);
                    }}
                    style={[
                      styles.modalOptionRow,
                      {
                        backgroundColor: isSel
                          ? "rgba(104, 21, 245, 0.12)"
                          : "transparent",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.examCardTitle, { color: tokens.textPrimary }]}>
                      {t("results.academicYearPill", { year: yr })}
                    </Text>
                    {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Toast Banner */}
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
  headerSpacer: { width: 38 },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 4,
  },
  headingTitle: {
    color: "#FFFFFF",
    fontSize: 28,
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
    gap: SPACING.md,
  },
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
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabActiveText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  tabInactiveInner: {
    borderRadius: RADII.pill,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabInactiveText: { fontSize: 13, fontWeight: "600" },
  tabStack: { gap: SPACING.md },
  dualSelectorRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  selectorPillFlex: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectorPillLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  selectorPillShrink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectorPillText: { fontSize: 12, fontWeight: "700" },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitle: { fontSize: 17, fontWeight: "800" },
  viewDetailsBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  viewDetailsText: { fontSize: 12, fontWeight: "700" },
  dashCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  emptyStateCard: {
    alignItems: "center",
    paddingVertical: SPACING.xxl,
  },
  emptyBody: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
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
  miniCardsCol: {
    flex: 1,
    borderLeftWidth: 1,
    paddingLeft: SPACING.md,
    gap: 8,
  },
  miniCard: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  miniCardTextWrap: { flex: 1 },
  miniCardValue: { fontSize: 14, fontWeight: "800" },
  miniCardLabel: { fontSize: 11, fontWeight: "600" },
  statusBanner: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  bannerCopy: { flex: 1, gap: 2 },
  bannerHeading: { fontSize: 14, fontWeight: "800" },
  bannerSub: { fontSize: 12, lineHeight: 17 },
  tableCard: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  colSubject: { flex: 2.3 },
  colNum: { flex: 0.9, textAlign: "center" },
  colGrade: { flex: 1, alignItems: "center" },
  thText: { fontSize: 11, fontWeight: "700" },
  subjectCell: { flexDirection: "row", alignItems: "center", gap: 7, paddingRight: 4 },
  subjectNameText: { fontSize: 12, fontWeight: "600", flex: 1 },
  marksBoldCell: { fontSize: 12, fontWeight: "800" },
  totalMutedCell: { fontSize: 12, fontWeight: "500" },
  pctCell: { fontSize: 12, fontWeight: "700" },
  gradeCellWrap: { alignItems: "center", justifyContent: "center" },
  gradeBadge: {
    minWidth: 32,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  gradeBadgeText: { fontSize: 11, fontWeight: "800" },
  downloadPillOuter: { alignSelf: "center", marginTop: 2 },
  downloadPillInner: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#6815F5",
    shadowOpacity: 0.14,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 3,
  },
  downloadPillText: { fontSize: 14, fontWeight: "700" },
  examCardsList: { gap: 12 },
  examCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 3,
  },
  examCardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  examInfoCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  examInfoLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  examDocBadge: {
    width: 38,
    height: 38,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  dayTextWrap: { flex: 1, gap: 2 },
  examCardTitle: { fontSize: 14, fontWeight: "800" },
  examDateRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  examDateText: { fontSize: 12, fontWeight: "500" },
  examRightMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  examStatsInner: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  examStatCol: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 4,
  },
  examStatDivider: { borderLeftWidth: 1 },
  examStatCopy: { gap: 1 },
  examStatVal: { fontSize: 12, fontWeight: "800" },
  examStatSub: { fontSize: 10, fontWeight: "500" },
  highlightsGrid: {
    flexDirection: "row",
    gap: 10,
  },
  highlightCard: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  highlightBadgeCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  highlightTextCol: { flex: 1, gap: 2 },
  highlightLabel: { fontSize: 11, fontWeight: "500" },
  highlightValue: { fontSize: 13, fontWeight: "800" },
  detailsActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  detailDownloadTouch: { flex: 3 },
  detailDownloadGrad: {
    borderRadius: RADII.pill,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  detailDownloadText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  detailShareBtn: {
    flex: 2,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  detailShareText: { fontSize: 13, fontWeight: "700" },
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
  modalOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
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
  scheduleCardItem: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  scheduleTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  scheduleSubject: {
    fontSize: 14,
    fontWeight: "700",
  },
  scheduleMetaLine: {
    fontSize: 12,
    fontWeight: "500",
  },
  scheduleInstr: {
    fontSize: 11.5,
    fontStyle: "italic",
    marginTop: 2,
  },
});
