import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BarChart3,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Edit3,
  FileCheck2,
  HelpCircle,
  Layers,
  Monitor,
  PlusSquare,
  Settings,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type TeacherMockExamItem,
} from "@scholonix/mobile-shared";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  TeacherDashboardHeader,
} from "../../src/components/ui";
import { readSecureValue, writeSecureValue } from "../../src/lib/storage";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

const SESSION_OPTIONS = ["2026 – 2027", "2025 – 2026", "2024 – 2025"] as const;
const EXAM_SETTINGS_KEY = "scholonix_teacher_exam_settings_v1";
const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

type ExamStatusKind = "scheduled" | "published" | "draft" | "completed";

interface UnifiedExamRow {
  id: string;
  examId?: string;
  title: string;
  classLabel: string;
  subjectLabel: string;
  dateIso: string;
  dayNum: string;
  monthLabel: string;
  status: ExamStatusKind;
  statusLabel: string;
  source: "mock" | "paper" | "event";
  targetRoute: Href;
  mockExam?: TeacherMockExamItem;
}

interface ExamPrefsState {
  defaultDurationMins: number;
  passingPct: number;
  showAnswerKeys: boolean;
}

const DEFAULT_EXAM_PREFS: ExamPrefsState = {
  defaultDurationMins: 45,
  passingPct: 35,
  showAnswerKeys: true,
};

function parseDayMonth(iso: string | null | undefined): { dayNum: string; monthLabel: string } {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) {
    return { dayNum: "—", monthLabel: "Exam" };
  }
  const dt = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) {
    return { dayNum: "—", monthLabel: "Exam" };
  }
  return {
    dayNum: String(dt.getUTCDate()).padStart(2, "0"),
    monthLabel: MONTH_SHORT[dt.getUTCMonth()] ?? "Exam",
  };
}

function formatClassLabel(className: string, sectionName?: string | null): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

