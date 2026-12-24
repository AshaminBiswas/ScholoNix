import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Filter,
  FolderUp,
  Layers,
  Search,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
} from "@scholonix/mobile-shared";
import { SkeletonBlock, configureSmoothLayout, useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type TaskCategory = "Homework" | "Lesson Plan" | "Assessment" | "Others";
type DueBucket = "Today" | "Tomorrow" | "In 2 Days";
type TaskPriority = "High" | "Medium" | "Normal";

interface TeacherTaskItem {
  id: string;
  title: string;
  category: TaskCategory;
  classLabel: string;
  subjectLabel: string;
  due: DueBucket;
  dueText: string;
  priority: TaskPriority;
  route: string;
}

const PAGE_SIZE = 6;

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function getVisiblePages(current: number, total: number): Array<number | "..."> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "..."> = [1];
  if (current > 3) pages.push("...");
  for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p += 1) {
    pages.push(p);
  }
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}

export default function TeacherTasksScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"ALL" | TaskCategory>("ALL");
  const [completedIds, setCompletedIds] = useState<Record<string, boolean>>({});
  const [lastCompleted, setLastCompleted] = useState<TeacherTaskItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Filter Sheet state
  const [filterOpen, setFilterOpen] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState({
    classFilter: "ALL",
    subjectFilter: "ALL",
    dueFilter: "ALL",
    priorityFilter: "ALL",
  });
  const [draftFilters, setDraftFilters] = useState(appliedFilters);

  const categoryMotion = useSmoothKeyTransition(activeCategory, 6);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!toastMsg) return;
    const id = setTimeout(() => {
      setToastMsg(null);
      setLastCompleted(null);
    }, 3200);
    return () => clearTimeout(id);
  }, [toastMsg]);

  const portal = portalQuery.data;

  // Build real, actionable Teacher pending tasks from live portal state
  const allTasks = useMemo<TeacherTaskItem[]>(() => {
    if (!portal) return [];
    const list: TeacherTaskItem[] = [];
    const todayIso = portal.attendanceDate || new Date().toISOString().slice(0, 10);

    // Normalize class assignments with fallback from roster & teacher profile
    const rawAssignments = portal.classAssignments ?? [];
    const effectiveAssignments =
      rawAssignments.length > 0
        ? rawAssignments
        : (() => {
            const fallbackMap = new Map<
              string,
              { id: string; className: string; sectionName: string; subjectName: string }
            >();
            const defaultSub =
              (portal.teacher?.subjects ?? []).find((s) => s && s.toLowerCase() !== "class teacher") ??
              "General";
            for (const s of portal.rosterStudents ?? []) {
              const key = `${s.className}::${s.sectionName}`;
              if (!fallbackMap.has(key)) {
                fallbackMap.set(key, {
                  id: `fallback-${key}`,
                  className: s.className,
                  sectionName: s.sectionName || "A",
                  subjectName: s.subjectName || defaultSub,
                });
              }
            }
            if (fallbackMap.size === 0) {
              for (const rawCls of portal.teacher?.assignedClasses ?? []) {
                const parts = rawCls
                  .split(/[-–·]/)
                  .map((p) => p.trim())
                  .filter(Boolean);
                const className = parts[0] ?? rawCls;
                const sectionName = parts[1] ?? "A";
                const key = `${className}::${sectionName}`;
                if (!fallbackMap.has(key)) {
                  fallbackMap.set(key, {
                    id: `fallback-${key}`,
                    className,
                    sectionName,
                    subjectName: defaultSub,
                  });
                }
              }
            }
            return Array.from(fallbackMap.values());
          })();

    // 1. Pending Student Leave Applications
    for (const req of (portal.studentLeaveRequests ?? []).filter((r) => r.status === "PENDING")) {
      list.push({
        id: `leave-${req.id}`,
        title: `Review Leave · ${req.studentName}`,
        category: "Others",
        classLabel: `${req.className} – ${req.sectionName}`,
        subjectLabel: req.leaveType || "Student Leave",
        due: "Today",
        dueText: t("teacher.dueToday"),
        priority: "High",
        route: "/(driver)/teacher-academics?tab=studentLeaves",
      });
    }

    // 2. Unmarked Attendance for assigned classes today
    const markedSet = new Set(
      (portal.todayAttendanceSessions ?? []).map((s) => `${s.className}::${s.sectionName}`),
    );
    const seenAtt = new Set<string>();
    for (const a of effectiveAssignments) {
      const sec = a.sectionName || "A";
      const k = `${a.className}::${sec}`;
      if (!seenAtt.has(k) && !markedSet.has(k)) {
        seenAtt.add(k);
        list.push({
          id: `att-${k}`,
          title: "Update Student Attendance",
          category: "Others",
          classLabel: `${a.className} – ${sec}`,
          subjectLabel: "Daily Attendance",
          due: "Today",
          dueText: t("teacher.dueToday"),
          priority: "High",
          route: "/(driver)/teacher-attendance",
        });
      }
    }

    // 3. Official Exam Papers awaiting marks entry
    const marksByPaper = new Map<string, number>();
    for (const m of portal.existingExamMarks ?? portal.examMarks ?? []) {
      marksByPaper.set(m.paperId, (marksByPaper.get(m.paperId) ?? 0) + 1);
    }
    for (const paper of portal.assignedExamPapers ?? []) {
      const expected = (portal.rosterStudents ?? []).filter(
        (s) => s.className === paper.className && s.sectionName === paper.sectionName,
      ).length;
      const entered = marksByPaper.get(paper.paperId) ?? 0;
      if (expected === 0 || entered < expected) {
        list.push({
          id: `exam-${paper.paperId}`,
          title: `Enter Marks · ${paper.examTitle}`,
          category: "Assessment",
          classLabel: `${paper.className} – ${paper.sectionName}`,
          subjectLabel: paper.subjectName,
          due: "Tomorrow",
          dueText: t("teacher.dueTomorrow"),
          priority: "Medium",
          route: "/(driver)/teacher-marks?tab=official",
        });
      }
    }

    // 4. Draft Mock Exams
    for (const mock of portal.mockExams ?? []) {
      if (mock.status === "DRAFT") {
        list.push({
          id: `mock-${mock.id}`,
          title: `Publish Mock · ${mock.title}`,
          category: "Assessment",
          classLabel: `${mock.className} – ${mock.sectionName}`,
          subjectLabel: mock.subjectName,
          due: "Tomorrow",
          dueText: t("teacher.dueTomorrow"),
          priority: "Medium",
          route: "/(driver)/teacher-marks?tab=mock",
        });
      }
    }

    // 5. Daily Lesson / Session Logs missing today
    const loggedKeys = new Set(
      (portal.dailyClassLogs ?? [])
        .filter((l) => l.sessionDate === todayIso)
        .map((l) => `${l.className}::${l.sectionName}::${l.subjectName}`),
    );
    for (const a of effectiveAssignments.slice(0, 4)) {
      const sec = a.sectionName || "A";
      const k = `${a.className}::${sec}::${a.subjectName}`;
      if (!loggedKeys.has(k)) {
        list.push({
          id: `lesson-${a.id}`,
          title: "Prepare Lesson Plan",
          category: "Lesson Plan",
          classLabel: `${a.className} – ${sec}`,
          subjectLabel: a.subjectName,
          due: "Today",
          dueText: t("teacher.dueToday"),
          priority: "High",
          route: "/(driver)/teacher-schedule?tab=daily",
        });
      }
    }

    // 6. Active Homework review / Assignment tasks
    for (const hw of (portal.homeworkAssignments ?? []).slice(0, 3)) {
      if (hw.submittedCount < hw.totalStudents) {
        list.push({
          id: `hw-${hw.id}`,
          title: `Review Homework · ${hw.title}`,
          category: "Homework",
          classLabel: `${hw.className} – ${hw.sectionName}`,
          subjectLabel: hw.subject,
          due: "In 2 Days",
          dueText: "Due in 2 Days",
          priority: "Normal",
          route: "/(driver)/teacher-homework",
        });
      }
    }
    if ((portal.homeworkAssignments ?? []).length === 0 && effectiveAssignments.length > 0) {
      const first = effectiveAssignments[0]!;
      list.push({
        id: `hw-assign-${first.id}`,
        title: "Assign Homework",
        category: "Homework",
        classLabel: `${first.className} – ${first.sectionName || "A"}`,
        subjectLabel: first.subjectName,
        due: "Today",
        dueText: t("teacher.dueToday"),
        priority: "High",
        route: "/(driver)/teacher-homework?tab=create",
      });
    }

    // 7. Study Material suggestion
    if (effectiveAssignments.length > 0) {
      const sample = effectiveAssignments[0]!;
      list.push({
        id: `study-${sample.id}`,
        title: "Upload Study Material",
        category: "Others",
        classLabel: `${sample.className} – ${sample.sectionName || "A"}`,
        subjectLabel: sample.subjectName,
        due: "In 2 Days",
        dueText: "Due in 2 Days",
        priority: "Normal",
        route: "/(driver)/teacher-resources",
      });
    }

    return list;
  }, [portal, t]);

  const activeTasks = useMemo(
    () => allTasks.filter((item) => !completedIds[item.id]),
    [allTasks, completedIds],
  );

  const classFilterOpts = useMemo(() => {
    const s = new Set<string>();
    for (const item of activeTasks) s.add(item.classLabel);
    return Array.from(s);
  }, [activeTasks]);

  const subjectFilterOpts = useMemo(() => {
    const s = new Set<string>();
    for (const item of activeTasks) s.add(item.subjectLabel);
    return Array.from(s);
  }, [activeTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeTasks.filter((item) => {
      if (activeCategory !== "ALL" && item.category !== activeCategory) return false;
      if (appliedFilters.classFilter !== "ALL" && item.classLabel !== appliedFilters.classFilter) {
        return false;
      }
      if (
        appliedFilters.subjectFilter !== "ALL" &&
        item.subjectLabel !== appliedFilters.subjectFilter
      ) {
        return false;
      }
      if (appliedFilters.dueFilter !== "ALL" && item.due !== appliedFilters.dueFilter) {
        return false;
      }
      if (
        appliedFilters.priorityFilter !== "ALL" &&
        item.priority !== appliedFilters.priorityFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.classLabel.toLowerCase().includes(q) ||
        item.subjectLabel.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, activeTasks, appliedFilters, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedTasks = filteredTasks.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pageSequence = getVisiblePages(safePage, totalPages);

  const categoryCounts = useMemo(() => {
    const counts: Record<TaskCategory, number> = {
      Homework: 0,
      "Lesson Plan": 0,
      Assessment: 0,
      Others: 0,
    };
    for (const item of activeTasks) counts[item.category] += 1;
    return counts;
  }, [activeTasks]);

  const hasFilters =
    appliedFilters.classFilter !== "ALL" ||
    appliedFilters.subjectFilter !== "ALL" ||
    appliedFilters.dueFilter !== "ALL" ||
    appliedFilters.priorityFilter !== "ALL";

  const resetAll = () => {
    configureSmoothLayout();
    setSearchQuery("");
    setActiveCategory("ALL");
    const empty = {
      classFilter: "ALL",
      subjectFilter: "ALL",
      dueFilter: "ALL",
      priorityFilter: "ALL",
    };
    setAppliedFilters(empty);
    setDraftFilters(empty);
    setCurrentPage(1);
  };

  const toggleCompleteTask = (item: TeacherTaskItem) => {
    configureSmoothLayout();
    setCompletedIds((prev) => ({ ...prev, [item.id]: true }));
    setLastCompleted(item);
    setToastMsg(`Completed "${item.title}"`);
  };

  const undoLastComplete = () => {
    if (!lastCompleted) return;
    configureSmoothLayout();
    const idToRestore = lastCompleted.id;
    setCompletedIds((prev) => {
      const next = { ...prev };
      delete next[idToRestore];
      return next;
    });
    setLastCompleted(null);
    setToastMsg(null);
  };

  if (staffMode !== "TEACHER") return null;

  const getCategoryVisual = (cat: TaskCategory) => {
    if (cat === "Homework") {
      return {
        bg: tokens.warningTintBg,
        icon: <BookOpen size={19} color={tokens.warning} />,
      };
    }
    if (cat === "Lesson Plan") {
      return {
        bg: tokens.blueTintBg,
        icon: <Layers size={19} color={tokens.electricBlue} />,
      };
    }
    if (cat === "Assessment") {
      return {
        bg: tokens.successTintBg,
        icon: <Award size={19} color={tokens.success} />,
      };
    }
    return {
      bg: tokens.lavenderBg,
      icon: <FolderUp size={19} color={tokens.primary} />,
    };
  };

  const getDueVisual = (due: DueBucket) => {
    if (due === "Today") return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText };
    if (due === "Tomorrow") return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
    return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
  };

  const hero = (
    <TeacherPageHeroHeader
      title={t("teacher.pendingTasksTitle")}
      icon={<ClipboardCheck size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={0}
      refreshing={portalQuery.isRefetching}
      onRefresh={() => void portalQuery.refetch()}
    >
      <OfflineBanner />
      {portalQuery.isError ? (
        <ErrorBanner
          message={portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")}
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      {/* Search & Filter Row */}
      <StaggeredSection index={0}>
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchOuter,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.searchInner, { backgroundColor: tokens.lavenderBg }]}>
              <Search size={18} color={tokens.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={(txt) => {
                  setSearchQuery(txt);
                  setCurrentPage(1);
                }}
                placeholder={t("teacher.searchTasksPlaceholder")}
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  accessibilityLabel="Clear search"
                  style={webNoOutline}
                >
                  <X size={16} color={tokens.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <AnimatedScaleTile
            onPress={() => {
              setDraftFilters(appliedFilters);
              setFilterOpen(true);
            }}
            accessibilityLabel={t("teacher.filterTasks")}
            style={[
              styles.filterBtn,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Filter size={20} color={tokens.primary} />
            {hasFilters ? <View style={[styles.pinkDot, { backgroundColor: tokens.pink }]} /> : null}
          </AnimatedScaleTile>
        </View>
      </StaggeredSection>

      {/* Category Filter Chips */}
      <StaggeredSection index={1}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {(
            [
              { id: "ALL" as const, label: `${t("teacher.allTasksChip")} (${activeTasks.length})` },
              { id: "Homework" as const, label: `${t("teacher.homeworkTab")} (${categoryCounts.Homework})` },
              {
                id: "Lesson Plan" as const,
                label: `${t("teacher.lessonPlanChip")} (${categoryCounts["Lesson Plan"]})`,
              },
              {
                id: "Assessment" as const,
                label: `${t("teacher.toolAssessment")} (${categoryCounts.Assessment})`,
              },
              { id: "Others" as const, label: `${t("teacher.othersChip")} (${categoryCounts.Others})` },
            ]
          ).map((chip) => {
            const active = activeCategory === chip.id;
            return (
              <AnimatedScaleTile
                key={chip.id}
                onPress={() => {
                  configureSmoothLayout();
                  setActiveCategory(chip.id);
                  setCurrentPage(1);
                }}
              >
                {active ? (
                  <LinearGradient
                    colors={[tokens.primary, tokens.deepPurple]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.catChipGrad}
                  >
                    <Text style={styles.catChipTextActive}>{chip.label}</Text>
                  </LinearGradient>
                ) : (
                  <View
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: tokens.surfaceElevated,
                        borderColor: tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.catChipText, { color: tokens.textPrimary }]}>
                      {chip.label}
                    </Text>
                  </View>
                )}
              </AnimatedScaleTile>
            );
          })}
        </ScrollView>
      </StaggeredSection>

      {/* Active Filter Summary Chips */}
      {hasFilters ? (
        <View style={styles.wrapChips}>
          {appliedFilters.classFilter !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {appliedFilters.classFilter}
              </Text>
            </View>
          ) : null}
          {appliedFilters.subjectFilter !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {appliedFilters.subjectFilter}
              </Text>
            </View>
          ) : null}
          {appliedFilters.dueFilter !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                Due {appliedFilters.dueFilter}
              </Text>
            </View>
          ) : null}
          {appliedFilters.priorityFilter !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {appliedFilters.priorityFilter} Priority
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {toastMsg ? (
        <View style={[styles.toastBanner, { backgroundColor: tokens.successTintBg }]}>
          <CheckCircle2 size={15} color={tokens.successTintText} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.successTintText, flex: 1 }}>
            {toastMsg}
          </Text>
          {lastCompleted ? (
            <Pressable
              onPress={undoLastComplete}
              style={[styles.undoBtn, webNoOutline, { borderColor: tokens.successTintText }]}
            >
              <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.successTintText }}>
                Undo
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Tasks List */}
      <Animated.View style={[{ gap: 10 }, categoryMotion]}>
        {portalQuery.isLoading && pagedTasks.length === 0 ? (
          <View style={{ gap: 10 }}>
            {[0, 1, 2, 3].map((idx) => (
              <SkeletonBlock key={idx} mode={mode} height={84} borderRadius={18} />
            ))}
          </View>
        ) : null}
        {pagedTasks.length === 0 && !portalQuery.isLoading ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
              <CheckCircle2 size={24} color={tokens.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
              {activeTasks.length === 0 ? t("teacher.allCaughtUpTasks") : t("teacher.noMatchingTasks")}
            </Text>
            <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
              {activeTasks.length === 0
                ? "You have completed all your pending academic tasks."
                : "Try changing your search or filters."}
            </Text>
            {(hasFilters || searchQuery.length > 0 || activeCategory !== "ALL") ? (
              <Pressable
                onPress={resetAll}
                style={[styles.resetPillBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                  {t("teacher.clearFilters")}
                </Text>
              </Pressable>
            ) : Object.keys(completedIds).length > 0 ? (
              <Pressable
                onPress={() => {
                  configureSmoothLayout();
                  setCompletedIds({});
                }}
                style={[styles.resetPillBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                  Restore Completed Tasks
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          pagedTasks.map((task, idx) => {
            const catVis = getCategoryVisual(task.category);
            const dueVis = getDueVisual(task.due);
            return (
              <StaggeredSection key={task.id} index={idx}>
                <AnimatedScaleTile
                  onPress={() => router.push(task.route as Href)}
                  style={[
                    styles.taskCard,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.taskLeft}>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        toggleCompleteTask(task);
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: false }}
                      accessibilityLabel={`Mark ${task.title} complete`}
                      style={[
                        styles.checkbox,
                        webNoOutline,
                        { borderColor: tokens.surfaceBorder, backgroundColor: tokens.surfaceCard },
                      ]}
                    >
                      <Check size={12} color="transparent" />
                    </Pressable>

                    <View style={[styles.taskIconBox, { backgroundColor: catVis.bg }]}>
                      {catVis.icon}
                    </View>

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.taskTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {task.title}
                      </Text>
                      <Text style={[styles.taskSub, { color: tokens.textMuted }]} numberOfLines={1}>
                        {task.classLabel} | {task.subjectLabel}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.taskRight}>
                    <View style={[styles.duePill, { backgroundColor: dueVis.bg }]}>
                      <Calendar size={11} color={dueVis.fg} />
                      <Text style={[styles.duePillText, { color: dueVis.fg }]}>{task.dueText}</Text>
                    </View>
                    <ChevronRight size={17} color={tokens.textMuted} />
                  </View>
                </AnimatedScaleTile>
              </StaggeredSection>
            );
          })
        )}

        {/* Pagination Bar */}
        {filteredTasks.length > 0 ? (
          <View style={styles.paginationRow}>
            <Text style={{ fontSize: 12, fontWeight: "500", color: tokens.textMuted }}>
              Showing {(safePage - 1) * PAGE_SIZE + 1} –{" "}
              {Math.min(safePage * PAGE_SIZE, filteredTasks.length)} of {filteredTasks.length} tasks
            </Text>

            <View style={styles.pageBtnsRow}>
              <Pressable
                disabled={safePage <= 1}
                onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                accessibilityLabel="Previous page"
                style={[
                  styles.pageBtn,
                  webNoOutline,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.surfaceBorder,
                    opacity: safePage <= 1 ? 0.45 : 1,
                  },
                ]}
              >
                <ChevronLeft size={15} color={tokens.textPrimary} />
              </Pressable>

              {pageSequence.map((entry, idx) =>
                entry === "..." ? (
                  <Text
                    key={`ellipsis-${idx}`}
                    style={{ paddingHorizontal: 3, fontSize: 12, color: tokens.textMuted }}
                  >
                    ...
                  </Text>
                ) : (
                  <Pressable
                    key={entry}
                    onPress={() => setCurrentPage(entry)}
                    style={[
                      styles.pageBtn,
                      webNoOutline,
                      {
                        backgroundColor: entry === safePage ? tokens.deepPurple : tokens.surfaceElevated,
                        borderColor: entry === safePage ? tokens.deepPurple : tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: entry === safePage ? "#FFFFFF" : tokens.textPrimary,
                      }}
                    >
                      {entry}
                    </Text>
                  </Pressable>
                ),
              )}

              <Pressable
                disabled={safePage >= totalPages}
                onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                accessibilityLabel="Next page"
                style={[
                  styles.pageBtn,
                  webNoOutline,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.surfaceBorder,
                    opacity: safePage >= totalPages ? 0.45 : 1,
                  },
                ]}
              >
                <ChevronRight size={15} color={tokens.textPrimary} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </Animated.View>

      {/* Filter Bottom Sheet Modal */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("teacher.filterTasks")}
              </Text>
              <Pressable onPress={() => setFilterOpen(false)} accessibilityRole="button" style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 14 }}>
              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Assigned Class</Text>
                <View style={styles.wrapChips}>
                  {["ALL", ...classFilterOpts].map((val) => {
                    const active = draftFilters.classFilter === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setDraftFilters((d) => ({ ...d, classFilter: val }))}
                        style={[
                          styles.sheetChip,
                          webNoOutline,
                          { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {val === "ALL" ? "All" : val}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Subject</Text>
                <View style={styles.wrapChips}>
                  {["ALL", ...subjectFilterOpts].map((val) => {
                    const active = draftFilters.subjectFilter === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setDraftFilters((d) => ({ ...d, subjectFilter: val }))}
                        style={[
                          styles.sheetChip,
                          webNoOutline,
                          { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {val === "ALL" ? "All" : val}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Due Date</Text>
                <View style={styles.wrapChips}>
                  {(
                    [
                      { val: "ALL", lbl: "All" },
                      { val: "Today", lbl: "Today" },
                      { val: "Tomorrow", lbl: "Tomorrow" },
                      { val: "In 2 Days", lbl: "In 2+ Days" },
                    ] as const
                  ).map((opt) => {
                    const active = draftFilters.dueFilter === opt.val;
                    return (
                      <Pressable
                        key={opt.val}
                        onPress={() => setDraftFilters((d) => ({ ...d, dueFilter: opt.val }))}
                        style={[
                          styles.sheetChip,
                          webNoOutline,
                          { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {opt.lbl}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Priority</Text>
                <View style={styles.wrapChips}>
                  {(["ALL", "High", "Medium", "Normal"] as const).map((val) => {
                    const active = draftFilters.priorityFilter === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setDraftFilters((d) => ({ ...d, priorityFilter: val }))}
                        style={[
                          styles.sheetChip,
                          webNoOutline,
                          { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {val === "ALL" ? "All" : val}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <View style={styles.sheetFooter}>
              <Pressable
                onPress={() => {
                  resetAll();
                  setFilterOpen(false);
                }}
                style={[
                  styles.sheetBtn,
                  webNoOutline,
                  {
                    borderWidth: 1,
                    borderColor: tokens.surfaceBorder,
                    backgroundColor: tokens.surfaceCard,
                  },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("teacher.resetFilters")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setAppliedFilters(draftFilters);
                  setCurrentPage(1);
                  setFilterOpen(false);
                }}
                style={[{ flex: 1 }, webNoOutline]}
              >
                <LinearGradient
                  colors={[tokens.deepPurple, tokens.electricBlue]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.sheetBtn}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                    {t("teacher.applyFilters")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchOuter: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    padding: 4,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  searchInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 10,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  pinkDot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4 },
  chipsRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  catChipGrad: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    shadowColor: "#6815F5",
    shadowOpacity: 0.28,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 12,
    elevation: 4,
  },
  catChipTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  catChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  catChipText: { fontSize: 12, fontWeight: "700" },
  activeTag: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  toastBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  undoBtn: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  taskCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  taskLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  taskIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  taskTitle: { fontSize: 13.5, fontWeight: "700" },
  taskSub: { fontSize: 11.5, fontWeight: "500", marginTop: 2 },
  taskRight: { flexDirection: "row", alignItems: "center", gap: 4 },
  duePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  duePillText: { fontSize: 11, fontWeight: "700" },
  emptyCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyIconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 15, fontWeight: "800", textAlign: "center" },
  resetPillBtn: { borderRadius: RADII.pill, paddingHorizontal: 14, paddingVertical: 8, marginTop: 4 },
  paginationRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 6,
  },
  pageBtnsRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  pageBtn: {
    minWidth: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.45)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 14,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 18, fontWeight: "800" },
  filterLabel: { fontSize: 12, fontWeight: "700" },
  wrapChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sheetChip: { borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7 },
  sheetFooter: { flexDirection: "row", gap: 10 },
  sheetBtn: { flex: 1, borderRadius: RADII.pill, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
});
