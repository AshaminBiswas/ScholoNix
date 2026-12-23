import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
  ArrowUpDown,
  BookOpen,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  FolderOpen,
  GraduationCap,
  Info,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  SlidersHorizontal,
  User,
  UserSearch,
  Users,
  Wrench,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type ResolvedThemeMode,
  type StaffAvailabilityStatus,
  type StaffDirectoryCategoryFilter,
  type StaffDirectoryMemberDTO,
  type StaffDirectorySort,
  type StaffDirectoryWorkspaceDTO,
} from "@scholonix/mobile-shared";

export interface TeacherStaffDirectoryFilters {
  search: string;
  category: StaffDirectoryCategoryFilter;
  department: string;
  designation: string;
  empStatus: "all" | "Active" | "On Leave" | "Inactive";
  empType: "all" | "Full Time" | "Part Time" | "Contract" | "Temporary";
  gender: "all" | "Male" | "Female" | "Other";
  sort: StaffDirectorySort;
  page: number;
}

export interface TeacherStaffDirectoryViewProps {
  mode: ResolvedThemeMode;
  workspace: StaffDirectoryWorkspaceDTO | null;
  loading: boolean;
  refreshing: boolean;
  errorMessage: string | null;
  filters: TeacherStaffDirectoryFilters;
  onChangeFilters: (patch: Partial<TeacherStaffDirectoryFilters>) => void;
  onResetFilters: () => void;
  onRefresh: () => void;
  onMessageStaff: (member: StaffDirectoryMemberDTO) => void;
  resolveAssetUrl: (url: string) => string;
}

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];

const SORT_OPTIONS: Array<{ value: StaffDirectorySort; label: string }> = [
  { value: "name-asc", label: "Sort: A – Z" },
  { value: "name-desc", label: "Sort: Z – A" },
  { value: "joined-desc", label: "Recently Joined" },
  { value: "joined-asc", label: "Oldest Joined" },
  { value: "designation", label: "Designation" },
  { value: "department", label: "Department" },
];

const EMP_STATUS_OPTIONS: Array<"all" | "Active" | "On Leave" | "Inactive"> = [
  "all",
  "Active",
  "On Leave",
  "Inactive",
];

const EMP_TYPE_OPTIONS: Array<"all" | "Full Time" | "Part Time" | "Contract" | "Temporary"> = [
  "all",
  "Full Time",
  "Part Time",
  "Contract",
  "Temporary",
];

const GENDER_OPTIONS: Array<"all" | "Male" | "Female" | "Other"> = [
  "all",
  "Male",
  "Female",
  "Other",
];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function availabilityDotColor(status: StaffAvailabilityStatus, isDark: boolean): string {
  switch (status) {
    case "Online":
      return isDark ? "#34D399" : "#15803D";
    case "Busy":
      return isDark ? "#FBBF24" : "#B45309";
    case "On Leave":
      return "#DB2777";
    case "Do Not Disturb":
      return "#BE185D";
    default:
      return isDark ? "#94A3B8" : "#64748B";
  }
}

