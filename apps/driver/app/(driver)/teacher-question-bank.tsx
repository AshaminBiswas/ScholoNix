import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  ArrowUpDown,
  BarChart2,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  FileText,
  Filter,
  Folder,
  GraduationCap,
  HelpCircle,
  Layers,
  ListChecks,
  PlusSquare,
  Search,
  SearchX,
  Star,
  Trash2,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type TeacherQuestionBankCategory,
  type TeacherQuestionBankItem,
  type TeacherQuestionDifficulty,
  type TeacherQuestionPaperItem,
  type TeacherQuestionType,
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
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

const SESSION_OPTIONS = ["2026 – 2027", "2025 – 2026", "2024 – 2025"] as const;
const ACTIVE_GRADIENT: readonly [string, string] = ["#7028E4", "#4920B8"];
const PER_PAGE = 4;

type CategoryTab = "all" | "mine" | "shared" | "archived";
type SortOrder = "newest" | "az" | "za";

interface BankDisplayRow {
  id: string;
  sourceKind: "bank" | "paper" | "mock";
  sourceLabel?: string;
  prompt: string;
  questionType: TeacherQuestionType;
  difficulty: TeacherQuestionDifficulty;
  className: string;
  sectionName: string;
  classLabel: string;
  shortClass: string;
  subjectName: string;
  marks: number;
  options: string[];
  answerKey: string;
  tags: string[];
  category: TeacherQuestionBankCategory;
  isFavorite: boolean;
  createdAt: string;
  rawBankItem?: TeacherQuestionBankItem;
}

const QUESTION_TYPES: Array<{ value: TeacherQuestionType; label: string; short: string }> = [
  { value: "MCQ", label: "MCQ", short: "MCQ" },
  { value: "SHORT", label: "Short", short: "Short" },
  { value: "LONG", label: "Long", short: "Long" },
  { value: "TRUE_FALSE", label: "True / False", short: "T/F" },
  { value: "FILL_BLANK", label: "Fill Blank", short: "Blank" },
  { value: "NUMERICAL", label: "Numerical", short: "Num" },
];

const DIFFICULTY_LEVELS: TeacherQuestionDifficulty[] = ["Easy", "Medium", "Hard"];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function formatClassLabel(className: string, sectionName?: string | null): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

function shortClassName(className: string): string {
  return /^class\b/i.test(className) ? className : `Class ${className}`;
}

