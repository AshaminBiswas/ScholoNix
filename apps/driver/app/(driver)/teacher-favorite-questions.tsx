import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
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
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Filter,
  GraduationCap,
  HelpCircle,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type TeacherQuestionBankItem,
  type TeacherQuestionDifficulty,
  type TeacherQuestionType,
} from "@scholonix/mobile-shared";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type SortOrder = "newest" | "oldest" | "az" | "za";

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const PINK_GRADIENT: readonly [string, string] = ["#EC4899", "#6815F5"];
const PER_PAGE = 4;

const QUESTION_TYPES: Array<{ value: TeacherQuestionType; label: string }> = [
  { value: "MCQ", label: "MCQ" },
  { value: "SHORT", label: "Short" },
  { value: "LONG", label: "Long" },
  { value: "TRUE_FALSE", label: "True / False" },
  { value: "FILL_BLANK", label: "Fill Blank" },
  { value: "NUMERICAL", label: "Numerical" },
];

const DIFFICULTIES: TeacherQuestionDifficulty[] = ["Easy", "Medium", "Hard"];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function shortClassName(className: string): string {
  return /^class\b/i.test(className) ? className : `Class ${className}`;
}

export default function TeacherFavoriteQuestionsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const { width } = useWindowDimensions();
  const contentMaxWidth = width >= 900 ? 780 : width >= 640 ? 600 : 480;

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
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

  // Filters, Search, Sort & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | TeacherQuestionType>("all");
  const [classFilter, setClassFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState<"all" | TeacherQuestionDifficulty>(
    "all",
  );
  const [sortBy, setSortBy] = useState<SortOrder>("newest");
  const [page, setPage] = useState(1);

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [pendingRemoveIds, setPendingRemoveIds] = useState<string[] | null>(null);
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

  const favoriteItems = useMemo<TeacherQuestionBankItem[]>(() => {
    return (portal?.questionBankItems ?? []).filter((q) => q.isFavorite);
  }, [portal?.questionBankItems]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    for (const q of favoriteItems) set.add(shortClassName(q.className));
    return Array.from(set).sort();
  }, [favoriteItems]);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const q of favoriteItems) {
      if (q.subjectName) set.add(q.subjectName);
    }
    return Array.from(set).sort();
  }, [favoriteItems]);

  const filteredFavorites = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    const list = favoriteItems.filter((q) => {
      if (typeFilter !== "all" && q.questionType !== typeFilter) return false;
      if (classFilter !== "all" && shortClassName(q.className) !== classFilter) return false;
      if (subjectFilter !== "all" && q.subjectName !== subjectFilter) return false;
      if (difficultyFilter !== "all" && q.difficulty !== difficultyFilter) return false;
      if (needle) {
        const hay =
          `${q.prompt} ${q.subjectName} ${q.className} ${(q.tags ?? []).join(" ")}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    if (sortBy === "newest") {
      return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    if (sortBy === "oldest") {
      return [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
    if (sortBy === "az") {
      return [...list].sort((a, b) => a.prompt.localeCompare(b.prompt));
    }
    return [...list].sort((a, b) => b.prompt.localeCompare(a.prompt));
  }, [
    classFilter,
    difficultyFilter,
    favoriteItems,
    searchQuery,
    sortBy,
    subjectFilter,
    typeFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredFavorites.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredFavorites.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 4) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const nums = new Set<number>([1, safePage, totalPages]);
    if (safePage > 1) nums.add(safePage - 1);
    if (safePage < totalPages) nums.add(safePage + 1);
    return Array.from(nums).sort((a, b) => a - b);
  }, [safePage, totalPages]);

  const hasActiveFilters =
    typeFilter !== "all" ||
    classFilter !== "all" ||
    subjectFilter !== "all" ||
    difficultyFilter !== "all" ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setTypeFilter("all");
    setClassFilter("all");
    setSubjectFilter("all");
    setDifficultyFilter("all");
    setSearchQuery("");
    setPage(1);
  };

  const allFilteredSelected =
    filteredFavorites.length > 0 && filteredFavorites.every((q) => selectedIds.has(q.id));

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const q of filteredFavorites) next.delete(q.id);
      } else {
        for (const q of filteredFavorites) next.add(q.id);
      }
      return next;
    });
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleStar = async (item: TeacherQuestionBankItem) => {
    setBusyAction(true);
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      await sendTeacherAction(
        {
          action: "BULK_QUESTION_BANK_ACTION",
          questionIds: [item.id],
          operation: item.isFavorite ? "UNFAVORITE" : "FAVORITE",
        },
        true,
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast(item.isFavorite ? "Removed from favorites" : "Added to favorites");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!pendingRemoveIds || pendingRemoveIds.length === 0) return;
    setBusyAction(true);
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      await sendTeacherAction(
        {
          action: "BULK_QUESTION_BANK_ACTION",
          questionIds: pendingRemoveIds,
          operation: "UNFAVORITE",
        },
        true,
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of pendingRemoveIds) next.delete(id);
        return next;
      });
      setPendingRemoveIds(null);
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast("Removed from favorites");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBusyAction(false);
    }
  };

  const typeBadgeMeta = (qt: TeacherQuestionType) => {
    if (qt === "MCQ") {
      return {
        label: "MCQ",
        bg: tokens.lavenderBg,
        fg: tokens.primary,
        icon: <CheckCircle2 size={12} color={tokens.primary} />,
      };
    }
    if (qt === "SHORT") {
      return {
        label: "Short",
        bg: tokens.blueTintBg,
        fg: tokens.blueTintText,
        icon: <FileText size={12} color={tokens.blueTintText} />,
      };
    }
    if (qt === "LONG") {
      return {
        label: "Long",
        bg: tokens.warningTintBg,
        fg: tokens.warningTintText,
        icon: <FileText size={12} color={tokens.warningTintText} />,
      };
    }
    return {
      label: qt === "TRUE_FALSE" ? "T/F" : qt === "FILL_BLANK" ? "Blank" : "Num",
      bg: tokens.tealTintBg,
      fg: tokens.tealTintText,
      icon: <HelpCircle size={12} color={tokens.tealTintText} />,
    };
  };

  const diffBadgeMeta = (diff: TeacherQuestionDifficulty) => {
    if (diff === "Easy") return { bg: tokens.successTintBg, fg: tokens.successTintText };
    if (diff === "Medium") return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
    return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText };
  };

  const hero = (
    <TeacherPageHeroHeader
      title="Favorite Questions"
      icon={<Star size={22} color="#FFFFFF" fill="#FFFFFF" />}
      onBack={() => router.push("/(driver)/teacher-question-bank" as Href)}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <ScreenScaffold
        hero={hero}
        overlapOffset={-16}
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
            paddingBottom: 96,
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

          {/* Favorite Questions Overview Banner */}
          <StaggeredSection index={0}>
            <View
              style={[
                styles.bannerCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              <View style={styles.bannerLeft}>
                <LinearGradient
                  colors={PINK_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.bannerGradIcon}
                >
                  <Star size={24} color="#FFFFFF" fill="#FFFFFF" />
                </LinearGradient>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.bannerTitle, { color: tokens.textPrimary }]}>
                    Favorite Questions
                  </Text>
                  <Text style={[styles.bannerSub, { color: tokens.textMuted }]} numberOfLines={2}>
                    Your saved and most-used questions
                  </Text>
                </View>
              </View>

              <View style={[styles.bannerRightIcon, { backgroundColor: tokens.lavenderBg }]}>
                <FileText size={24} color={tokens.primary} />
              </View>
            </View>
          </StaggeredSection>

          {/* Search, Filter & Sort Section */}
          <StaggeredSection index={1}>
            <View style={styles.searchRow}>
              <View
                style={[
                  styles.searchWrap,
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
                  placeholder="Search in favorites by keyword, topic or tag..."
                  placeholderTextColor={tokens.textMuted}
                  accessibilityLabel="Search in favorites by keyword, topic or tag"
                  style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
                />
                {searchQuery ? (
                  <Pressable
                    onPress={() => {
                      setSearchQuery("");
                      setPage(1);
                    }}
                    accessibilityLabel="Clear search"
                    style={webNoOutline}
                  >
                    <X size={15} color={tokens.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                onPress={() => setFilterModalOpen(true)}
                accessibilityLabel="Additional filters"
                style={[
                  styles.iconSquareBtn,
                  webNoOutline,
                  {
                    backgroundColor: hasActiveFilters ? tokens.lavenderBg : surfaceCardBg,
                    borderColor: hasActiveFilters ? tokens.primary : subtleBorder,
                  },
                ]}
              >
                <Filter size={19} color={tokens.primary} />
              </Pressable>

              <Pressable
                onPress={() => setSortMenuOpen(true)}
                accessibilityLabel="Sort favorites"
                style={[
                  styles.iconSquareBtn,
                  webNoOutline,
                  { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
                ]}
              >
                <ArrowUpDown size={19} color={tokens.primary} />
              </Pressable>
            </View>
          </StaggeredSection>

          {/* Favorite Questions List Card */}
          <StaggeredSection index={2}>
            <View
              style={[
                styles.elevatedCard,
                { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
              ]}
            >
              {/* Card Header */}
              <View style={[styles.listHeader, { borderBottomColor: subtleBorder }]}>
                <View style={styles.listHeaderLeft}>
                  <FileText size={18} color={tokens.primary} />
                  <Text style={[styles.listHeaderTitle, { color: tokens.textPrimary }]}>
                    Favorite Questions ({filteredFavorites.length})
                  </Text>
                </View>

                <View style={styles.listHeaderActions}>
                  <Pressable
                    onPress={toggleSelectAll}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: allFilteredSelected }}
                    accessibilityLabel="Select all favorite questions"
                    style={[
                      styles.selectPill,
                      webNoOutline,
                      { backgroundColor: inputBg, borderColor: subtleBorder },
                    ]}
                  >
                    <View
                      style={[
                        styles.checkboxSmall,
                        {
                          backgroundColor: allFilteredSelected ? tokens.primary : surfaceCardBg,
                          borderColor: allFilteredSelected ? tokens.primary : subtleBorder,
                        },
                      ]}
                    >
                      {allFilteredSelected ? <Check size={10} color="#FFFFFF" /> : null}
                    </View>
                    <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
                      Select
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      if (selectedIds.size === 0) {
                        showToast("Select at least one question", false);
                        return;
                      }
                      setPendingRemoveIds(Array.from(selectedIds));
                    }}
                    accessibilityLabel="Remove selected from favorites"
                    style={[
                      styles.removeBulkPill,
                      webNoOutline,
                      {
                        backgroundColor: tokens.pinkTintBg,
                        borderColor: tokens.pinkTintBg,
                      },
                    ]}
                  >
                    <Trash2 size={13} color={tokens.pinkTintText} />
                    <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.pinkTintText }}>
                      Remove
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* List Body or Empty State */}
              {pageItems.length === 0 ? (
                <View style={styles.emptyBox}>
                  <View style={[styles.emptyIconCircle, { backgroundColor: tokens.pinkTintBg }]}>
                    <Star size={24} color={tokens.pinkTintText} />
                  </View>
                  <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                    {favoriteItems.length === 0
                      ? "No favorite questions yet"
                      : "No favorite questions match"}
                  </Text>
                  <Text style={[styles.emptySub, { color: tokens.textMuted }]}>
                    {favoriteItems.length === 0
                      ? "Star any question in your Question Bank to keep quick access here."
                      : "Try clearing your filters or star questions from the Question Bank."}
                  </Text>
                  {hasActiveFilters ? (
                    <PrimaryButton label="Clear Filters" variant="secondary" onPress={resetFilters} />
                  ) : (
                    <PrimaryButton
                      label="Browse Question Bank"
                      onPress={() => router.push("/(driver)/teacher-question-bank" as Href)}
                    />
                  )}
                </View>
              ) : (
                <View>
                  {pageItems.map((q, idx) => {
                    const checked = selectedIds.has(q.id);
                    const tb = typeBadgeMeta(q.questionType);
                    const db = diffBadgeMeta(q.difficulty);

                    return (
                      <View
                        key={q.id}
                        style={[
                          styles.favRow,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: subtleBorder },
                        ]}
                      >
                        <Pressable
                          onPress={() => toggleRowSelect(q.id)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                          accessibilityLabel="Select question"
                          style={webNoOutline}
                        >
                          <View
                            style={[
                              styles.checkboxBox,
                              {
                                backgroundColor: checked ? tokens.primary : inputBg,
                                borderColor: checked ? tokens.primary : subtleBorder,
                              },
                            ]}
                          >
                            {checked ? <Check size={11} color="#FFFFFF" /> : null}
                          </View>
                        </Pressable>

                        <AnimatedScaleTile
                          onPress={() => void handleToggleStar(q)}
                          disabled={busyAction}
                          accessibilityLabel="Toggle favorite"
                          style={[
                            styles.starCircle,
                            {
                              backgroundColor: q.isFavorite ? tokens.pinkTintBg : inputBg,
                            },
                          ]}
                        >
                          <Star
                            size={17}
                            color={q.isFavorite ? tokens.pink : tokens.textMuted}
                            fill={q.isFavorite ? tokens.pink : "none"}
                          />
                        </AnimatedScaleTile>

                        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                          <Text
                            style={[styles.qPrompt, { color: tokens.textPrimary }]}
                            numberOfLines={3}
                          >
                            {q.prompt}
                          </Text>
                          <View style={styles.qMetaRow}>
                            <View style={styles.qMetaItem}>
                              <GraduationCap size={12} color={tokens.primary} />
                              <Text style={[styles.qMetaText, { color: tokens.textMuted }]}>
                                {shortClassName(q.className)}
                              </Text>
                            </View>
                            <Text style={{ color: tokens.textMuted, fontSize: 11 }}>•</Text>
                            <View style={styles.qMetaItem}>
                              <BookOpen size={12} color={tokens.primary} />
                              <Text style={[styles.qMetaText, { color: tokens.textMuted }]}>
                                {q.subjectName}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={styles.badgesCol}>
                          <View style={[styles.metaPill, { backgroundColor: tb.bg }]}>
                            {tb.icon}
                            <Text style={[styles.metaPillText, { color: tb.fg }]}>{tb.label}</Text>
                          </View>
                          <View style={[styles.metaPill, { backgroundColor: db.bg }]}>
                            <BarChart2 size={12} color={db.fg} />
                            <Text style={[styles.metaPillText, { color: db.fg }]}>
                              {q.difficulty}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.rowActionsCol}>
                          <Pressable
                            onPress={() =>
                              router.push(
                                `/(driver)/teacher-add-question?questionId=${encodeURIComponent(q.id)}` as Href,
                              )
                            }
                            accessibilityLabel="Edit question"
                            style={[
                              styles.actionCircle,
                              webNoOutline,
                              { backgroundColor: inputBg, borderColor: subtleBorder },
                            ]}
                          >
                            <Edit3 size={14} color={tokens.primary} />
                          </Pressable>

                          <Pressable
                            onPress={() => setPendingRemoveIds([q.id])}
                            accessibilityLabel="Remove from favorites"
                            style={[
                              styles.actionCircle,
                              webNoOutline,
                              {
                                backgroundColor: tokens.pinkTintBg,
                                borderColor: tokens.pinkTintBg,
                              },
                            ]}
                          >
                            <Trash2 size={14} color={tokens.pinkTintText} />
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Pagination Footer */}
              {filteredFavorites.length > 0 ? (
                <View style={[styles.paginationFooter, { borderTopColor: subtleBorder }]}>
                  <Text style={[styles.paginationSummary, { color: tokens.textMuted }]}>
                    Showing {(safePage - 1) * PER_PAGE + 1} –{" "}
                    {(safePage - 1) * PER_PAGE + pageItems.length} of {filteredFavorites.length}{" "}
                    questions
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

                    {pageNumbers.map((num, i) => {
                      const prevNum = pageNumbers[i - 1];
                      const showEllipsis = prevNum !== undefined && num - prevNum > 1;
                      const active = num === safePage;
                      return (
                        <React.Fragment key={`pg-${num}`}>
                          {showEllipsis ? (
                            <Text style={{ fontSize: 12, color: tokens.textMuted, paddingHorizontal: 2 }}>
                              ...
                            </Text>
                          ) : null}
                          <Pressable onPress={() => setPage(num)} style={webNoOutline}>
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
                        </React.Fragment>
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
      </ScreenScaffold>

      {/* Filter Modal */}
      <Modal
        visible={filterModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                Filter Favorite Questions
              </Text>
              <Pressable onPress={() => setFilterModalOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 12 }}>
              <View>
                <Text style={[styles.filterHeading, { color: tokens.textPrimary }]}>
                  Question Type
                </Text>
                <View style={styles.pillWrap}>
                  {[{ value: "all" as const, label: "All Types" }, ...QUESTION_TYPES].map((qt) => {
                    const active = typeFilter === qt.value;
                    return (
                      <Pressable
                        key={`ft-${qt.value}`}
                        onPress={() => {
                          setTypeFilter(qt.value);
                          setPage(1);
                        }}
                        style={[
                          styles.choicePill,
                          webNoOutline,
                          {
                            backgroundColor: active ? tokens.primary : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: "600",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {qt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text style={[styles.filterHeading, { color: tokens.textPrimary }]}>Difficulty</Text>
                <View style={styles.pillWrap}>
                  {(["all", ...DIFFICULTIES] as const).map((d) => {
                    const active = difficultyFilter === d;
                    return (
                      <Pressable
                        key={`fd-${d}`}
                        onPress={() => {
                          setDifficultyFilter(d);
                          setPage(1);
                        }}
                        style={[
                          styles.choicePill,
                          webNoOutline,
                          {
                            backgroundColor: active ? tokens.primary : inputBg,
                            borderColor: active ? tokens.primary : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: "600",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {d === "all" ? "All Levels" : d}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {availableClasses.length > 0 ? (
                <View>
                  <Text style={[styles.filterHeading, { color: tokens.textPrimary }]}>Class</Text>
                  <View style={styles.pillWrap}>
                    {["all", ...availableClasses].map((cls) => {
                      const active = classFilter === cls;
                      return (
                        <Pressable
                          key={`fc-${cls}`}
                          onPress={() => {
                            setClassFilter(cls);
                            setPage(1);
                          }}
                          style={[
                            styles.choicePill,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {cls === "all" ? "All Classes" : cls}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {availableSubjects.length > 0 ? (
                <View>
                  <Text style={[styles.filterHeading, { color: tokens.textPrimary }]}>Subject</Text>
                  <View style={styles.pillWrap}>
                    {["all", ...availableSubjects].map((sub) => {
                      const active = subjectFilter === sub;
                      return (
                        <Pressable
                          key={`fs-${sub}`}
                          onPress={() => {
                            setSubjectFilter(sub);
                            setPage(1);
                          }}
                          style={[
                            styles.choicePill,
                            webNoOutline,
                            {
                              backgroundColor: active ? tokens.lavenderBg : inputBg,
                              borderColor: active ? tokens.primary : subtleBorder,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: "600",
                              color: active ? tokens.primary : tokens.textPrimary,
                            }}
                          >
                            {sub === "all" ? "All Subjects" : sub}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.modalBtnRow}>
              <PrimaryButton
                label="Reset"
                variant="secondary"
                onPress={() => {
                  resetFilters();
                  setFilterModalOpen(false);
                }}
              />
              <PrimaryButton label="Apply" onPress={() => setFilterModalOpen(false)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Sort Menu Modal */}
      <Modal
        visible={sortMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSortMenuOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxWidth: 320 },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>Sort Favorites</Text>
              <Pressable onPress={() => setSortMenuOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            {(
              [
                { id: "newest", label: "Newest" },
                { id: "oldest", label: "Oldest" },
                { id: "az", label: "A – Z" },
                { id: "za", label: "Z – A" },
              ] as const
            ).map((opt) => {
              const active = sortBy === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    setSortBy(opt.id);
                    setSortMenuOpen(false);
                    setPage(1);
                    showToast(`Sorted by ${opt.label}`);
                  }}
                  style={[
                    styles.sortRow,
                    webNoOutline,
                    {
                      backgroundColor: active ? tokens.lavenderBg : inputBg,
                      borderColor: active ? tokens.primary : subtleBorder,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "600",
                      color: active ? tokens.primary : tokens.textPrimary,
                    }}
                  >
                    {opt.label}
                  </Text>
                  {active ? <Check size={16} color={tokens.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* Remove from Favorites Confirmation Modal */}
      <Modal
        visible={pendingRemoveIds !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingRemoveIds(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: surfaceCardBg, borderColor: subtleBorder, maxWidth: 360 },
            ]}
          >
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              Remove from Favorites?
            </Text>
            <Text style={{ fontSize: 13, color: tokens.textMuted, lineHeight: 19 }}>
              {pendingRemoveIds && pendingRemoveIds.length > 1
                ? `These ${pendingRemoveIds.length} questions will remain in your Question Bank.`
                : "These questions will remain in your Question Bank."}
            </Text>
            <View style={styles.modalBtnGrid}>
              <Pressable
                onPress={() => setPendingRemoveIds(null)}
                style={[
                  styles.dialogBtn,
                  webNoOutline,
                  { backgroundColor: inputBg, borderColor: subtleBorder },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmRemove()}
                disabled={busyAction}
                style={[
                  styles.dialogBtn,
                  webNoOutline,
                  {
                    backgroundColor: tokens.pinkTintBg,
                    borderColor: tokens.pinkTintBg,
                    opacity: busyAction ? 0.65 : 1,
                  },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.pinkTintText }}>
                  {busyAction ? "Removing..." : "Remove"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Toast */}
      {toast ? (
        <View
          style={[
            styles.toastBar,
            { backgroundColor: toast.ok ? tokens.textPrimary : tokens.pinkTintText },
          ]}
        >
          <Text style={[styles.toastText, { color: surfaceCardBg }]}>{toast.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bannerCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  bannerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
  },
  bannerGradIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  bannerTitle: {
    fontSize: 17,
    fontWeight: "800",
    lineHeight: 21,
  },
  bannerSub: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },
  bannerRightIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  searchWrap: {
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
    fontWeight: "500",
  },
  iconSquareBtn: {
    width: 42,
    height: 42,
    borderRadius: RADII.card,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  elevatedCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 14,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  listHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  listHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  listHeaderTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  listHeaderActions: {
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
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  removeBulkPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  checkboxSmall: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxBox: {
    width: 17,
    height: 17,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  favRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 12,
  },
  starCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  qPrompt: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  qMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 5,
  },
  qMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  qMetaText: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  badgesCol: {
    alignItems: "flex-end",
    gap: 4,
  },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  rowActionsCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  actionCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
    gap: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  emptySub: {
    fontSize: 12,
    textAlign: "center",
    maxWidth: 260,
    marginBottom: 6,
  },
  paginationFooter: {
    marginTop: 6,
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
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  pageNumActive: {
    minWidth: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  pageNumActiveText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  pageNumText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalSheet: {
    width: "100%",
    maxWidth: 420,
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  modalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  filterHeading: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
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
  modalBtnRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  modalBtnGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  dialogBtn: {
    flex: 1,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  toastBar: {
    position: "absolute",
    bottom: 84,
    alignSelf: "center",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  toastText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
});