export function TeacherStaffDirectoryView({
  mode,
  workspace,
  loading,
  refreshing,
  errorMessage,
  filters,
  onChangeFilters,
  onResetFilters,
  onRefresh,
  onMessageStaff,
  resolveAssetUrl,
}: TeacherStaffDirectoryViewProps) {
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";

  const [searchDraft, setSearchDraft] = useState(filters.search);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState(filters);
  const [selectedMember, setSelectedMember] = useState<StaffDirectoryMemberDTO | null>(null);

  useEffect(() => {
    setSearchDraft(filters.search);
  }, [filters.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchDraft !== filters.search) {
        onChangeFilters({ search: searchDraft, page: 1 });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [filters.search, onChangeFilters, searchDraft]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.department !== "all") count += 1;
    if (filters.designation !== "all") count += 1;
    if (filters.empStatus !== "all") count += 1;
    if (filters.empType !== "all") count += 1;
    if (filters.gender !== "all") count += 1;
    return count;
  }, [filters]);

  const counts = workspace?.categoryCounts ?? {
    all: 0,
    Teachers: 0,
    Academic: 0,
    Administrative: 0,
    "Support Staff": 0,
  };

  const categoryCards: Array<{
    key: StaffDirectoryCategoryFilter;
    label: string;
    count: number;
    icon: (color: string) => React.ReactNode;
    accentColor: string;
  }> = [
    {
      key: "all",
      label: t("staffDirectory.allStaff", "All Staff"),
      count: counts.all,
      accentColor: tokens.primary,
      icon: (c) => <Users size={18} color={c} />,
    },
    {
      key: "Teachers",
      label: t("staffDirectory.teachers", "Teachers"),
      count: counts.Teachers,
      accentColor: tokens.primary,
      icon: (c) => <GraduationCap size={18} color={c} />,
    },
    {
      key: "Academic",
      label: t("staffDirectory.academic", "Academic"),
      count: counts.Academic,
      accentColor: tokens.electricBlue,
      icon: (c) => <BookOpen size={18} color={c} />,
    },
    {
      key: "Administrative",
      label: t("staffDirectory.admin", "Admin"),
      count: counts.Administrative,
      accentColor: tokens.blueTintText,
      icon: (c) => <Briefcase size={18} color={c} />,
    },
    {
      key: "Support Staff",
      label: t("staffDirectory.support", "Support"),
      count: counts["Support Staff"],
      accentColor: tokens.warning,
      icon: (c) => <Wrench size={18} color={c} />,
    },
  ];

  const badgePaletteFor = (designationKey: string): { bg: string; fg: string } => {
    switch (designationKey) {
      case "Principal":
      case "Librarian":
      case "Coordinator":
        return { bg: tokens.lavenderBg, fg: tokens.lavenderText };
      case "Vice Principal":
      case "PGT":
      case "Administrator":
        return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
      case "TGT":
      case "Accountant":
        return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
      case "PRT":
      case "Support Staff":
      default:
        return { bg: tokens.successTintBg, fg: tokens.successTintText };
    }
  };

  const openTel = (phone: string) => {
    const cleaned = phone.replace(/[^\d+]/g, "");
    if (!cleaned) return;
    void Linking.openURL(`tel:${cleaned}`).catch(() => undefined);
  };

  const openMail = (email: string) => {
    if (!email.trim()) return;
    void Linking.openURL(`mailto:${email.trim()}`).catch(() => undefined);
  };

  const openDoc = (url: string) => {
    const full = resolveAssetUrl(url);
    void Linking.openURL(full).catch(() => undefined);
  };

  const currentSortLabel =
    SORT_OPTIONS.find((s) => s.value === filters.sort)?.label ?? "Sort: A – Z";

  const pagination = workspace?.pagination ?? { page: 1, pageSize: 5, total: 0, totalPages: 1 };
  const items = workspace?.items ?? [];
  const startIdx = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
  const endIdx = Math.min(pagination.page * pagination.pageSize, pagination.total);

  const activeChips: Array<{ key: keyof TeacherStaffDirectoryFilters; label: string }> = [];
  if (filters.department !== "all") {
    activeChips.push({ key: "department", label: `Dept: ${filters.department}` });
  }
  if (filters.designation !== "all") {
    activeChips.push({ key: "designation", label: `Role: ${filters.designation}` });
  }
  if (filters.empStatus !== "all") {
    activeChips.push({ key: "empStatus", label: `Status: ${filters.empStatus}` });
  }
  if (filters.empType !== "all") {
    activeChips.push({ key: "empType", label: `Type: ${filters.empType}` });
  }
  if (filters.gender !== "all") {
    activeChips.push({ key: "gender", label: `Gender: ${filters.gender}` });
  }

  return (
    <LinearGradient colors={tokens.canvasGradient} style={styles.container}>
      {/* Cosmic Header — Parent App Exact, NO back button, NO theme toggle, NO negative margin overlap */}
      <LinearGradient
        colors={tokens.headerGradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.hero}
      >
        <Svg
          viewBox="0 0 390 120"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Defs>
            <SvgLinearGradient id="staffDirWave" x1="0%" y1="100%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#00D9FF" stopOpacity={0.65} />
              <Stop offset="50%" stopColor="#E83CFF" stopOpacity={0.8} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.8} />
            </SvgLinearGradient>
          </Defs>
          <Path
            d="M0 102 C 110 96, 195 62, 265 44 C 315 32, 355 34, 390 48 L 390 120 L 0 120 Z"
            fill="#6815F5"
            fillOpacity={0.22}
          />
          <Path
            d="M0 102 C 110 96, 195 62, 265 44 C 315 32, 355 34, 390 48"
            fill="none"
            stroke="url(#staffDirWave)"
            strokeWidth={1.6}
          />
        </Svg>

        <SafeAreaView edges={["top"]}>
          <View style={styles.heroRow}>
            <View style={styles.heroIconBox}>
              <Users size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.heroTitle}>
                {t("staffDirectory.title", "Staff Directory")}
              </Text>
              <Text numberOfLines={1} style={styles.heroSub}>
                {t("staffDirectory.subtitle", "View and connect with school staff")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh Staff Directory"
              onPress={onRefresh}
              style={({ pressed }) => [
                styles.heroActionBtn,
                webNoOutline,
                { opacity: pressed ? 0.78 : 1 },
              ]}
            >
              <RefreshCw size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={tokens.primary}
            colors={[tokens.primary]}
          />
        }
      >
        {/* Search Bar + Advanced Filter Button */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Search size={18} color={tokens.textMuted} />
            <TextInput
              value={searchDraft}
              onChangeText={setSearchDraft}
              placeholder={t(
                "staffDirectory.searchPlaceholder",
                "Search staff by name, designation or department...",
              )}
              placeholderTextColor={tokens.textMuted}
              style={[styles.searchInput, { color: tokens.textPrimary }]}
            />
            {searchDraft.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => {
                  setSearchDraft("");
                  onChangeFilters({ search: "", page: 1 });
                }}
                style={[styles.clearBtn, { backgroundColor: tokens.lavenderBg }]}
              >
                <X size={13} color={tokens.primary} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Advanced Filters"
            onPress={() => {
              setDraftFilters(filters);
              setFilterSheetOpen(true);
            }}
            style={webNoOutline}
          >
            <LinearGradient
              colors={ACTIVE_GRADIENT}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.filterTriggerBtn}
            >
              <SlidersHorizontal size={19} color="#FFFFFF" />
              {activeFilterCount > 0 ? (
                <View style={[styles.filterBadge, { backgroundColor: tokens.pinkTintBg }]}>
                  <Text style={[styles.filterBadgeText, { color: tokens.pinkTintText }]}>
                    {activeFilterCount}
                  </Text>
                </View>
              ) : null}
            </LinearGradient>
          </Pressable>
        </View>

        {/* 5 Category Summary Cards */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={styles.catRow}
        >
          {categoryCards.map((cat) => {
            const active = filters.category === cat.key;
            if (active) {
              return (
                <Pressable
                  key={cat.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: true }}
                  onPress={() => onChangeFilters({ category: cat.key, page: 1 })}
                  style={webNoOutline}
                >
                  <LinearGradient
                    colors={ACTIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.catCardActive}
                  >
                    {cat.icon("#FFFFFF")}
                    <Text style={styles.catLabelActive} numberOfLines={1}>
                      {cat.label}
                    </Text>
                    <Text style={styles.catCountActive}>{cat.count}</Text>
                  </LinearGradient>
                </Pressable>
              );
            }
            return (
              <Pressable
                key={cat.key}
                accessibilityRole="button"
                accessibilityState={{ selected: false }}
                onPress={() => onChangeFilters({ category: cat.key, page: 1 })}
                style={[
                  styles.catCard,
                  webNoOutline,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                {cat.icon(cat.accentColor)}
                <Text
                  style={[styles.catLabel, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {cat.label}
                </Text>
                <Text style={[styles.catCount, { color: tokens.textPrimary }]}>
                  {cat.count}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Error Banner */}
        {errorMessage ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintText },
            ]}
          >
            <Text style={[styles.errorText, { color: tokens.pinkTintText }]} numberOfLines={2}>
              {errorMessage}
            </Text>
            <Pressable
              onPress={onRefresh}
              style={[styles.retryBtn, { backgroundColor: tokens.surfaceElevated }]}
            >
              <Text style={[styles.retryBtnText, { color: tokens.pinkTintText }]}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Staff List Container */}
        <View
          style={[
            styles.listCard,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.listHeader}>
            <View style={styles.listHeaderLeft}>
              <Users size={19} color={tokens.primary} />
              <Text style={[styles.listTitle, { color: tokens.textPrimary }]}>
                {t("staffDirectory.staffList", "Staff List")}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => setSortSheetOpen(true)}
              style={[
                styles.sortBtn,
                webNoOutline,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <ArrowUpDown size={13} color={tokens.primary} />
              <Text style={[styles.sortText, { color: tokens.primary }]} numberOfLines={1}>
                {currentSortLabel}
              </Text>
            </Pressable>
          </View>

          {/* Active Advanced Filter Chips */}
          {activeChips.length > 0 ? (
            <View style={styles.chipsRow}>
              {activeChips.map((chip) => (
                <Pressable
                  key={chip.key}
                  onPress={() => onChangeFilters({ [chip.key]: "all", page: 1 })}
                  style={[styles.filterChip, { backgroundColor: tokens.lavenderBg }]}
                >
                  <Text style={[styles.filterChipText, { color: tokens.primary }]}>
                    {chip.label}
                  </Text>
                  <X size={12} color={tokens.primary} />
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Loading Skeleton */}
          {loading && !workspace ? (
            <View style={{ gap: 10, paddingVertical: 8 }}>
              <ActivityIndicator size="small" color={tokens.primary} />
              {[0, 1, 2].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.skeletonRow,
                    {
                      backgroundColor: isDark ? "#1B1F42" : "#F1F5F9",
                      borderColor: tokens.surfaceBorder,
                    },
                  ]}
                />
              ))}
            </View>
          ) : items.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                {
                  backgroundColor: isDark ? "#181C42" : "#F8FAFC",
                  borderColor: tokens.surfaceBorder,
                },
              ]}
            >
              <View style={[styles.emptyIconBox, { backgroundColor: tokens.lavenderBg }]}>
                <UserSearch size={22} color={tokens.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                {t("staffDirectory.noStaffFound", "No staff members found.")}
              </Text>
              <Text style={[styles.emptySub, { color: tokens.textMuted }]}>
                {t(
                  "staffDirectory.noStaffHint",
                  "Try a different search term or reset active filters.",
                )}
              </Text>
              <Pressable onPress={onResetFilters} style={webNoOutline}>
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.emptyResetBtn}
                >
                  <Text style={styles.emptyResetText}>
                    {t("staffDirectory.resetFilters", "Reset Filters")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {items.map((member) => {
                const badge = badgePaletteFor(member.designationKey);
                const dotColor = availabilityDotColor(member.availability, isDark);
                const avatarUri = member.avatarUrl ? resolveAssetUrl(member.avatarUrl) : null;

                return (
                  <Pressable
                    key={member.id}
                    accessibilityRole="button"
                    onPress={() => setSelectedMember(member)}
                    style={({ pressed }) => [
                      styles.memberCard,
                      webNoOutline,
                      {
                        backgroundColor: isDark ? "#181C42" : "#FFFFFF",
                        borderColor: tokens.surfaceBorder,
                        opacity: pressed ? 0.88 : 1,
                      },
                    ]}
                  >
                    <View style={styles.avatarWrap}>
                      {avatarUri ? (
                        <Image
                          source={{ uri: avatarUri }}
                          accessibilityLabel={member.name}
                          style={[styles.avatarImg, { borderColor: tokens.surfaceBorder }]}
                        />
                      ) : (
                        <View
                          style={[
                            styles.avatarFallback,
                            { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
                          ]}
                        >
                          <Text style={[styles.avatarInitials, { color: tokens.primary }]}>
                            {member.initials}
                          </Text>
                        </View>
                      )}
                      <View
                        style={[
                          styles.statusDot,
                          {
                            backgroundColor: dotColor,
                            borderColor: isDark ? "#181C42" : "#FFFFFF",
                          },
                        ]}
                      />
                    </View>

                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <View style={styles.nameRow}>
                        <Text
                          style={[styles.memberName, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {member.name}
                        </Text>
                        <View style={[styles.desigPill, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.desigText, { color: badge.fg }]} numberOfLines={1}>
                            {member.designation}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.metaRow}>
                        <Building2 size={12} color={tokens.textMuted} />
                        <Text
                          style={[styles.metaText, { color: tokens.textMuted }]}
                          numberOfLines={1}
                        >
                          {member.department}
                        </Text>
                      </View>

                      <View style={styles.contactRow}>
                        {member.email ? (
                          <View style={styles.metaRow}>
                            <Mail size={12} color={tokens.textMuted} />
                            <Text
                              style={[styles.metaText, { color: tokens.textMuted }]}
                              numberOfLines={1}
                            >
                              {member.email}
                            </Text>
                          </View>
                        ) : null}
                        {member.phone ? (
                          <View style={styles.metaRow}>
                            <Phone size={12} color={tokens.textMuted} />
                            <Text
                              style={[styles.metaText, { color: tokens.textMuted }]}
                              numberOfLines={1}
                            >
                              {member.phone}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>

                    <View style={styles.quickActions}>
                      {member.phone ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Call ${member.name}`}
                          onPress={() => openTel(member.phone)}
                          style={[styles.actionCircle, { backgroundColor: tokens.successTintBg }]}
                        >
                          <Phone size={14} color={tokens.successTintText} />
                        </Pressable>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Message ${member.name}`}
                        onPress={() => onMessageStaff(member)}
                        style={[styles.actionCircle, { backgroundColor: tokens.blueTintBg }]}
                      >
                        <MessageSquare size={14} color={tokens.blueTintText} />
                      </Pressable>
                      <ChevronRight size={16} color={tokens.textMuted} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Pagination Bar */}
          {pagination.total > 0 ? (
            <View style={styles.paginationBar}>
              <Text style={[styles.paginationSummary, { color: tokens.textMuted }]}>
                Showing {startIdx} – {endIdx} of {pagination.total}
              </Text>
              <View style={styles.paginationControls}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous page"
                  disabled={pagination.page <= 1}
                  onPress={() => onChangeFilters({ page: Math.max(1, pagination.page - 1) })}
                  style={[
                    styles.pageBtn,
                    {
                      backgroundColor: isDark ? "#181C42" : "#F8FAFC",
                      borderColor: tokens.surfaceBorder,
                      opacity: pagination.page <= 1 ? 0.4 : 1,
                    },
                  ]}
                >
                  <ChevronLeft size={15} color={tokens.textPrimary} />
                </Pressable>
                <View style={[styles.pageActivePill, { backgroundColor: tokens.primary }]}>
                  <Text style={styles.pageActiveText}>
                    {pagination.page} / {pagination.totalPages}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next page"
                  disabled={pagination.page >= pagination.totalPages}
                  onPress={() =>
                    onChangeFilters({
                      page: Math.min(pagination.totalPages, pagination.page + 1),
                    })
                  }
                  style={[
                    styles.pageBtn,
                    {
                      backgroundColor: isDark ? "#181C42" : "#F8FAFC",
                      borderColor: tokens.surfaceBorder,
                      opacity: pagination.page >= pagination.totalPages ? 0.4 : 1,
                    },
                  ]}
                >
                  <ChevronRight size={15} color={tokens.textPrimary} />
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        {/* Read-Only Notice */}
        <View
          style={[
            styles.readOnlyCard,
            { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Info size={16} color={tokens.primary} />
          <Text style={[styles.readOnlyText, { color: tokens.lavenderText }]}>
            {t(
              "staffDirectory.readOnlyHint",
              "Staff profiles are managed by School Admin / Principal (read-only for teachers).",
            )}
          </Text>
        </View>
      </ScrollView>

      {/* Sort Selector Modal */}
      <Modal
        visible={sortSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSortSheetOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>Sort Staff</Text>
              <Pressable onPress={() => setSortSheetOpen(false)} accessibilityLabel="Close">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            {SORT_OPTIONS.map((opt) => {
              const active = filters.sort === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    onChangeFilters({ sort: opt.value, page: 1 });
                    setSortSheetOpen(false);
                  }}
                  style={[
                    styles.sortOptionRow,
                    {
                      backgroundColor: active ? tokens.lavenderBg : "transparent",
                      borderColor: tokens.surfaceBorder,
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
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* Advanced Filter Bottom Sheet */}
      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.sheetCardLarge,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.listHeaderLeft}>
                <View style={[styles.filterIconBox, { backgroundColor: tokens.lavenderBg }]}>
                  <SlidersHorizontal size={17} color={tokens.primary} />
                </View>
                <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>
                  {t("staffDirectory.filterTitle", "Filter Staff")}
                </Text>
              </View>
              <Pressable onPress={() => setFilterSheetOpen(false)} accessibilityLabel="Close">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 14 }}>
              <ChipGroup
                label="Department"
                options={["all", ...(workspace?.filterOptions.departments ?? [])]}
                value={draftFilters.department}
                onSelect={(val) => setDraftFilters((d) => ({ ...d, department: val }))}
                tokens={tokens}
              />
              <ChipGroup
                label="Designation"
                options={["all", ...(workspace?.filterOptions.designations ?? [])]}
                value={draftFilters.designation}
                onSelect={(val) => setDraftFilters((d) => ({ ...d, designation: val }))}
                tokens={tokens}
              />
              <ChipGroup
                label="Employment Status"
                options={EMP_STATUS_OPTIONS}
                value={draftFilters.empStatus}
                onSelect={(val) =>
                  setDraftFilters((d) => ({
                    ...d,
                    empStatus: val as TeacherStaffDirectoryFilters["empStatus"],
                  }))
                }
                tokens={tokens}
              />
              <ChipGroup
                label="Employment Type"
                options={EMP_TYPE_OPTIONS}
                value={draftFilters.empType}
                onSelect={(val) =>
                  setDraftFilters((d) => ({
                    ...d,
                    empType: val as TeacherStaffDirectoryFilters["empType"],
                  }))
                }
                tokens={tokens}
              />
              <ChipGroup
                label="Gender"
                options={GENDER_OPTIONS}
                value={draftFilters.gender}
                onSelect={(val) =>
                  setDraftFilters((d) => ({
                    ...d,
                    gender: val as TeacherStaffDirectoryFilters["gender"],
                  }))
                }
                tokens={tokens}
              />
            </ScrollView>

            <View style={styles.sheetFooter}>
              <Pressable
                onPress={() => {
                  setFilterSheetOpen(false);
                  onResetFilters();
                }}
                style={[
                  styles.sheetSecondaryBtn,
                  { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={[styles.sheetSecondaryText, { color: tokens.primary }]}>
                  {t("staffDirectory.resetFilters", "Reset Filters")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  onChangeFilters({
                    department: draftFilters.department,
                    designation: draftFilters.designation,
                    empStatus: draftFilters.empStatus,
                    empType: draftFilters.empType,
                    gender: draftFilters.gender,
                    page: 1,
                  });
                  setFilterSheetOpen(false);
                }}
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.sheetPrimaryBtn}
                >
                  <Text style={styles.sheetPrimaryText}>
                    {t("staffDirectory.applyFilters", "Apply Filters")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Staff Profile Details Modal */}
      <Modal
        visible={Boolean(selectedMember)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedMember(null)}
      >
        {selectedMember ? (
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.profileSheet,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <LinearGradient
                colors={tokens.headerGradient}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={styles.profileHeader}
              >
                <View style={styles.profileTopRow}>
                  <View style={styles.empIdPill}>
                    <Text style={styles.empIdText}>{selectedMember.employeeCode}</Text>
                  </View>
                  <Text style={styles.profileTopTitle}>
                    {t("staffDirectory.profileTitle", "Staff Profile")}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                    onPress={() => setSelectedMember(null)}
                    style={styles.heroActionBtn}
                  >
                    <X size={20} color="#FFFFFF" />
                  </Pressable>
                </View>

                <View style={styles.profileIdentityRow}>
                  <View style={styles.profileAvatarWrap}>
                    {selectedMember.avatarUrl ? (
                      <Image
                        source={{ uri: resolveAssetUrl(selectedMember.avatarUrl) }}
                        accessibilityLabel={selectedMember.name}
                        style={styles.profileAvatarImg}
                      />
                    ) : (
                      <View style={styles.profileAvatarFallback}>
                        <Text style={styles.profileAvatarInitials}>
                          {selectedMember.initials}
                        </Text>
                      </View>
                    )}
                    <View
                      style={[
                        styles.statusDotLarge,
                        {
                          backgroundColor: availabilityDotColor(
                            selectedMember.availability,
                            isDark,
                          ),
                        },
                      ]}
                    />
                  </View>

                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.profileName}>{selectedMember.name}</Text>
                    <Text style={styles.profileSub}>
                      {selectedMember.designation} • {selectedMember.department}
                    </Text>
                    <View style={styles.profileStatusRow}>
                      <View
                        style={[
                          styles.profileStatusBadge,
                          { backgroundColor: tokens.successTintBg },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "700",
                            color: tokens.successTintText,
                          }}
                        >
                          {selectedMember.empStatus}
                        </Text>
                      </View>
                      <View style={styles.profileAvailBadge}>
                        <Text style={styles.empIdText}>{selectedMember.availability}</Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Quick Contact Actions */}
                <View style={styles.profileActionsGrid}>
                  <Pressable
                    disabled={!selectedMember.phone}
                    onPress={() => openTel(selectedMember.phone)}
                    style={[styles.profileQuickBtn, { opacity: selectedMember.phone ? 1 : 0.5 }]}
                  >
                    <Phone size={15} color="#047857" />
                    <Text style={[styles.profileQuickText, { color: "#047857" }]}>Call</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const m = selectedMember;
                      setSelectedMember(null);
                      onMessageStaff(m);
                    }}
                    style={styles.profileQuickBtn}
                  >
                    <MessageSquare size={15} color="#1535D9" />
                    <Text style={[styles.profileQuickText, { color: "#1535D9" }]}>Message</Text>
                  </Pressable>
                  <Pressable
                    disabled={!selectedMember.email}
                    onPress={() => openMail(selectedMember.email)}
                    style={[styles.profileQuickBtn, { opacity: selectedMember.email ? 1 : 0.5 }]}
                  >
                    <Mail size={15} color="#6815F5" />
                    <Text style={[styles.profileQuickText, { color: "#6815F5" }]}>Email</Text>
                  </Pressable>
                </View>
              </LinearGradient>

              <ScrollView contentContainerStyle={styles.profileBody}>
                {/* A. Personal Information */}
                <InfoSection
                  icon={<User size={16} color={tokens.primary} />}
                  title={t("staffDirectory.personalInfo", "Personal Information")}
                  tokens={tokens}
                  rows={[
                    ["Full Name", selectedMember.name],
                    ["Employee ID", selectedMember.employeeCode],
                    ["Gender", selectedMember.gender],
                    ["Official Email", selectedMember.email || "—"],
                    ["Mobile Number", selectedMember.phone || "—"],
                  ]}
                />

                {/* B. Professional Information */}
                <InfoSection
                  icon={<Briefcase size={16} color={tokens.primary} />}
                  title={t("staffDirectory.professionalInfo", "Professional Information")}
                  tokens={tokens}
                  rows={[
                    ["Designation", selectedMember.designation],
                    ["Department", selectedMember.department],
                    ["Employment Type", selectedMember.empType],
                    ["Date of Joining", selectedMember.joiningLabel],
                    ["Qualification", selectedMember.qualification],
                    ["Experience", selectedMember.experienceLabel],
                  ]}
                />

                {/* C. Academic / Role Information */}
                <InfoSection
                  icon={<GraduationCap size={16} color={tokens.primary} />}
                  title={
                    selectedMember.subjects.length > 0
                      ? t("staffDirectory.academicInfo", "Academic Information")
                      : t("staffDirectory.departmentRole", "Department & Role")
                  }
                  tokens={tokens}
                  rows={
                    selectedMember.subjects.length > 0
                      ? [
                          ["Assigned Subjects", selectedMember.subjects.join(", ")],
                          ["Classes & Sections", selectedMember.classes.join(", ") || "—"],
                          ["Responsibilities", selectedMember.responsibilities],
                        ]
                      : [
                          ["Work Location", selectedMember.workLocation],
                          ["Responsibilities", selectedMember.responsibilities],
                        ]
                  }
                />

                {/* D. Contact Information */}
                <InfoSection
                  icon={<Phone size={16} color={tokens.primary} />}
                  title={t("staffDirectory.contactInfo", "Contact Information")}
                  tokens={tokens}
                  rows={[
                    ["Work Phone", selectedMember.phone || "—"],
                    ["Extension", selectedMember.extension === "—" ? "—" : `Ext. ${selectedMember.extension}`],
                  ]}
                />

                {/* E. Authorized Documents */}
                <View
                  style={[
                    styles.infoCard,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.listHeaderLeft}>
                    <FolderOpen size={16} color={tokens.primary} />
                    <Text style={[styles.infoCardTitle, { color: tokens.textPrimary }]}>
                      {t("staffDirectory.authorizedDocs", "Authorized Documents")}
                    </Text>
                  </View>
                  {selectedMember.documents.length === 0 ? (
                    <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                      {t("staffDirectory.noDocs", "No authorized documents shared yet.")}
                    </Text>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {selectedMember.documents.map((doc) => (
                        <Pressable
                          key={doc.id}
                          onPress={() => openDoc(doc.previewUrl)}
                          style={[
                            styles.docRow,
                            {
                              backgroundColor: isDark ? "#181C42" : "#F8FAFC",
                              borderColor: tokens.surfaceBorder,
                            },
                          ]}
                        >
                          <View style={styles.docLeft}>
                            <FileText size={16} color={tokens.primary} />
                            <Text
                              style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}
                              numberOfLines={1}
                            >
                              {doc.fileName}
                            </Text>
                          </View>
                          <Eye size={16} color={tokens.textMuted} />
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              </ScrollView>
            </View>
          </View>
        ) : null}
      </Modal>
    </LinearGradient>
  );
}

function ChipGroup({
  label,
  options,
  value,
  onSelect,
  tokens,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onSelect: (next: string) => void;
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {options.map((opt) => {
          const active = opt === value;
          return (
            <Pressable
              key={opt}
              onPress={() => onSelect(opt)}
              style={[
                styles.sheetChip,
                {
                  backgroundColor: active ? tokens.primary : tokens.lavenderBg,
                  borderColor: active ? tokens.primary : tokens.surfaceBorder,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? "#FFFFFF" : tokens.textPrimary,
                }}
              >
                {opt === "all" ? "All" : opt}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function InfoSection({
  icon,
  title,
  rows,
  tokens,
}: {
  icon: React.ReactNode;
  title: string;
  rows: Array<[string, string]>;
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
}) {
  const isDark = tokens.mode === "dark";
  return (
    <View
      style={[
        styles.infoCard,
        { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
      ]}
    >
      <View style={styles.listHeaderLeft}>
        {icon}
        <Text style={[styles.infoCardTitle, { color: tokens.textPrimary }]}>{title}</Text>
      </View>
      <View style={styles.infoGrid}>
        {rows.map(([k, v]) => (
          <View
            key={k}
            style={[
              styles.kvBox,
              {
                backgroundColor: isDark ? "#181C42" : "#F8FAFC",
                borderColor: tokens.surfaceBorder,
              },
            ]}
          >
            <Text style={{ fontSize: 11, color: tokens.textMuted }}>{k}</Text>
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary, marginTop: 2 }}>
              {v}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: {
    position: "relative",
    zIndex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "rgba(165, 43, 255, 0.42)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.88)", fontSize: 12, marginTop: 2 },
  heroActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(165, 43, 255, 0.42)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 132,
    gap: 12,
    zIndex: 2,
  },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  clearBtn: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  filterTriggerBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: { fontSize: 10, fontWeight: "800" },
  catRow: { gap: 8, paddingVertical: 2 },
  catCardActive: {
    minWidth: 74,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 3,
  },
  catCard: {
    minWidth: 74,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 3,
  },
  catLabelActive: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  catCountActive: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  catLabel: { fontSize: 11, fontWeight: "700" },
  catCount: { fontSize: 14, fontWeight: "800" },
  errorBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: "600" },
  retryBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  retryBtnText: { fontSize: 12, fontWeight: "800" },
  listCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 3,
  },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  listHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  listTitle: { fontSize: 15, fontWeight: "800" },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sortText: { fontSize: 11.5, fontWeight: "700" },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  filterChipText: { fontSize: 11, fontWeight: "700" },
  skeletonRow: { height: 78, borderRadius: 16, borderWidth: 1 },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 26,
    paddingHorizontal: 16,
    alignItems: "center",
    gap: 6,
  },
  emptyIconBox: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 14, fontWeight: "800", marginTop: 4 },
  emptySub: { fontSize: 12, textAlign: "center" },
  emptyResetBtn: { marginTop: 8, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 9 },
  emptyResetText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  memberCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatarWrap: { width: 52, height: 52, position: "relative" },
  avatarImg: { width: 52, height: 52, borderRadius: 14, borderWidth: 1 },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { fontSize: 16, fontWeight: "800" },
  statusDot: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
  },
  nameRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  memberName: { fontSize: 13.5, fontWeight: "800" },
  desigPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  desigText: { fontSize: 10.5, fontWeight: "700" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  contactRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  metaText: { fontSize: 11.5 },
  quickActions: { flexDirection: "row", alignItems: "center", gap: 5 },
  actionCircle: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  paginationBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 6,
  },
  paginationSummary: { fontSize: 11.5, fontWeight: "600" },
  paginationControls: { flexDirection: "row", alignItems: "center", gap: 6 },
  pageBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageActivePill: { borderRadius: 9, paddingHorizontal: 10, paddingVertical: 6 },
  pageActiveText: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "800" },
  readOnlyCard: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  readOnlyText: { flex: 1, fontSize: 11.5, fontWeight: "600" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 36, 0.56)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
    gap: 8,
  },
  sheetCardLarge: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
    gap: 14,
    maxHeight: "86%",
  },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sheetTitle: { fontSize: 16, fontWeight: "800" },
  filterIconBox: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  sortOptionRow: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11 },
  sheetChip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  sheetFooter: { flexDirection: "row", gap: 10, paddingTop: 4 },
  sheetSecondaryBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetSecondaryText: { fontSize: 13, fontWeight: "700" },
  sheetPrimaryBtn: {
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetPrimaryText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  profileSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    maxHeight: "92%",
    overflow: "hidden",
  },
  profileHeader: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 14 },
  profileTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  empIdPill: {
    backgroundColor: "rgba(255,255,255,0.22)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  empIdText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  profileTopTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  profileIdentityRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  profileAvatarWrap: { width: 64, height: 64, position: "relative" },
  profileAvatarImg: { width: 64, height: 64, borderRadius: 18, borderWidth: 2, borderColor: "#FFFFFF" },
  profileAvatarFallback: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.22)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarInitials: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  statusDotLarge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#080B63",
  },
  profileName: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  profileSub: { color: "rgba(255,255,255,0.9)", fontSize: 12.5, marginTop: 2 },
  profileStatusRow: { flexDirection: "row", gap: 6, marginTop: 6 },
  profileStatusBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  profileAvailBadge: {
    backgroundColor: "rgba(255,255,255,0.22)",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  profileActionsGrid: { flexDirection: "row", gap: 8 },
  profileQuickBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 9,
  },
  profileQuickText: { fontSize: 12.5, fontWeight: "800" },
  profileBody: { padding: 16, gap: 12, paddingBottom: 32 },
  infoCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  infoCardTitle: { fontSize: 13.5, fontWeight: "800" },
  infoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kvBox: { minWidth: "47%", flex: 1, borderRadius: 12, borderWidth: 1, padding: 10 },
  docRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  docLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
});