export default function TeacherQuestionBankScreen() {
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
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 25_000,
  });

  const portal = portalQuery.data;
  const surfaceCardBg = isDark ? tokens.surfaceCard : "#FFFFFF";
  const inputBg = isDark ? tokens.surfaceElevated : "#F7F8FF";
  const subtleBorder = isDark ? tokens.surfaceBorder : "#E5E7F5";

  const [selectedSession, setSelectedSession] = useState<string>(SESSION_OPTIONS[0]);
  const [categoryTab, setCategoryTab] = useState<CategoryTab>("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [classFilter, setClassFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);

  // Modals
  const [filterPicker, setFilterPicker] = useState<
    null | "class" | "subject" | "type" | "difficulty" | "advanced"
  >(null);

  const [deleteTarget, setDeleteTarget] = useState<BankDisplayRow | null>(null);
  const [setsModalOpen, setSetsModalOpen] = useState(false);
  const [expandedPaper, setExpandedPaper] = useState<TeacherQuestionPaperItem | null>(null);

  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const showToast = (text: string, ok = true) => {
    setToast({ ok, text });
  };

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

  const teacherName = portal?.teacher?.fullName || user?.name || t("teacher.defaultName");
  const schoolName = portal?.schoolInfo?.name || school?.name || "ScholoNix";
  const unreadCount = (portal?.notifications ?? []).filter((n) => !n.isRead).length;

  // Build available class-sections and subjects from teacher workspace
  const classOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; className: string; sectionName: string; label: string; subjects: string[] }
    >();
    for (const a of portal?.classAssignments ?? []) {
      const sec = a.sectionName?.trim() || "A";
      const key = `${a.className}::${sec}`;
      const existing = map.get(key);
      if (existing) {
        if (a.subjectName && !existing.subjects.includes(a.subjectName)) {
          existing.subjects.push(a.subjectName);
        }
      } else {
        map.set(key, {
          key,
          className: a.className,
          sectionName: sec,
          label: formatClassLabel(a.className, sec),
          subjects: a.subjectName ? [a.subjectName] : [],
        });
      }
    }
    for (const r of portal?.rosterStudents ?? []) {
      const sec = r.sectionName?.trim() || "A";
      const key = `${r.className}::${sec}`;
      const existing = map.get(key);
      if (existing) {
        if (r.subjectName && !existing.subjects.includes(r.subjectName)) {
          existing.subjects.push(r.subjectName);
        }
      } else {
        map.set(key, {
          key,
          className: r.className,
          sectionName: sec,
          label: formatClassLabel(r.className, sec),
          subjects: r.subjectName ? [r.subjectName] : [],
        });
      }
    }
    return Array.from(map.values());
  }, [portal?.classAssignments, portal?.rosterStudents]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of portal?.classAssignments ?? []) {
      if (a.subjectName && a.subjectName.toLowerCase() !== "class teacher") {
        set.add(a.subjectName);
      }
    }
    for (const s of portal?.teacher?.subjects ?? []) {
      if (s && s.toLowerCase() !== "class teacher") set.add(s);
    }
    for (const qb of portal?.questionBankItems ?? []) {
      if (qb.subjectName) set.add(qb.subjectName);
    }
    if (set.size === 0) return ["Mathematics", "Science", "Physics"];
    return Array.from(set);
  }, [portal?.classAssignments, portal?.questionBankItems, portal?.teacher?.subjects]);

  // Unified Question Bank rows: standalone SaaS Question Bank items + existing Questions from Term Papers & Mock Exams
  const allRows = useMemo<BankDisplayRow[]>(() => {
    const rows: BankDisplayRow[] = [];

    for (const qb of portal?.questionBankItems ?? []) {
      rows.push({
        id: qb.id,
        sourceKind: "bank",
        prompt: qb.prompt,
        questionType: qb.questionType,
        difficulty: qb.difficulty,
        className: qb.className,
        sectionName: qb.sectionName,
        classLabel: formatClassLabel(qb.className, qb.sectionName),
        shortClass: shortClassName(qb.className),
        subjectName: qb.subjectName,
        marks: qb.marks,
        options: qb.options ?? [],
        answerKey: qb.answerKey ?? "",
        tags: qb.tags ?? [],
        category: qb.category,
        isFavorite: qb.isFavorite,
        createdAt: qb.createdAt,
        rawBankItem: qb,
      });
    }

    for (const qp of portal?.questionPapers ?? []) {
      for (const sec of qp.sections ?? []) {
        for (const q of sec.questions ?? []) {
          rows.push({
            id: `qp-${qp.id}-${q.id}`,
            sourceKind: "paper",
            sourceLabel: qp.title,
            prompt: q.prompt,
            questionType: q.questionType,
            difficulty: q.marks >= 8 ? "Hard" : q.marks >= 4 ? "Medium" : "Easy",
            className: qp.className,
            sectionName: qp.sectionName || "A",
            classLabel: formatClassLabel(qp.className, qp.sectionName),
            shortClass: shortClassName(qp.className),
            subjectName: qp.subjectName,
            marks: q.marks,
            options: q.options ?? [],
            answerKey: q.answerKey ?? "",
            tags: [qp.term],
            category: "shared",
            isFavorite: false,
            createdAt: qp.createdAt,
          });
        }
      }
    }

    for (const mx of portal?.mockExams ?? []) {
      for (const q of mx.questions ?? []) {
        rows.push({
          id: `mx-${mx.id}-${q.id}`,
          sourceKind: "mock",
          sourceLabel: mx.title,
          prompt: q.prompt,
          questionType: q.questionType,
          difficulty: q.marks >= 8 ? "Hard" : q.marks >= 4 ? "Medium" : "Easy",
          className: mx.className,
          sectionName: mx.sectionName || "A",
          classLabel: formatClassLabel(mx.className, mx.sectionName),
          shortClass: shortClassName(mx.className),
          subjectName: mx.subjectName,
          marks: q.marks,
          options: q.options ?? [],
          answerKey: q.correctAnswer ?? "",
          tags: [mx.examType || "Mock"],
          category: "shared",
          isFavorite: false,
          createdAt: mx.createdAt,
        });
      }
    }

    return rows;
  }, [portal?.mockExams, portal?.questionBankItems, portal?.questionPapers]);

  const filteredRows = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    const list = allRows.filter((row) => {
      if (categoryTab === "all") {
        if (row.category === "archived") return false;
      } else if (row.category !== categoryTab) {
        return false;
      }
      if (favoritesOnly && !row.isFavorite) return false;
      if (classFilter !== "all" && row.classLabel !== classFilter) return false;
      if (subjectFilter !== "all" && row.subjectName !== subjectFilter) return false;
      if (typeFilter !== "all" && row.questionType !== typeFilter) return false;
      if (difficultyFilter !== "all" && row.difficulty !== difficultyFilter) return false;
      if (qLower) {
        const hay = `${row.prompt} ${row.tags.join(" ")} ${row.subjectName} ${row.sourceLabel ?? ""}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    if (sortOrder === "az") {
      return [...list].sort((a, b) => a.prompt.localeCompare(b.prompt));
    }
    if (sortOrder === "za") {
      return [...list].sort((a, b) => b.prompt.localeCompare(a.prompt));
    }
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    allRows,
    categoryTab,
    classFilter,
    difficultyFilter,
    favoritesOnly,
    searchQuery,
    sortOrder,
    subjectFilter,
    typeFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PER_PAGE;
    return filteredRows.slice(start, start + PER_PAGE);
  }, [filteredRows, safePage]);

  const pageNumbers = useMemo(() => {
    const nums: number[] = [];
    const maxButtons = Math.min(totalPages, 4);
    for (let i = 1; i <= maxButtons; i += 1) nums.push(i);
    return nums;
  }, [totalPages]);

  const allOnPageSelected =
    pageRows.length > 0 && pageRows.every((r) => selectedIds.has(r.id));

  const toggleSelectAllOnPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        for (const r of pageRows) next.delete(r.id);
      } else {
        for (const r of pageRows) next.add(r.id);
      }
      return next;
    });
  };

  const resetAllFilters = () => {
    setCategoryTab("all");
    setFavoritesOnly(false);
    setClassFilter("all");
    setSubjectFilter("all");
    setTypeFilter("all");
    setDifficultyFilter("all");
    setSearchQuery("");
    setPage(1);
  };

  const openAddModal = () => {
    router.push("/(driver)/teacher-add-question" as Href);
  };

  const openEditModal = (row: BankDisplayRow) => {
    if (row.sourceKind === "bank") {
      router.push(`/(driver)/teacher-add-question?questionId=${encodeURIComponent(row.id)}` as Href);
      return;
    }
    const qs = new URLSearchParams({
      prefillPrompt: row.prompt,
      prefillType: row.questionType,
      prefillClass: row.className,
      prefillSection: row.sectionName,
      prefillSubject: row.subjectName,
      prefillMarks: String(row.marks || 5),
      prefillDifficulty: row.difficulty,
      prefillAnswer: row.answerKey,
    });
    router.push(`/(driver)/teacher-add-question?${qs.toString()}` as Href);
  };

  const handleToggleFavorite = async (row: BankDisplayRow) => {
    const sec =
      classOptions.find(
        (c) => c.className === row.className && c.sectionName === row.sectionName,
      ) ?? classOptions[0];
    if (!sec) return;
    setBusyAction(true);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_QUESTION_BANK_ITEM",
          id: row.sourceKind === "bank" ? row.id : null,
          prompt: row.prompt,
          questionType: row.questionType,
          difficulty: row.difficulty,
          className: row.className || sec.className,
          sectionName: row.sectionName || sec.sectionName,
          subjectName: row.subjectName || "Mathematics",
          marks: row.marks || 5,
          options: row.options.length > 0 ? row.options : undefined,
          answerKey: row.answerKey || null,
          tags: row.tags,
          category: row.sourceKind === "bank" ? row.category : "mine",
          isFavorite: !row.isFavorite,
        },
        true,
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast(!row.isFavorite ? "Added to Favorites" : "Removed from Favorites");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDuplicateRow = async (row: BankDisplayRow) => {
    setBusyAction(true);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_QUESTION_BANK_ITEM",
          id: null,
          prompt: `${row.prompt} (Copy)`,
          questionType: row.questionType,
          difficulty: row.difficulty,
          className: row.className,
          sectionName: row.sectionName || "A",
          subjectName: row.subjectName,
          marks: row.marks || 5,
          options: row.options.length > 0 ? row.options : undefined,
          answerKey: row.answerKey || null,
          tags: row.tags,
          category: "mine",
          isFavorite: false,
        },
        true,
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast("Question duplicated");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.sourceKind !== "bank") {
      setDeleteTarget(null);
      showToast("Shared Exam/Paper questions can be deleted from their Paper Set.", false);
      return;
    }
    setBusyAction(true);
    try {
      await sendTeacherAction(
        { action: "DELETE_QUESTION_BANK_ITEM", questionId: deleteTarget.id },
        true,
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deleteTarget.id);
        return next;
      });
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast("Question deleted");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleBulkAction = async (op: "add-to-set" | "archive" | "delete") => {
    setBulkMenuOpen(false);
    if (selectedIds.size === 0) {
      showToast("Select at least one question first", false);
      return;
    }
    if (op === "add-to-set") {
      openCreateSetPage();
      return;
    }
    const bankIds = Array.from(selectedIds).filter((id) =>
      allRows.some((r) => r.id === id && r.sourceKind === "bank"),
    );
    if (bankIds.length === 0) {
      showToast("Only personal bank items can be archived or deleted here.", false);
      return;
    }
    setBusyAction(true);
    try {
      const operation =
        op === "archive"
          ? categoryTab === "archived"
            ? "RESTORE"
            : "ARCHIVE"
          : "DELETE";
      await sendTeacherAction(
        { action: "BULK_QUESTION_BANK_ACTION", questionIds: bankIds, operation },
        true,
      );
      setSelectedIds(new Set());
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast(
        operation === "DELETE"
          ? `Deleted ${bankIds.length} question(s)`
          : operation === "RESTORE"
            ? `Restored ${bankIds.length} question(s)`
            : `Archived ${bankIds.length} question(s)`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  const openCreateSetPage = () => {
    const preselect = allRows
      .filter((r) => selectedIds.has(r.id) && r.rawBankItem?.id)
      .map((r) => r.rawBankItem!.id);
    if (preselect.length > 0) {
      const qs = new URLSearchParams({ preselectIds: preselect.join(",") });
      router.push(`/(driver)/teacher-create-set?${qs.toString()}` as Href);
    } else {
      router.push("/(driver)/teacher-create-set" as Href);
    }
  };

  const handleDeletePaperSet = async (paperId: string) => {
    setBusyAction(true);
    try {
      await sendTeacherAction(
        { action: "DELETE_QUESTION_PAPER", questionPaperId: paperId },
        true,
      );
      setExpandedPaper(null);
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast("Question Paper Set deleted");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const typeBadgeStyle = (qt: TeacherQuestionType) => {
    const label = QUESTION_TYPES.find((o) => o.value === qt)?.short ?? qt;
    if (qt === "MCQ") {
      return {
        label,
        bg: tokens.lavenderBg,
        text: tokens.primary,
        icon: <CheckCircle2 size={17} color={tokens.primary} />,
      };
    }
    if (qt === "SHORT") {
      return {
        label,
        bg: tokens.blueTintBg,
        text: tokens.blueTintText,
        icon: <FileText size={17} color={tokens.electricBlue} />,
      };
    }
    if (qt === "LONG") {
      return {
        label,
        bg: tokens.warningTintBg,
        text: tokens.warningTintText,
        icon: <BookOpen size={17} color={tokens.warning} />,
      };
    }
    if (qt === "TRUE_FALSE") {
      return {
        label,
        bg: tokens.tealTintBg,
        text: tokens.tealTintText,
        icon: <CheckCircle2 size={17} color={tokens.teal} />,
      };
    }
    return {
      label,
      bg: tokens.pinkTintBg,
      text: tokens.pinkTintText,
      icon: <ListChecks size={17} color={tokens.pink} />,
    };
  };

  const difficultyBadgeStyle = (diff: TeacherQuestionDifficulty) => {
    if (diff === "Easy") {
      return { bg: tokens.successTintBg, text: tokens.successTintText, icon: tokens.success };
    }
    if (diff === "Medium") {
      return { bg: tokens.warningTintBg, text: tokens.warningTintText, icon: tokens.warning };
    }
    return { bg: tokens.pinkTintBg, text: tokens.pinkTintText, icon: tokens.pink };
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

  const savedSets = portal?.questionPapers ?? [];

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-20}
      refreshing={portalQuery.isRefetching}
      onRefresh={() => void portalQuery.refetch()}
    >
      <OfflineBanner />

      <View
        style={{
          width: "100%",
          maxWidth: contentMaxWidth,
          alignSelf: "center",
          gap: SPACING.md,
          paddingBottom: SPACING.xl,
        }}
      >
        {portalQuery.isError ? (
          <ErrorBanner
            message={
              portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")
            }
            onRetry={() => void portalQuery.refetch()}
          />
        ) : null}

        {/* Question Bank Overview Banner */}
        <StaggeredSection index={0}>
          <View
            style={[
              styles.bannerCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.bannerLeft}>
              <LinearGradient
                colors={ACTIVE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.bannerIconGrad}
              >
                <Layers size={24} color="#FFFFFF" />
              </LinearGradient>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.bannerTitle, { color: tokens.textPrimary }]}>
                  Question Bank
                </Text>
                <Text style={[styles.bannerSub, { color: tokens.textMuted }]} numberOfLines={2}>
                  Create, organize and reuse question papers
                </Text>
              </View>
            </View>
            <View style={[styles.bannerRightBadge, { backgroundColor: tokens.lavenderBg }]}>
              <HelpCircle size={24} color={tokens.primary} />
            </View>
          </View>
        </StaggeredSection>

        {/* Quick Action Cards (4 in single row, no Import) */}
        <StaggeredSection index={1}>
          <View style={styles.quickGrid}>
            <View style={{ flex: 1 }}>
              <AnimatedScaleTile
                onPress={openAddModal}
                accessibilityLabel="Add Question"
                style={[
                  styles.quickTile,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.quickIconBox, { backgroundColor: tokens.lavenderBg }]}>
                  <PlusSquare size={20} color={tokens.primary} />
                </View>
                <Text
                  style={[
                    styles.quickLabel,
                    { color: tokens.textPrimary, fontSize: isCompact ? 10.5 : 11.5 },
                  ]}
                  numberOfLines={2}
                >
                  Add Question
                </Text>
              </AnimatedScaleTile>
            </View>

            <View style={{ flex: 1 }}>
              <AnimatedScaleTile
                onPress={openCreateSetPage}
                accessibilityLabel="Create Set"
                style={[
                  styles.quickTile,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.quickIconBox, { backgroundColor: tokens.blueTintBg }]}>
                  <Layers size={20} color={tokens.electricBlue} />
                </View>
                <Text
                  style={[
                    styles.quickLabel,
                    { color: tokens.textPrimary, fontSize: isCompact ? 10.5 : 11.5 },
                  ]}
                  numberOfLines={2}
                >
                  Create Set
                </Text>
              </AnimatedScaleTile>
            </View>

            <View style={{ flex: 1 }}>
              <AnimatedScaleTile
                onPress={() => setSetsModalOpen(true)}
                accessibilityLabel="My Sets"
                style={[
                  styles.quickTile,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <View style={[styles.quickIconBox, { backgroundColor: tokens.successTintBg }]}>
                  <Folder size={20} color={tokens.success} />
                </View>
                <Text
                  style={[
                    styles.quickLabel,
                    { color: tokens.textPrimary, fontSize: isCompact ? 10.5 : 11.5 },
                  ]}
                  numberOfLines={2}
                >
                  My Sets ({savedSets.length})
                </Text>
              </AnimatedScaleTile>
            </View>

            <View style={{ flex: 1 }}>
              <AnimatedScaleTile
                onPress={() => router.push("/(driver)/teacher-favorite-questions" as Href)}
                accessibilityLabel="Favorites"
                style={[
                  styles.quickTile,
                  {
                    backgroundColor: surfaceCardBg,
                    borderColor: subtleBorder,
                    borderWidth: 1,
                  },
                ]}
              >
                <View style={[styles.quickIconBox, { backgroundColor: tokens.pinkTintBg }]}>
                  <Star size={20} color={tokens.pink} fill={tokens.pink} />
                </View>
                <Text
                  style={[
                    styles.quickLabel,
                    { color: tokens.textPrimary, fontSize: isCompact ? 10.5 : 11.5 },
                  ]}
                  numberOfLines={2}
                >
                  Favorites
                </Text>
              </AnimatedScaleTile>
            </View>
          </View>
        </StaggeredSection>

        {/* Question Category Pill Tabs */}
        <StaggeredSection index={2}>
          <View
            style={[
              styles.catCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.catScroll}
            >
              {(
                [
                  { key: "all", label: "All" },
                  { key: "mine", label: "My Questions" },
                  { key: "shared", label: "Shared" },
                  { key: "archived", label: "Archived" },
                ] as const
              ).map((tab) => {
                const active = categoryTab === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => {
                      setCategoryTab(tab.key);
                      setPage(1);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={webNoOutline}
                  >
                    {active ? (
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.catPillActive}
                      >
                        <Text style={styles.catLabelActive}>{tab.label}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={[styles.catPillInactive, { backgroundColor: inputBg }]}>
                        <Text style={[styles.catLabelInactive, { color: tokens.textPrimary }]}>
                          {tab.label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </StaggeredSection>

        {/* Filter Section (2x2 Grid) */}
        <StaggeredSection index={3}>
          <View style={{ gap: 8 }}>
            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.filterLabel, { color: tokens.textPrimary }]}>Class</Text>
                <Pressable
                  onPress={() => setFilterPicker("class")}
                  style={[
                    styles.filterSelectBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <GraduationCap size={15} color={tokens.primary} />
                  <Text
                    style={[styles.filterSelectText, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {classFilter === "all" ? "All Classes" : classFilter}
                  </Text>
                  <ChevronDown size={15} color={tokens.textMuted} />
                </Pressable>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.filterLabel, { color: tokens.textPrimary }]}>Subject</Text>
                <Pressable
                  onPress={() => setFilterPicker("subject")}
                  style={[
                    styles.filterSelectBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <BookOpen size={15} color={tokens.primary} />
                  <Text
                    style={[styles.filterSelectText, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {subjectFilter === "all" ? "All Subjects" : subjectFilter}
                  </Text>
                  <ChevronDown size={15} color={tokens.textMuted} />
                </Pressable>
              </View>
            </View>

            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.filterLabel, { color: tokens.textPrimary }]}>
                  Question Type
                </Text>
                <Pressable
                  onPress={() => setFilterPicker("type")}
                  style={[
                    styles.filterSelectBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <ListChecks size={15} color={tokens.primary} />
                  <Text
                    style={[styles.filterSelectText, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {typeFilter === "all"
                      ? "All Types"
                      : QUESTION_TYPES.find((q) => q.value === typeFilter)?.label ?? typeFilter}
                  </Text>
                  <ChevronDown size={15} color={tokens.textMuted} />
                </Pressable>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.filterLabel, { color: tokens.textPrimary }]}>Difficulty</Text>
                <Pressable
                  onPress={() => setFilterPicker("difficulty")}
                  style={[
                    styles.filterSelectBtn,
                    webNoOutline,
                    { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                  ]}
                >
                  <BarChart2 size={15} color={tokens.primary} />
                  <Text
                    style={[styles.filterSelectText, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {difficultyFilter === "all" ? "All Levels" : difficultyFilter}
                  </Text>
                  <ChevronDown size={15} color={tokens.textMuted} />
                </Pressable>
              </View>
            </View>
          </View>
        </StaggeredSection>

        {/* Search & Sort Section */}
        <StaggeredSection index={4}>
          <View style={styles.searchRow}>
            <View
              style={[
                styles.searchInputWrap,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <Search size={17} color={tokens.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={(txt) => {
                  setSearchQuery(txt);
                  setPage(1);
                }}
                placeholder="Search questions by keyword, topic or tag..."
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
            </View>

            <Pressable
              onPress={() => setFilterPicker("advanced")}
              accessibilityLabel="Advanced filters"
              style={[
                styles.squareIconBtn,
                webNoOutline,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <Filter size={19} color={tokens.primary} />
            </Pressable>

            <Pressable
              onPress={() => {
                const next: SortOrder =
                  sortOrder === "newest" ? "az" : sortOrder === "az" ? "za" : "newest";
                setSortOrder(next);
                showToast(
                  next === "az"
                    ? "Sorted A – Z"
                    : next === "za"
                      ? "Sorted Z – A"
                      : "Sorted Newest First",
                );
              }}
              accessibilityLabel="Sort questions"
              style={[
                styles.squareIconBtn,
                webNoOutline,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <ArrowUpDown size={19} color={tokens.primary} />
            </Pressable>
          </View>
        </StaggeredSection>

        {/* Questions List Card */}
        <StaggeredSection index={5}>
          <View
            style={[
              styles.listCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            {/* Card Header */}
            <View style={[styles.listHeader, { borderBottomColor: subtleBorder }]}>
              <View style={styles.rowCenter}>
                <FileText size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Questions ({filteredRows.length})
                </Text>
              </View>

              <View style={styles.listHeaderRight}>
                <Pressable
                  onPress={toggleSelectAllOnPage}
                  style={[
                    styles.selectPill,
                    webNoOutline,
                    { backgroundColor: inputBg, borderColor: subtleBorder },
                  ]}
                >
                  <View
                    style={[
                      styles.checkboxBox,
                      {
                        borderColor: allOnPageSelected ? tokens.primary : subtleBorder,
                        backgroundColor: allOnPageSelected ? tokens.primary : surfaceCardBg,
                      },
                    ]}
                  >
                    {allOnPageSelected ? <Check size={10} color="#FFFFFF" /> : null}
                  </View>
                  <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
                    Select
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setBulkMenuOpen((v) => !v)}
                  style={webNoOutline}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.bulkBtnGrad}
                  >
                    <Text style={styles.bulkBtnText}>Bulk Actions</Text>
                    <ChevronDown size={14} color="#FFFFFF" />
                  </LinearGradient>
                </Pressable>
              </View>
            </View>

            {/* Bulk Actions Inline Dropdown */}
            {bulkMenuOpen ? (
              <View
                style={[
                  styles.bulkDropdown,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Pressable
                  onPress={() => void handleBulkAction("add-to-set")}
                  style={[styles.bulkMenuRow, webNoOutline]}
                >
                  <Layers size={15} color={tokens.primary} />
                  <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}>
                    Add to Paper Set ({selectedIds.size} selected)
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleBulkAction("archive")}
                  style={[styles.bulkMenuRow, webNoOutline]}
                >
                  <Folder size={15} color={tokens.textMuted} />
                  <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}>
                    {categoryTab === "archived" ? "Restore Selected" : "Archive Selected"}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleBulkAction("delete")}
                  style={[styles.bulkMenuRow, webNoOutline]}
                >
                  <Trash2 size={15} color={tokens.pink} />
                  <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.pink }}>
                    Delete Selected
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Question Rows or Empty State */}
            {pageRows.length === 0 ? (
              <View style={styles.emptyWrap}>
                <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
                  <SearchX size={24} color={tokens.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  No matching questions found
                </Text>
                <Text style={[styles.emptySub, { color: tokens.textMuted }]}>
                  Add a new question, build a paper set, or adjust your class/subject filters.
                </Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <Pressable
                    onPress={resetAllFilters}
                    style={[
                      styles.resetBtn,
                      webNoOutline,
                      { backgroundColor: tokens.lavenderBg },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                      Reset Filters
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={openAddModal}
                    style={[styles.resetBtn, webNoOutline, { backgroundColor: tokens.primary }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                      + Add Question
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View>
                {pageRows.map((row, idx) => {
                  const tb = typeBadgeStyle(row.questionType);
                  const db = difficultyBadgeStyle(row.difficulty);
                  const checked = selectedIds.has(row.id);
                  const isLast = idx === pageRows.length - 1;
                  return (
                    <View
                      key={row.id}
                      style={[
                        styles.qRow,
                        !isLast && { borderBottomWidth: 1, borderBottomColor: subtleBorder },
                      ]}
                    >
                      <View style={styles.qRowLeftCol}>
                        <Pressable
                          onPress={() => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(row.id)) next.delete(row.id);
                              else next.add(row.id);
                              return next;
                            });
                          }}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                          style={[styles.rowCheckboxHit, webNoOutline]}
                        >
                          <View
                            style={[
                              styles.checkboxBox,
                              {
                                width: 16,
                                height: 16,
                                borderColor: checked ? tokens.primary : subtleBorder,
                                backgroundColor: checked ? tokens.primary : inputBg,
                              },
                            ]}
                          >
                            {checked ? <Check size={11} color="#FFFFFF" /> : null}
                          </View>
                        </Pressable>

                        <View style={[styles.typeBadgeBox, { backgroundColor: tb.bg }]}>
                          {tb.icon}
                          <Text style={[styles.typeBadgeLabel, { color: tb.text }]}>
                            {tb.label}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.qPrompt, { color: tokens.textPrimary }]}>
                          {row.prompt}
                        </Text>

                        <View style={styles.qMetaRow}>
                          <View style={styles.qMetaLeft}>
                            <View style={styles.metaChipRow}>
                              <GraduationCap size={12} color={tokens.primary} />
                              <Text style={[styles.qMetaText, { color: tokens.textMuted }]}>
                                {row.shortClass}
                              </Text>
                            </View>
                            <Text style={{ color: tokens.textMuted, fontSize: 11 }}>•</Text>
                            <View style={styles.metaChipRow}>
                              <BookOpen size={12} color={tokens.primary} />
                              <Text style={[styles.qMetaText, { color: tokens.textMuted }]}>
                                {row.subjectName}
                              </Text>
                            </View>
                          </View>

                          <View style={[styles.diffPill, { backgroundColor: db.bg }]}>
                            <BarChart2 size={11} color={db.icon} />
                            <Text style={[styles.diffText, { color: db.text }]}>
                              {row.difficulty}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.qActionsRow}>
                          <Pressable
                            onPress={() => void handleToggleFavorite(row)}
                            disabled={busyAction}
                            accessibilityLabel="Toggle favorite"
                            style={[
                              styles.circleBtn,
                              webNoOutline,
                              {
                                backgroundColor: row.isFavorite ? tokens.pinkTintBg : inputBg,
                                borderColor: row.isFavorite ? tokens.pink : subtleBorder,
                              },
                            ]}
                          >
                            <Star
                              size={14}
                              color={row.isFavorite ? tokens.pink : tokens.textMuted}
                              fill={row.isFavorite ? tokens.pink : "none"}
                            />
                          </Pressable>

                          <Pressable
                            onPress={() => openEditModal(row)}
                            accessibilityLabel="Edit question"
                            style={[
                              styles.circleBtn,
                              webNoOutline,
                              { backgroundColor: inputBg, borderColor: subtleBorder },
                            ]}
                          >
                            <Edit3 size={14} color={tokens.primary} />
                          </Pressable>

                          <Pressable
                            onPress={() => void handleDuplicateRow(row)}
                            disabled={busyAction}
                            accessibilityLabel="Duplicate question"
                            style={[
                              styles.circleBtn,
                              webNoOutline,
                              { backgroundColor: inputBg, borderColor: subtleBorder },
                            ]}
                          >
                            <Copy size={14} color={tokens.primary} />
                          </Pressable>

                          <Pressable
                            onPress={() => setDeleteTarget(row)}
                            accessibilityLabel="Delete question"
                            style={[
                              styles.circleBtn,
                              webNoOutline,
                              {
                                backgroundColor: tokens.pinkTintBg,
                                borderColor: tokens.pinkTintBg,
                              },
                            ]}
                          >
                            <Trash2 size={14} color={tokens.pink} />
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Pagination Footer */}
            {filteredRows.length > 0 ? (
              <View style={[styles.paginationFooter, { borderTopColor: subtleBorder }]}>
                <Text style={[styles.paginationSummary, { color: tokens.textMuted }]}>
                  Showing {(safePage - 1) * PER_PAGE + 1} –{" "}
                  {(safePage - 1) * PER_PAGE + pageRows.length} of {filteredRows.length} questions
                </Text>
                <View style={styles.paginationBtns}>
                  <Pressable
                    onPress={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    accessibilityLabel="Previous page"
                    style={[
                      styles.pageNavBtn,
                      webNoOutline,
                      {
                        backgroundColor: inputBg,
                        borderColor: subtleBorder,
                        opacity: safePage <= 1 ? 0.4 : 1,
                      },
                    ]}
                  >
                    <ChevronLeft size={15} color={tokens.textMuted} />
                  </Pressable>

                  {pageNumbers.map((num) => {
                    const active = num === safePage;
                    return (
                      <Pressable
                        key={`pg-${num}`}
                        onPress={() => setPage(num)}
                        style={webNoOutline}
                      >
                        {active ? (
                          <LinearGradient
                            colors={ACTIVE_GRADIENT}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.pageNumActive}
                          >
                            <Text style={styles.pageNumActiveText}>{num}</Text>
                          </LinearGradient>
                        ) : (
                          <View
                            style={[
                              styles.pageNavBtn,
                              { backgroundColor: inputBg, borderColor: subtleBorder },
                            ]}
                          >
                            <Text style={[styles.pageNumText, { color: tokens.textPrimary }]}>
                              {num}
                            </Text>
                          </View>
                        )}
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    accessibilityLabel="Next page"
                    style={[
                      styles.pageNavBtn,
                      webNoOutline,
                      {
                        backgroundColor: inputBg,
                        borderColor: subtleBorder,
                        opacity: safePage >= totalPages ? 0.4 : 1,
                      },
                    ]}
                  >
                    <ChevronRight size={15} color={tokens.textMuted} />
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </StaggeredSection>
      </View>

      {/* Filter Picker Modal */}
      <Modal
        visible={filterPicker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterPicker(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {filterPicker === "class"
                  ? "Filter by Class"
                  : filterPicker === "subject"
                    ? "Filter by Subject"
                    : filterPicker === "type"
                      ? "Filter by Question Type"
                      : filterPicker === "difficulty"
                        ? "Filter by Difficulty"
                        : "Advanced Filters"}
              </Text>
              <Pressable onPress={() => setFilterPicker(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
              {filterPicker === "class" ? (
                <>
                  {["all", ...classOptions.map((c) => c.label)].map((opt) => {
                    const active = opt === classFilter;
                    return (
                      <Pressable
                        key={`cls-${opt}`}
                        onPress={() => {
                          setClassFilter(opt);
                          setPage(1);
                          setFilterPicker(null);
                        }}
                        style={[
                          styles.pickerItem,
                          webNoOutline,
                          {
                            backgroundColor: active ? tokens.lavenderBg : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontWeight: "600",
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {opt === "all" ? "All Classes" : opt}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </>
              ) : null}

              {filterPicker === "subject" ? (
                <>
                  {["all", ...subjectOptions].map((sub) => {
                    const active = sub === subjectFilter;
                    return (
                      <Pressable
                        key={`sub-${sub}`}
                        onPress={() => {
                          setSubjectFilter(sub);
                          setPage(1);
                          setFilterPicker(null);
                        }}
                        style={[
                          styles.pickerItem,
                          webNoOutline,
                          {
                            backgroundColor: active ? tokens.lavenderBg : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontWeight: "600",
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {sub === "all" ? "All Subjects" : sub}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </>
              ) : null}

              {filterPicker === "type" ? (
                <>
                  {[
                    { value: "all", label: "All Types" },
                    ...QUESTION_TYPES.map((q) => ({ value: q.value, label: q.label })),
                  ].map((item) => {
                    const active = item.value === typeFilter;
                    return (
                      <Pressable
                        key={`qt-${item.value}`}
                        onPress={() => {
                          setTypeFilter(item.value);
                          setPage(1);
                          setFilterPicker(null);
                        }}
                        style={[
                          styles.pickerItem,
                          webNoOutline,
                          {
                            backgroundColor: active ? tokens.lavenderBg : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontWeight: "600",
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {item.label}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </>
              ) : null}

              {filterPicker === "difficulty" ? (
                <>
                  {["all", ...DIFFICULTY_LEVELS].map((d) => {
                    const active = d === difficultyFilter;
                    return (
                      <Pressable
                        key={`df-${d}`}
                        onPress={() => {
                          setDifficultyFilter(d);
                          setPage(1);
                          setFilterPicker(null);
                        }}
                        style={[
                          styles.pickerItem,
                          webNoOutline,
                          {
                            backgroundColor: active ? tokens.lavenderBg : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontWeight: "600",
                            color: active ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {d === "all" ? "All Levels" : d}
                        </Text>
                        {active ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </>
              ) : null}

              {filterPicker === "advanced" ? (
                <View style={{ gap: 10 }}>
                  <Pressable
                    onPress={() => {
                      setFavoritesOnly((v) => !v);
                      setPage(1);
                    }}
                    style={[
                      styles.pickerItem,
                      webNoOutline,
                      {
                        backgroundColor: favoritesOnly ? tokens.pinkTintBg : inputBg,
                        borderColor: favoritesOnly ? tokens.pink : subtleBorder,
                      },
                    ]}
                  >
                    <Text style={{ fontWeight: "600", color: tokens.textPrimary }}>
                      Favorites Only
                    </Text>
                    {favoritesOnly ? <Check size={16} color={tokens.pink} /> : null}
                  </Pressable>
                  <PrimaryButton
                    label="Reset All Filters"
                    variant="secondary"
                    onPress={() => {
                      resetAllFilters();
                      setFilterPicker(null);
                    }}
                  />
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* My Sets Modal */}
      <Modal
        visible={setsModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setExpandedPaper(null);
          setSetsModalOpen(false);
        }}
      >
        <View style={styles.bottomSheetOverlay}>
          <View
            style={[
              styles.bottomSheetCard,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View
              style={[styles.modalHead, { borderBottomWidth: 1, borderBottomColor: subtleBorder }]}
            >
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {expandedPaper ? expandedPaper.title : `My Saved Paper Sets (${savedSets.length})`}
              </Text>
              <Pressable
                onPress={() => {
                  if (expandedPaper) {
                    setExpandedPaper(null);
                  } else {
                    setSetsModalOpen(false);
                  }
                }}
                style={[styles.circleBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <X size={16} color={tokens.primary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 8 }}>
              {expandedPaper ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                    {expandedPaper.className} – {expandedPaper.sectionName} ·{" "}
                    {expandedPaper.subjectName} · {expandedPaper.maxMarks} Marks
                  </Text>
                  {(expandedPaper.sections ?? []).map((sec) => (
                    <View
                      key={sec.id}
                      style={[
                        styles.pickerItem,
                        { flexDirection: "column", alignItems: "flex-start", backgroundColor: inputBg, borderColor: subtleBorder },
                      ]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>
                        {sec.title} ({sec.questions.length} Qs)
                      </Text>
                      {sec.questions.map((q, qi) => (
                        <Text key={q.id} style={{ fontSize: 12, color: tokens.textPrimary }}>
                          {qi + 1}. {q.prompt} ({q.marks}M)
                        </Text>
                      ))}
                    </View>
                  ))}
                  <PrimaryButton
                    label="Edit Set"
                    onPress={() => {
                      const targetId = expandedPaper.id;
                      setExpandedPaper(null);
                      setSetsModalOpen(false);
                      router.push(
                        `/(driver)/teacher-create-set?paperId=${encodeURIComponent(targetId)}` as Href,
                      );
                    }}
                  />
                  <PrimaryButton
                    label="Delete Paper Set"
                    variant="secondary"
                    disabled={busyAction}
                    onPress={() => void handleDeletePaperSet(expandedPaper.id)}
                  />
                </View>
              ) : savedSets.length === 0 ? (
                <Text style={{ fontSize: 13, color: tokens.textMuted, paddingVertical: 14 }}>
                  No saved Question Paper Sets yet. Select questions and tap Create Set to build one.
                </Text>
              ) : (
                savedSets.map((qp) => (
                  <Pressable
                    key={qp.id}
                    onPress={() => setExpandedPaper(qp)}
                    style={[
                      styles.pickerItem,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                        {qp.title}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                        {qp.className} – {qp.sectionName} · {qp.subjectName} · {qp.maxMarks}M
                      </Text>
                    </View>
                    <ChevronRight size={16} color={tokens.primary} />
                  </Pressable>
                ))
              )}

              {!expandedPaper ? (
                <PrimaryButton
                  label="Open Full Term Paper Builder"
                  variant="secondary"
                  onPress={() => {
                    setSetsModalOpen(false);
                    router.push("/(driver)/teacher-marks?tab=papers" as Href);
                  }}
                />
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={deleteTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxWidth: 360 },
            ]}
          >
            <View style={styles.rowCenter}>
              <View style={[styles.deleteCircle, { backgroundColor: tokens.pinkTintBg }]}>
                <Trash2 size={20} color={tokens.pink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Delete Question?
                </Text>
                <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                  This action cannot be undone.
                </Text>
              </View>
            </View>

            <View style={[styles.twoColRow, { marginTop: 8 }]}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                style={[
                  styles.dialogCancelBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontWeight: "600", color: tokens.textPrimary }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmDelete()}
                disabled={busyAction}
                style={[
                  styles.dialogDeleteBtn,
                  webNoOutline,
                  { backgroundColor: tokens.pinkTintBg },
                ]}
              >
                <Text style={{ fontWeight: "700", color: tokens.pinkTintText }}>Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Toast Pill */}
      {toast ? (
        <View
          pointerEvents="none"
          style={[
            styles.toastPill,
            { backgroundColor: toast.ok ? (isDark ? "#1E1B3A" : "#17172E") : tokens.pinkTintText },
          ]}
        >
          <Text style={styles.toastText}>{toast.text}</Text>
        </View>
      ) : null}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  bannerCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    shadowColor: "#4920B8",
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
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
    borderRadius: RADII.card,
    alignItems: "center",
    justifyContent: "center",
  },
  bannerTitle: {
    fontSize: 19,
    fontWeight: "700",
    lineHeight: 24,
  },
  bannerSub: {
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
    marginTop: 2,
  },
  bannerRightBadge: {
    width: 48,
    height: 48,
    borderRadius: RADII.card,
    alignItems: "center",
    justifyContent: "center",
  },
  quickGrid: {
    flexDirection: "row",
    gap: 6,
    alignItems: "stretch",
  },
  quickTile: {
    borderRadius: RADII.card,
    paddingHorizontal: 4,
    paddingVertical: 11,
    minHeight: 86,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    shadowColor: "#4920B8",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  quickIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: {
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 14,
  },
  catCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: 5,
  },
  catScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  catPillActive: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  catLabelActive: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  catPillInactive: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  catLabelInactive: {
    fontSize: 12,
    fontWeight: "600",
  },
  twoColRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  filterSelectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  filterSelectText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    paddingVertical: 0,
  },
  squareIconBtn: {
    width: 42,
    height: 42,
    borderRadius: RADII.card,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listCard: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  rowCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  listHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  selectPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  checkboxBox: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bulkBtnGrad: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  bulkBtnText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  bulkDropdown: {
    marginTop: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 6,
    gap: 2,
  },
  bulkMenuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: RADII.input,
  },
  qRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingVertical: 12,
  },
  qRowLeftCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rowCheckboxHit: {
    paddingVertical: 4,
  },
  typeBadgeBox: {
    width: 44,
    height: 48,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  typeBadgeLabel: {
    fontSize: 11,
    fontWeight: "600",
    lineHeight: 13,
  },
  qPrompt: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  qMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  qMetaLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metaChipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  qMetaText: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  diffPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  diffText: {
    fontSize: 11,
    fontWeight: "600",
  },
  qActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
    marginTop: 8,
  },
  circleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 14,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  emptySub: {
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
  },
  resetBtn: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  paginationFooter: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  paginationSummary: {
    fontSize: 11.5,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  paginationBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  pageNavBtn: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: RADII.input,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageNumActive: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: RADII.input,
    alignItems: "center",
    justifyContent: "center",
  },
  pageNumActiveText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
    fontVariant: ["tabular-nums"],
  },
  pageNumText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,12,32,0.55)",
    justifyContent: "center",
    padding: 18,
  },
  modalSheet: {
    borderRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    maxWidth: 460,
    width: "100%",
    alignSelf: "center",
  },
  modalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 6,
  },
  pickerItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  bottomSheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,12,32,0.5)",
    justifyContent: "flex-end",
  },
  bottomSheetCard: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    borderTopLeftRadius: RADII.hero,
    borderTopRightRadius: RADII.hero,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  textInput: {
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: "500",
  },
  multilineInput: {
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "500",
    textAlignVertical: "top",
    minHeight: 82,
  },
  pillWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  choicePill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  deleteCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogCancelBtn: {
    flex: 1,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  dialogDeleteBtn: {
    flex: 1,
    borderRadius: RADII.input,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  toastPill: {
    position: "absolute",
    bottom: 24,
    alignSelf: "center",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  toastText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
});