export default function TeacherExamsDashboardScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const { width: viewportWidth } = useWindowDimensions();
  const isCompact = viewportWidth < 380;
  const contentMaxWidth = viewportWidth >= 1024 ? 860 : viewportWidth >= 680 ? 640 : 480;

  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const isOnline = useDriverStore((s) => s.isOnline);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [selectedSession, setSelectedSession] = useState<string>(SESSION_OPTIONS[0]);
  const [selectedExam, setSelectedExam] = useState<UnifiedExamRow | null>(null);
  const [activeSheet, setActiveSheet] = useState<
    "schedule" | "conduct" | "results" | "announcements" | "settings" | null
  >(null);
  const [examPrefs, setExamPrefs] = useState<ExamPrefsState>(DEFAULT_EXAM_PREFS);
  const [busyMockId, setBusyMockId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const showToast = (text: string, ok = true) => {
    setToast({ ok, text });
  };

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    let active = true;
    void readSecureValue(EXAM_SETTINGS_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Partial<ExamPrefsState>;
        setExamPrefs((prev) => ({ ...prev, ...parsed }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const updateExamPrefs = (patch: Partial<ExamPrefsState>, message = "Exam settings updated") => {
    const next: ExamPrefsState = { ...examPrefs, ...patch };
    setExamPrefs(next);
    void writeSecureValue(EXAM_SETTINGS_KEY, JSON.stringify(next)).catch(() => undefined);
    showToast(message);
  };

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 25_000,
  });

  const portal = portalQuery.data;
  const surfaceCardBg = isDark ? tokens.surfaceCard : "#FFFFFF";
  const subtleBorder = isDark ? tokens.surfaceBorder : "#E5E7F5";

  const teacherName =
    portal?.teacher?.fullName || user?.name || t("teacher.defaultName");
  const schoolName = portal?.schoolInfo?.name || school?.name || "ScholoNix";
  const unreadCount = (portal?.notifications ?? []).filter((n) => !n.isRead).length;

  const mockExams = useMemo(() => portal?.mockExams ?? [], [portal?.mockExams]);
  const assignedPapers = useMemo(
    () => portal?.assignedExamPapers ?? [],
    [portal?.assignedExamPapers],
  );
  const existingMarks = useMemo(
    () => portal?.existingExamMarks ?? portal?.examMarks ?? [],
    [portal?.examMarks, portal?.existingExamMarks],
  );
  const questionPapers = useMemo(() => {
    const list = portal?.questionPapers ?? [];
    const normSession = selectedSession.replace(/\s+/g, "");
    const filtered = list.filter(
      (q) => !q.academicYear || q.academicYear.replace(/\s+/g, "") === normSession,
    );
    return filtered.length > 0 ? filtered : list;
  }, [portal?.questionPapers, selectedSession]);

  const upcomingExamRows = useMemo<UnifiedExamRow[]>(() => {
    const rows: UnifiedExamRow[] = [];

    for (const mx of mockExams) {
      const { dayNum, monthLabel } = parseDayMonth(mx.scheduledDate);
      const status: ExamStatusKind =
        mx.status === "PUBLISHED"
          ? "published"
          : mx.status === "COMPLETED"
            ? "completed"
            : "draft";
      const statusLabel =
        mx.status === "PUBLISHED"
          ? "Published"
          : mx.status === "COMPLETED"
            ? "Completed"
            : "Draft";
      rows.push({
        id: `mock-${mx.id}`,
        title: mx.title,
        classLabel: formatClassLabel(mx.className, mx.sectionName),
        subjectLabel: mx.subjectName,
        dateIso: mx.scheduledDate,
        dayNum,
        monthLabel,
        status,
        statusLabel,
        source: "mock",
        targetRoute: "/(driver)/teacher-marks?tab=mock" as Href,
        mockExam: mx,
      });
    }

    for (const p of assignedPapers) {
      if (p.paperId.startsWith("mock-paper-")) continue;
      rows.push({
        id: `paper-${p.examId}-${p.paperId}`,
        examId: p.examId,
        title: p.examTitle,
        classLabel: formatClassLabel(p.className, p.sectionName),
        subjectLabel: p.subjectName,
        dateIso: "",
        dayNum: String(p.maxMarks),
        monthLabel: "Marks",
        status: "scheduled",
        statusLabel: "Scheduled",
        source: "paper",
        targetRoute: "/(driver)/teacher-marks?tab=official" as Href,
      });
    }

    for (const ev of portal?.upcomingEvents ?? portal?.events ?? []) {
      const isExamEvent = /exam|test|assessment|quiz/i.test(
        `${ev.eventType} ${ev.title}`,
      );
      if (!isExamEvent) continue;
      const { dayNum, monthLabel } = parseDayMonth(ev.startDate);
      rows.push({
        id: `ev-${ev.id}`,
        title: ev.title,
        classLabel: ev.classScope?.trim() || "School-Wide",
        subjectLabel: ev.eventType || "Exam",
        dateIso: ev.startDate,
        dayNum,
        monthLabel,
        status: "scheduled",
        statusLabel: "Scheduled",
        source: "event",
        targetRoute: "/(driver)/teacher-academics?tab=calendar" as Href,
      });
    }

    return rows.sort((a, b) => {
      if (a.dateIso && b.dateIso) return a.dateIso.localeCompare(b.dateIso);
      if (a.dateIso) return -1;
      if (b.dateIso) return 1;
      return a.title.localeCompare(b.title);
    });
  }, [assignedPapers, mockExams, portal?.events, portal?.upcomingEvents]);

  const activeExamCount = useMemo(() => {
    const activeMocks = mockExams.filter((m) => m.status !== "COMPLETED").length;
    return activeMocks + assignedPapers.length;
  }, [assignedPapers.length, mockExams]);

  const totalStudentsCount = portal?.rosterStudents?.length ?? portal?.linkedStudents?.length ?? 0;

  const recentResultItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      meta: string;
      dayNum: string;
      monthLabel: string;
      route: Href;
    }> = [];

    for (const mx of mockExams) {
      if (mx.marks.length === 0 && mx.status !== "COMPLETED") continue;
      const { dayNum, monthLabel } = parseDayMonth(mx.scheduledDate);
      items.push({
        id: `res-mock-${mx.id}`,
        title: mx.title,
        meta: `${mx.className} – ${mx.sectionName} · ${mx.marks.length} Graded`,
        dayNum,
        monthLabel,
        route: "/(driver)/teacher-marks?tab=mock" as Href,
      });
    }

    if (existingMarks.length > 0 && assignedPapers.length > 0) {
      const markedPaperIds = new Set(existingMarks.map((m) => `${m.examId}::${m.paperId}`));
      for (const p of assignedPapers) {
        if (!markedPaperIds.has(`${p.examId}::${p.paperId}`)) continue;
        items.push({
          id: `res-paper-${p.paperId}`,
          title: p.examTitle,
          meta: `${p.className} – ${p.sectionName} · Published`,
          dayNum: String(p.maxMarks),
          monthLabel: "Max",
          route: `/(driver)/teacher-exam-results?examId=${encodeURIComponent(p.examId)}` as Href,
        });
      }
    }
    return items.slice(0, 3);
  }, [assignedPapers, existingMarks, mockExams]);

  const examAnnouncements = useMemo(() => {
    const list: Array<{ id: string; text: string; date?: string; body?: string }> = [];
    for (const n of portal?.notices ?? []) {
      list.push({ id: `notice-${n.id}`, text: n.title, date: n.date, body: n.body });
    }
    for (const qp of questionPapers.slice(0, 2)) {
      list.push({
        id: `qp-${qp.id}`,
        text: `Question Bank: ${qp.title} (${qp.subjectName})`,
      });
    }
    return list;
  }, [portal?.notices, questionPapers]);

  const handleToggleMockPublish = async (mx: TeacherMockExamItem) => {
    setBusyMockId(mx.id);
    const nextStatus = mx.status === "PUBLISHED" ? "COMPLETED" : "PUBLISHED";
    try {
      await sendTeacherAction({
        action: "SAVE_MOCK_EXAM",
        id: mx.id,
        title: mx.title,
        className: mx.className,
        sectionName: mx.sectionName,
        subjectName: mx.subjectName,
        scheduledDate: mx.scheduledDate,
        durationMinutes: mx.durationMinutes,
        totalMarks: mx.totalMarks,
        passingMarks: mx.passingMarks,
        instructions: mx.instructions,
        status: nextStatus,
        questions: mx.questions,
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast(`${mx.title} marked ${nextStatus.toLowerCase()}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyMockId(null);
    }
  };

  const quickActions = [
    {
      key: "create",
      label: "Create Exam",
      bg: tokens.lavenderBg,
      icon: <PlusSquare size={20} color={tokens.primary} />,
      onPress: () => router.push("/(driver)/teacher-create-exam" as Href),
    },
    {
      key: "qbank",
      label: "Question Bank",
      bg: tokens.warningTintBg,
      icon: <Layers size={20} color={tokens.warning} />,
      onPress: () => router.push("/(driver)/teacher-question-bank" as Href),
    },
    {
      key: "schedule",
      label: "Exam Schedule",
      bg: tokens.blueTintBg,
      icon: <CalendarIcon size={20} color={tokens.electricBlue} />,
      onPress: () => router.push("/(driver)/teacher-exam-schedule" as Href),
    },
    {
      key: "conduct",
      label: "Conduct Exam",
      bg: tokens.lavenderBg,
      icon: <Monitor size={20} color={tokens.primary} />,
      onPress: () => setActiveSheet("conduct"),
    },
    {
      key: "submissions",
      label: "Submissions",
      bg: tokens.pinkTintBg,
      icon: <Users size={20} color={tokens.pink} />,
      onPress: () => router.push("/(driver)/teacher-exam-submissions" as Href),
    },
    {
      key: "evaluation",
      label: "Evaluation",
      bg: tokens.blueTintBg,
      icon: <ClipboardCheck size={20} color={tokens.electricBlue} />,
      onPress: () => router.push("/(driver)/teacher-exam-evaluation" as Href),
    },
    {
      key: "results",
      label: "Results",
      bg: tokens.successTintBg,
      icon: <BarChart3 size={20} color={tokens.success} />,
      onPress: () => router.push("/(driver)/teacher-exam-results" as Href),
    },
    {
      key: "settings",
      label: "Settings",
      bg: tokens.lavenderBg,
      icon: <Settings size={20} color={tokens.primary} />,
      onPress: () => router.push("/(driver)/teacher-exam-settings" as Href),
    },
  ];

  const getStatusBadgeStyle = (status: ExamStatusKind) => {
    if (status === "published") {
      return {
        bg: tokens.successTintBg,
        text: tokens.successTintText,
        icon: <CheckCircle2 size={12} color={tokens.success} />,
      };
    }
    if (status === "draft") {
      return {
        bg: tokens.warningTintBg,
        text: tokens.warningTintText,
        icon: <Edit3 size={12} color={tokens.warning} />,
      };
    }
    return {
      bg: tokens.blueTintBg,
      text: tokens.blueTintText,
      icon: <CalendarIcon size={12} color={tokens.electricBlue} />,
    };
  };

  const hero = (
    <TeacherDashboardHeader
      schoolName={schoolName}
      schoolLogoUrl={school?.logoUrl}
      teacherName={teacherName}
      roleBadge={portal?.teacher?.designation || undefined}
      unreadCount={unreadCount}
      sessionValue={selectedSession}
      sessionOptions={SESSION_OPTIONS}
      onSelectSession={(next) => {
        setSelectedSession(next);
        showToast(`Session switched to ${next}`);
      }}
      onPressNotifications={() => router.push("/(driver)/teacher-academics?tab=notices" as Href)}
      onPressMessages={() => router.push("/(driver)/teacher-messages" as Href)}
      onPressAvatar={() => router.push("/(driver)/settings" as Href)}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <ScreenScaffold
        hero={hero}
        overlapOffset={-20}
        refreshing={portalQuery.isRefetching}
        onRefresh={() => void portalQuery.refetch()}
        contentBottomPadding={120}
      >
        <View style={[styles.contentOuter, { maxWidth: contentMaxWidth }]}>
          {!isOnline ? <OfflineBanner /> : null}
          {portalQuery.isError ? (
            <ErrorBanner
              message={
                portalQuery.error instanceof Error
                  ? portalQuery.error.message
                  : t("common.retry")
              }
              onRetry={() => void portalQuery.refetch()}
            />
          ) : null}

          {/* Exams Banner Card overlapping header wave */}
          <StaggeredSection index={0}>
            <View
              style={[
                styles.bannerCard,
                {
                  backgroundColor: surfaceCardBg,
                  borderColor: subtleBorder,
                },
              ]}
            >
              <View style={styles.bannerLeft}>
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.bannerIconGrad}
                >
                  <HelpCircle size={24} color="#FFFFFF" />
                </LinearGradient>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.bannerTitle, { color: tokens.textPrimary }]}>
                    Exams
                  </Text>
                  <Text
                    style={[styles.bannerSubtitle, { color: tokens.textMuted }]}
                    numberOfLines={2}
                  >
                    Create, manage and track examinations
                  </Text>
                </View>
              </View>

              <View style={[styles.bannerRightBadge, { backgroundColor: tokens.lavenderBg }]}>
                <FileCheck2 size={24} color={tokens.primary} />
              </View>
            </View>
          </StaggeredSection>

          {/* Examination Quick Actions (4x2 Grid) */}
          <StaggeredSection index={1}>
            <View style={{ gap: 8 }}>
              {[quickActions.slice(0, 4), quickActions.slice(4, 8)].map((row, rIdx) => (
                <View key={`qrow-${rIdx}`} style={styles.quickRow}>
                  {row.map((item) => (
                    <View key={item.key} style={styles.quickSlot}>
                      <AnimatedScaleTile
                        accessibilityLabel={item.label}
                        onPress={item.onPress}
                        style={[
                          styles.quickTile,
                          {
                            backgroundColor: surfaceCardBg,
                            borderColor: subtleBorder,
                            paddingHorizontal: isCompact ? 4 : 6,
                          },
                        ]}
                      >
                        <View style={[styles.quickIconBox, { backgroundColor: item.bg }]}>
                          {item.icon}
                        </View>
                        <Text
                          style={[
                            styles.quickLabel,
                            {
                              color: tokens.textPrimary,
                              fontSize: isCompact ? 10.5 : 11.5,
                            },
                          ]}
                          numberOfLines={2}
                        >
                          {item.label}
                        </Text>
                      </AnimatedScaleTile>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </StaggeredSection>

          {/* Upcoming Exams Section */}
          <StaggeredSection index={2}>
            <View
              style={[
                styles.mainCard,
                {
                  backgroundColor: surfaceCardBg,
                  borderColor: subtleBorder,
                  padding: SPACING.md,
                },
              ]}
            >
              <View style={[styles.sectionHeader, { borderBottomColor: subtleBorder }]}>
                <View style={styles.rowCenter}>
                  <CalendarIcon size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Upcoming Exams
                  </Text>
                </View>
                <Pressable
                  onPress={() => router.push("/(driver)/teacher-exam-schedule" as Href)}
                  style={[styles.rowCenter, webNoOutline, { gap: 3 }]}
                >
                  <Text style={[styles.linkText, { color: tokens.primary }]}>View All</Text>
                  <ArrowRight size={14} color={tokens.primary} />
                </Pressable>
              </View>

              {upcomingExamRows.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Text style={[styles.emptySub, { color: tokens.textMuted }]}>
                    No upcoming exams scheduled yet. Create a mock exam or build a question paper.
                  </Text>
                  <View style={{ marginTop: 6, minWidth: 160 }}>
                    <PrimaryButton
                      label="Create Exam"
                      onPress={() => router.push("/(driver)/teacher-create-exam" as Href)}
                    />
                  </View>
                </View>
              ) : (
                upcomingExamRows.slice(0, 3).map((row, idx, arr) => {
                  const st = getStatusBadgeStyle(row.status);
                  const isLast = idx === arr.length - 1;
                  return (
                    <Pressable
                      key={row.id}
                      onPress={() => setSelectedExam(row)}
                      style={({ pressed }) => [
                        styles.examRow,
                        webNoOutline,
                        !isLast && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: subtleBorder,
                        },
                        { opacity: pressed ? 0.85 : 1 },
                      ]}
                    >
                      <View style={styles.examRowLeft}>
                        <View
                          style={[styles.dateSquare, { backgroundColor: tokens.lavenderBg }]}
                        >
                          <Text style={[styles.dateSquareNum, { color: tokens.primary }]}>
                            {row.dayNum}
                          </Text>
                          <Text style={[styles.dateSquareMon, { color: tokens.primary }]}>
                            {row.monthLabel}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[styles.itemTitle, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {row.title}
                          </Text>
                          <Text
                            style={[styles.itemMeta, { color: tokens.textMuted }]}
                            numberOfLines={1}
                          >
                            {row.classLabel} · {row.subjectLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.rowCenter}>
                        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                          {st.icon}
                          <Text style={[styles.statusPillText, { color: st.text }]}>
                            {row.statusLabel}
                          </Text>
                        </View>
                        <ChevronRight size={16} color={tokens.textMuted} />
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          </StaggeredSection>

          {/* Statistics Cards (2 Side-by-Side) */}
          <StaggeredSection index={3}>
            <View style={styles.twoColRow}>
              <View style={styles.twoColSlot}>
                <AnimatedScaleTile
                  accessibilityLabel="Total Students"
                  onPress={() => router.push("/(driver)/teacher-students" as Href)}
                  style={[
                    styles.statCard,
                    {
                      backgroundColor: isDark ? "rgba(6, 78, 59, 0.55)" : "#EFFBF6",
                      borderColor: isDark ? "rgba(52, 211, 153, 0.28)" : "#D9F5E9",
                    },
                  ]}
                >
                  <View style={styles.statLeft}>
                    <Users size={22} color={tokens.success} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.statVal, { color: tokens.textPrimary }]}>
                        {totalStudentsCount}
                      </Text>
                      <Text
                        style={[styles.statLabel, { color: tokens.textMuted }]}
                        numberOfLines={1}
                      >
                        Total Students
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={16} color={tokens.textMuted} />
                </AnimatedScaleTile>
              </View>

              <View style={styles.twoColSlot}>
                <AnimatedScaleTile
                  accessibilityLabel="Active Exams"
                  onPress={() => router.push("/(driver)/teacher-exam-schedule" as Href)}
                  style={[
                    styles.statCard,
                    {
                      backgroundColor: isDark ? "rgba(69, 26, 3, 0.55)" : "#FFF8EE",
                      borderColor: isDark ? "rgba(251, 191, 36, 0.28)" : "#FCEBD3",
                    },
                  ]}
                >
                  <View style={styles.statLeft}>
                    <ClipboardList size={22} color={tokens.warning} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.statVal, { color: tokens.textPrimary }]}>
                        {activeExamCount}
                      </Text>
                      <Text
                        style={[styles.statLabel, { color: tokens.textMuted }]}
                        numberOfLines={1}
                      >
                        Active Exams
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={16} color={tokens.textMuted} />
                </AnimatedScaleTile>
              </View>
            </View>
          </StaggeredSection>

          {/* Recent Results & Exam Announcements (2 Columns) */}
          <StaggeredSection index={4}>
            <View style={styles.twoColRow}>
              {/* Recent Results */}
              <View
                style={[
                  styles.compactColCard,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: subtleBorder,
                  },
                ]}
              >
                <View style={[styles.compactCardHeader, { borderBottomColor: subtleBorder }]}>
                  <Text style={[styles.compactCardTitle, { color: tokens.textPrimary }]}>
                    Recent Results
                  </Text>
                  <Pressable
                    onPress={() => router.push("/(driver)/teacher-exam-results" as Href)}
                    style={webNoOutline}
                  >
                    <Text style={[styles.seeAllText, { color: tokens.primary }]}>See All</Text>
                  </Pressable>
                </View>

                {recentResultItems.length === 0 ? (
                  <Pressable
                    onPress={() => router.push("/(driver)/teacher-marks?tab=official" as Href)}
                    style={[
                      styles.resultMiniTile,
                      webNoOutline,
                      { backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF" },
                    ]}
                  >
                    <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                      Enter marks in Marks Hub to publish recent results.
                    </Text>
                  </Pressable>
                ) : (
                  <View style={{ gap: 6 }}>
                    {recentResultItems.slice(0, 2).map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() => router.push(item.route)}
                        style={[
                          styles.resultMiniTile,
                          webNoOutline,
                          { backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF" },
                        ]}
                      >
                        <View
                          style={[
                            styles.miniDateBox,
                            { backgroundColor: tokens.lavenderBg },
                          ]}
                        >
                          <Text style={[styles.miniDateNum, { color: tokens.primary }]}>
                            {item.dayNum}
                          </Text>
                          <Text style={[styles.miniDateMon, { color: tokens.primary }]}>
                            {item.monthLabel}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[styles.miniTitle, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {item.title}
                          </Text>
                          <Text
                            style={[styles.miniMeta, { color: tokens.textMuted }]}
                            numberOfLines={1}
                          >
                            {item.meta}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>

              {/* Announcements */}
              <View
                style={[
                  styles.compactColCard,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: subtleBorder,
                  },
                ]}
              >
                <View style={[styles.compactCardHeader, { borderBottomColor: subtleBorder }]}>
                  <Text style={[styles.compactCardTitle, { color: tokens.textPrimary }]}>
                    Announcements
                  </Text>
                  <Pressable
                    onPress={() => setActiveSheet("announcements")}
                    style={webNoOutline}
                  >
                    <Text style={[styles.seeAllText, { color: tokens.primary }]}>See All</Text>
                  </Pressable>
                </View>

                {examAnnouncements.length === 0 ? (
                  <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                    No exam announcements posted yet.
                  </Text>
                ) : (
                  <View style={{ gap: 6 }}>
                    {examAnnouncements.slice(0, 3).map((ann) => (
                      <Pressable
                        key={ann.id}
                        onPress={() => setActiveSheet("announcements")}
                        style={[styles.bulletRow, webNoOutline]}
                      >
                        <View style={[styles.bulletDot, { backgroundColor: tokens.primary }]} />
                        <Text
                          style={[styles.bulletText, { color: tokens.textPrimary }]}
                          numberOfLines={2}
                        >
                          {ann.text}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </View>
          </StaggeredSection>
        </View>
      </ScreenScaffold>

      {/* Exam Details Bottom Sheet */}
      <Modal
        visible={Boolean(selectedExam)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedExam(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { justifyContent: "flex-end", paddingHorizontal: 0 }]}
          onPress={() => setSelectedExam(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                maxWidth: 480,
                width: "100%",
                alignSelf: "center",
                gap: SPACING.md,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {selectedExam?.title}
                </Text>
                <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                  {selectedExam?.classLabel} · {selectedExam?.subjectLabel}
                  {selectedExam?.dateIso ? ` · ${selectedExam.dateIso}` : ""}
                  {selectedExam?.mockExam?.startTime && selectedExam?.mockExam?.endTime
                    ? ` (${selectedExam.mockExam.startTime}–${selectedExam.mockExam.endTime})`
                    : ""}
                  {selectedExam?.mockExam?.examMode ? ` · ${selectedExam.mockExam.examMode}` : ""}
                  {" · "}
                  {selectedExam?.statusLabel}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedExam(null)}
                accessibilityLabel="Close exam details"
                style={[styles.closeCircle, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <X size={17} color={tokens.primary} />
              </Pressable>
            </View>

            <View style={{ gap: 10 }}>
              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <PrimaryButton
                    label="Edit Exam"
                    variant="secondary"
                    onPress={() => {
                      const editRoute =
                        selectedExam?.source === "mock" && selectedExam.mockExam
                          ? (`/(driver)/teacher-create-exam?mockExamId=${selectedExam.mockExam.id}` as Href)
                          : selectedExam?.targetRoute;
                      setSelectedExam(null);
                      if (editRoute) router.push(editRoute);
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <PrimaryButton
                    label="Submissions"
                    variant="secondary"
                    onPress={() => {
                      const subRoute = selectedExam
                        ? (`/(driver)/teacher-exam-submissions?examId=${encodeURIComponent(selectedExam.id)}&examSource=${selectedExam.source === "mock" ? "mock" : "paper"}` as Href)
                        : ("/(driver)/teacher-exam-submissions" as Href);
                      setSelectedExam(null);
                      router.push(subRoute);
                    }}
                  />
                </View>
              </View>
              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <PrimaryButton
                    label="View Results"
                    variant="secondary"
                    onPress={() => {
                      const resRoute = selectedExam?.examId
                        ? (`/(driver)/teacher-exam-results?examId=${encodeURIComponent(selectedExam.examId)}` as Href)
                        : ("/(driver)/teacher-exam-results" as Href);
                      setSelectedExam(null);
                      router.push(resRoute);
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <PrimaryButton
                    label="Evaluate & Publish"
                    onPress={() => {
                      const evalRoute = selectedExam
                        ? (`/(driver)/teacher-exam-evaluation?examId=${encodeURIComponent(selectedExam.id)}&examSource=${selectedExam.source === "mock" ? "mock" : "paper"}` as Href)
                        : ("/(driver)/teacher-exam-evaluation" as Href);
                      setSelectedExam(null);
                      router.push(evalRoute);
                    }}
                  />
                </View>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Schedule / Conduct / Results / Announcements / Settings Sheet */}
      <Modal
        visible={activeSheet !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveSheet(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { justifyContent: "flex-end", paddingHorizontal: 0 }]}
          onPress={() => setActiveSheet(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                maxWidth: 480,
                width: "100%",
                alignSelf: "center",
                gap: SPACING.md,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {activeSheet === "conduct"
                  ? "Conduct Exam"
                  : activeSheet === "results"
                    ? "Exam Results Summary"
                    : activeSheet === "announcements"
                      ? "Exam Announcements"
                      : "Exam Settings"}
              </Text>
              <Pressable
                onPress={() => setActiveSheet(null)}
                accessibilityLabel="Close panel"
                style={[styles.closeCircle, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <X size={17} color={tokens.primary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 360 }}>
              {activeSheet === "conduct" ? (
                <View style={{ gap: 10 }}>
                  <PrimaryButton
                    label="Conduct New Exam"
                    onPress={() => {
                      setActiveSheet(null);
                      router.push("/(driver)/teacher-create-exam" as Href);
                    }}
                  />
                  {mockExams.length === 0 ? (
                    <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                      Create an exam in the Conduct Exam wizard above to publish, add questions, and schedule for students.
                    </Text>
                  ) : (
                    mockExams.map((mx) => {
                      const busy = busyMockId === mx.id;
                      return (
                        <View
                          key={mx.id}
                          style={[
                            styles.sheetRowCard,
                            {
                              backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                              borderColor: subtleBorder,
                            },
                          ]}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text
                              style={[styles.itemTitle, { color: tokens.textPrimary }]}
                              numberOfLines={1}
                            >
                              {mx.title}
                            </Text>
                            <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                              {formatClassLabel(mx.className, mx.sectionName)} · {mx.status} ·{" "}
                              {mx.questions.length} Qs · {mx.durationMinutes} min
                            </Text>
                          </View>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <Pressable
                              onPress={() => {
                                setActiveSheet(null);
                                router.push(
                                  `/(driver)/teacher-create-exam?mockExamId=${mx.id}&step=2` as Href,
                                );
                              }}
                              style={[
                                styles.pillActionBtn,
                                webNoOutline,
                                { backgroundColor: tokens.blueTintBg },
                              ]}
                            >
                              <Text style={[styles.pillActionText, { color: tokens.blueTintText }]}>
                                Edit
                              </Text>
                            </Pressable>
                            <Pressable
                              disabled={busy}
                              onPress={() => void handleToggleMockPublish(mx)}
                              style={[
                                styles.pillActionBtn,
                                webNoOutline,
                                {
                                  backgroundColor:
                                    mx.status === "PUBLISHED"
                                      ? tokens.successTintBg
                                      : tokens.lavenderBg,
                                  opacity: busy ? 0.6 : 1,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.pillActionText,
                                  {
                                    color:
                                      mx.status === "PUBLISHED"
                                        ? tokens.successTintText
                                        : tokens.primary,
                                  },
                                ]}
                              >
                                {mx.status === "PUBLISHED" ? "Complete" : "Publish"}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              ) : null}

              {activeSheet === "results" ? (
                <View style={{ gap: 10 }}>
                  {recentResultItems.length === 0 ? (
                    <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                      No graded exam marks recorded yet.
                    </Text>
                  ) : (
                    recentResultItems.map((res) => (
                      <Pressable
                        key={res.id}
                        onPress={() => {
                          setActiveSheet(null);
                          router.push(res.route);
                        }}
                        style={[
                          styles.sheetRowCard,
                          webNoOutline,
                          {
                            backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                            borderColor: subtleBorder,
                          },
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                            {res.title}
                          </Text>
                          <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                            {res.meta}
                          </Text>
                        </View>
                        <ChevronRight size={16} color={tokens.textMuted} />
                      </Pressable>
                    ))
                  )}
                  <PrimaryButton
                    label="Open Exam Results"
                    onPress={() => {
                      setActiveSheet(null);
                      router.push("/(driver)/teacher-exam-results" as Href);
                    }}
                  />
                </View>
              ) : null}

              {activeSheet === "announcements" ? (
                examAnnouncements.length === 0 ? (
                  <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                    No exam announcements published yet.
                  </Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {examAnnouncements.map((ann) => (
                      <View
                        key={ann.id}
                        style={[
                          styles.sheetRowCard,
                          {
                            backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                            borderColor: subtleBorder,
                            flexDirection: "column",
                            alignItems: "flex-start",
                          },
                        ]}
                      >
                        <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                          {ann.text}
                        </Text>
                        {ann.body ? (
                          <Text style={[styles.itemMeta, { color: tokens.textMuted }]}>
                            {ann.body}
                          </Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                )
              ) : null}

              {activeSheet === "settings" ? (
                <View style={{ gap: 14 }}>
                  <View style={{ gap: 6 }}>
                    <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                      Default Exam Duration
                    </Text>
                    <View style={styles.chipRow}>
                      {[45, 60, 90, 180].map((mins) => {
                        const active = examPrefs.defaultDurationMins === mins;
                        return (
                          <Pressable
                            key={mins}
                            onPress={() => updateExamPrefs({ defaultDurationMins: mins })}
                            style={[
                              styles.presetChip,
                              webNoOutline,
                              {
                                backgroundColor: active ? "#6815F5" : tokens.lavenderBg,
                                borderColor: active ? "#6815F5" : subtleBorder,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.presetChipText,
                                { color: active ? "#FFFFFF" : tokens.primary },
                              ]}
                            >
                              {mins} min
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                      Default Passing Threshold
                    </Text>
                    <View style={styles.chipRow}>
                      {[33, 35, 40, 50].map((pct) => {
                        const active = examPrefs.passingPct === pct;
                        return (
                          <Pressable
                            key={pct}
                            onPress={() => updateExamPrefs({ passingPct: pct })}
                            style={[
                              styles.presetChip,
                              webNoOutline,
                              {
                                backgroundColor: active ? "#6815F5" : tokens.lavenderBg,
                                borderColor: active ? "#6815F5" : subtleBorder,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.presetChipText,
                                { color: active ? "#FFFFFF" : tokens.primary },
                              ]}
                            >
                              {pct}%
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <PrimaryButton
                    label="Done"
                    onPress={() => setActiveSheet(null)}
                  />
                </View>
              ) : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Toast Feedback */}
      {toast ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.toastPill,
            { backgroundColor: toast.ok ? tokens.textPrimary : "#991B1B" },
          ]}
        >
          <Text style={styles.toastText}>{toast.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contentOuter: {
    width: "100%",
    alignSelf: "center",
    gap: 12,
  },
  bannerCard: {
    position: "relative",
    zIndex: 30,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    shadowColor: "#080B63",
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  bannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  bannerIconGrad: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  bannerTitle: {
    fontSize: 19,
    fontWeight: "800",
    lineHeight: 23,
  },
  bannerSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },
  bannerRightBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  quickRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 7,
  },
  quickSlot: {
    flex: 1,
    minWidth: 0,
  },
  quickTile: {
    width: "100%",
    minHeight: 86,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  quickIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: {
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 14,
  },
  mainCard: {
    borderRadius: 22,
    borderWidth: 1,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  linkText: {
    fontSize: 12,
    fontWeight: "700",
  },
  emptyWrap: {
    paddingVertical: 18,
    alignItems: "center",
    gap: 6,
  },
  emptySub: {
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
  },
  examRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 11,
  },
  examRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  dateSquare: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  dateSquareNum: {
    fontSize: 13.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    lineHeight: 15,
  },
  dateSquareMon: {
    fontSize: 10.5,
    fontWeight: "600",
    lineHeight: 12,
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  itemMeta: {
    fontSize: 11.5,
    fontWeight: "500",
    marginTop: 1,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  twoColRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
  },
  twoColSlot: {
    flex: 1,
    minWidth: 0,
  },
  statCard: {
    width: "100%",
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  statLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
    minWidth: 0,
  },
  statVal: {
    fontSize: 18,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    lineHeight: 22,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  compactColCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 18,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  compactCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compactCardTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    flexShrink: 1,
  },
  seeAllText: {
    fontSize: 11,
    fontWeight: "700",
  },
  resultMiniTile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 10,
    padding: 7,
  },
  miniDateBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  miniDateNum: {
    fontSize: 12,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    lineHeight: 13,
  },
  miniDateMon: {
    fontSize: 9.5,
    fontWeight: "600",
  },
  miniTitle: {
    fontSize: 12,
    fontWeight: "700",
  },
  miniMeta: {
    fontSize: 10.5,
    fontWeight: "500",
    marginTop: 1,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 5,
    flexShrink: 0,
  },
  bulletText: {
    fontSize: 11.5,
    fontWeight: "500",
    lineHeight: 15,
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    paddingHorizontal: SPACING.lg,
  },
  modalSheet: {
    borderRadius: 20,
    borderWidth: 1,
    padding: SPACING.lg,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  closeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  sheetRowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  pillActionBtn: {
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexShrink: 0,
  },
  pillActionText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  toastPill: {
    position: "absolute",
    bottom: 96,
    alignSelf: "center",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
