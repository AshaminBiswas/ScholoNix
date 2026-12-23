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
  AlertTriangle,
  ArrowUpDown,
  BookMarked,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Info,
  Library,
  RefreshCw,
  ScanLine,
  Search,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  X,
  XCircle,
} from "lucide-react-native";
import {
  formatInrFromPaise,
  getTeacherAppThemeTokens,
  type LibraryPortalBookDTO,
  type LibraryPortalFineCategoryFilter,
  type LibraryPortalFineDTO,
  type LibraryPortalFineSort,
  type LibraryPortalFineTab,
  type LibraryPortalLoanDTO,
  type LibraryPortalLoanSort,
  type LibraryPortalLoanTab,
  type LibraryPortalRequestDTO,
  type LibraryPortalRequestFilter,
  type LibraryPortalSort,
  type LibraryPortalViewMode,
  type LibraryPortalWorkspaceDTO,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import {
  CirculationDeskSection,
  FineDetailsModal,
  FinePolicyModal,
  FinesDuesSection,
} from "./teacher-library-sections";

export interface TeacherLibraryFilters {
  view: LibraryPortalViewMode;
  search: string;
  category: string;
  availability: "all" | "available" | "issued";
  language: string;
  bookType: string;
  year: string;
  sort: LibraryPortalSort;
  loanTab: LibraryPortalLoanTab;
  loanSearch: string;
  loanSort: LibraryPortalLoanSort;
  requestStatus: LibraryPortalRequestFilter;
  fineTab: LibraryPortalFineTab;
  fineCategory: LibraryPortalFineCategoryFilter;
  fineSort: LibraryPortalFineSort;
  fineSearch: string;
  page: number;
}

export interface TeacherLibraryViewProps {
  mode: ResolvedThemeMode;
  workspace: LibraryPortalWorkspaceDTO | null;
  loading: boolean;
  refreshing: boolean;
  errorMessage: string | null;
  filters: TeacherLibraryFilters;
  onChangeFilters: (patch: Partial<TeacherLibraryFilters>) => void;
  onResetBookFilters: () => void;
  onRefresh: () => void;
  resolveAssetUrl: (url: string) => string;
}

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];

const BOOK_SORTS: Array<{ value: LibraryPortalSort; label: string }> = [
  { value: "recent", label: "Recently Added" },
  { value: "title_asc", label: "Title A–Z" },
  { value: "title_desc", label: "Title Z–A" },
  { value: "author_asc", label: "Author A–Z" },
  { value: "year_desc", label: "Year Newest" },
  { value: "year_asc", label: "Year Oldest" },
  { value: "most_borrowed", label: "Most Borrowed" },
  { value: "most_available", label: "Most Available" },
];

const LOAN_SORTS: Array<{ value: LibraryPortalLoanSort; label: string }> = [
  { value: "recent", label: "Issue Date ↓" },
  { value: "oldest", label: "Issue Date ↑" },
  { value: "due_asc", label: "Due Date ↑" },
  { value: "due_desc", label: "Due Date ↓" },
  { value: "title_asc", label: "Title A–Z" },
  { value: "title_desc", label: "Title Z–A" },
  { value: "returned_recent", label: "Returned Recently" },
];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function TeacherLibraryView({
  mode,
  workspace,
  loading,
  refreshing,
  errorMessage,
  filters,
  onChangeFilters,
  onResetBookFilters,
  onRefresh,
  resolveAssetUrl,
}: TeacherLibraryViewProps) {
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";

  const [searchDraft, setSearchDraft] = useState(filters.search);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState(filters);
  const [sortOpen, setSortOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [selectedFine, setSelectedFine] = useState<LibraryPortalFineDTO | null>(null);
  const [selectedBook, setSelectedBook] = useState<LibraryPortalBookDTO | null>(null);
  const [selectedLoan, setSelectedLoan] = useState<LibraryPortalLoanDTO | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<LibraryPortalRequestDTO | null>(null);

  useEffect(() => {
    setSearchDraft(filters.search);
  }, [filters.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchDraft !== filters.search) {
        onChangeFilters({
          search: searchDraft,
          page: 1,
          ...(searchDraft.trim() && filters.view === "home" ? { view: "browse" } : {}),
        });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [filters.search, filters.view, onChangeFilters, searchDraft]);

  const activeBookFilterCount = useMemo(() => {
    let n = 0;
    if (filters.availability !== "all") n += 1;
    if (filters.language !== "all") n += 1;
    if (filters.bookType !== "all") n += 1;
    if (filters.year !== "all") n += 1;
    return n;
  }, [filters.availability, filters.bookType, filters.language, filters.year]);

  const openUrl = (raw: string | null | undefined) => {
    if (!raw) return;
    void Linking.openURL(resolveAssetUrl(raw)).catch(() => undefined);
  };

  const overview = workspace?.overview ?? {
    totalTitles: 0,
    totalCopies: 0,
    availableCopies: 0,
    issuedCopies: 0,
    newArrivals: 0,
  };
  const mySummary = workspace?.mySummary ?? {
    activeLoans: 0,
    nextDueInDays: null,
    overdueLoans: 0,
    totalBorrowed: 0,
    pendingRequests: 0,
    totalFinesPaise: 0,
    unpaidFinesPaise: 0,
  };
  const loanCounts = workspace?.loanCounts ?? {
    all: 0,
    active: 0,
    returned: 0,
    overdue: 0,
    renewed: 0,
  };
  const finePolicy = workspace?.finePolicy ?? {
    lateFeePerDayPaise: 1000,
    gracePeriodDays: 1,
    maxLateCapPaise: 50000,
    paymentDueDays: 7,
    disputeWindowDays: 14,
    maxActiveLoans: 5,
    loanPeriodDays: 14,
    maxRenewals: 2,
    updatedAt: null,
  };
  const reqCounts = workspace?.requestCounts ?? {
    all: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
  };

  const headerTitle =
    filters.view === "browse"
      ? t("libraryPortal.browseBooks", "Browse Books")
      : filters.view === "loans"
        ? t("libraryPortal.totalBorrowed", "Total Borrowed")
        : filters.view === "requests"
          ? t("libraryPortal.bookRequests", "Book Requests")
          : filters.view === "fines"
            ? t("libraryPortal.finesDues", "Fines & Dues")
            : filters.view === "desk"
              ? t("libraryPortal.circulationDesk", "Circulation Desk")
              : t("libraryPortal.title", "Library");

  const headerSub =
    filters.view === "browse"
      ? "Explore and discover books in the library"
      : filters.view === "loans"
        ? "View your complete borrowing history"
        : filters.view === "requests"
          ? "Track book requests & librarian reviews"
          : filters.view === "fines"
            ? "View your library fines, receipts & policy"
            : filters.view === "desk"
              ? "Scan lookup, catalog & return records (read-only)"
              : t("libraryPortal.subtitle", "Explore library catalog, loans & requests");

  const navTabs: Array<{
    key: LibraryPortalViewMode;
    label: string;
    gradient: readonly [string, string];
    icon: React.ReactNode;
    activeIcon: React.ReactNode;
  }> = [
    {
      key: "home",
      label: "Overview",
      gradient: tokens.tileGradients.attendance,
      icon: <Library size={17} color={tokens.tileIcons.attendance} />,
      activeIcon: <Library size={17} color="#FFFFFF" />,
    },
    {
      key: "browse",
      label: "Browse",
      gradient: tokens.tileGradients.results,
      icon: <BookOpen size={17} color={tokens.tileIcons.results} />,
      activeIcon: <BookOpen size={17} color="#FFFFFF" />,
    },
    {
      key: "loans",
      label: "Loans",
      gradient: tokens.tileGradients.transport,
      icon: <BookMarked size={17} color={tokens.tileIcons.transport} />,
      activeIcon: <BookMarked size={17} color="#FFFFFF" />,
    },
    {
      key: "fines",
      label: "Fines",
      gradient: tokens.tileGradients.fees,
      icon: <Wallet size={17} color={tokens.tileIcons.fees} />,
      activeIcon: <Wallet size={17} color="#FFFFFF" />,
    },
    {
      key: "requests",
      label: "Requests",
      gradient: tokens.tileGradients.homework,
      icon: <Sparkles size={17} color={tokens.tileIcons.homework} />,
      activeIcon: <Sparkles size={17} color="#FFFFFF" />,
    },
    {
      key: "desk",
      label: "Desk",
      gradient: tokens.tileGradients.study,
      icon: <ScanLine size={17} color={tokens.tileIcons.study} />,
      activeIcon: <ScanLine size={17} color="#FFFFFF" />,
    },
  ];

  const cardSurface = isDark ? "#181C42" : "#FFFFFF";
  const subSurface = isDark ? "#121636" : "#F8FAFC";

  return (
    <LinearGradient colors={tokens.canvasGradient} style={styles.root}>
      {/* Cosmic Header — Parent App Exact, NO back button, NO theme toggle */}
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
            <SvgLinearGradient id="libHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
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
            stroke="url(#libHdrWave)"
            strokeWidth={1.6}
          />
        </Svg>

        <SafeAreaView edges={["top"]}>
          <View style={styles.heroRow}>
            <View style={styles.heroIconBox}>
              <Library size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.heroTitle}>
                {headerTitle}
              </Text>
              <Text numberOfLines={1} style={styles.heroSub}>
                {headerSub}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh Library"
              onPress={onRefresh}
              style={({ pressed }) => [
                styles.heroBtn,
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
        {/* Search & Quick Navigation */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.searchRow}>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Search size={17} color={tokens.textMuted} />
              <TextInput
                value={searchDraft}
                onChangeText={setSearchDraft}
                placeholder="Search by book title, author or ISBN..."
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, { color: tokens.textPrimary }]}
              />
              {searchDraft.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setSearchDraft("");
                    onChangeFilters({ search: "", page: 1 });
                  }}
                >
                  <X size={15} color={tokens.textMuted} />
                </Pressable>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Filters"
              onPress={() => {
                setDraftFilters(filters);
                setFilterOpen(true);
              }}
              style={webNoOutline}
            >
              <LinearGradient
                colors={ACTIVE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.filterBtn}
              >
                <SlidersHorizontal size={18} color="#FFFFFF" />
                {activeBookFilterCount > 0 ? (
                  <View style={[styles.filterBadge, { backgroundColor: tokens.pinkTintBg }]}>
                    <Text style={[styles.filterBadgeText, { color: tokens.pinkTintText }]}>
                      {activeBookFilterCount}
                    </Text>
                  </View>
                ) : null}
              </LinearGradient>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 7 }}
          >
            {navTabs.map((tab) => {
              const active = filters.view === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => onChangeFilters({ view: tab.key, page: 1 })}
                  style={[{ minWidth: 66 }, webNoOutline]}
                >
                  {active ? (
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.quickNavTile}
                    >
                      {tab.activeIcon}
                      <Text style={styles.quickNavLabelActive} numberOfLines={1}>
                        {tab.label}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <LinearGradient
                      colors={tab.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 0.9, y: 1 }}
                      style={[styles.quickNavTile, { borderWidth: 1, borderColor: tokens.tileBorder }]}
                    >
                      {tab.icon}
                      <Text
                        style={[styles.quickNavLabel, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {tab.label}
                      </Text>
                    </LinearGradient>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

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
              <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.pinkTintText }}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : null}

        {loading && !workspace ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={tokens.primary} />
            <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>Loading library...</Text>
          </View>
        ) : null}

        {/* ================= HOME VIEW ================= */}
        {filters.view === "home" && workspace ? (
          <>
            {/* Library Overview 4-Stat Grid */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.cardHeaderLeft}>
                <Library size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("libraryPortal.overview", "Library Overview")}
                </Text>
              </View>
              <View style={styles.statsGrid4}>
                <StatMini
                  label={t("libraryPortal.totalBooks", "Total Books")}
                  value={String(overview.totalCopies)}
                  bg={tokens.blueTintBg}
                  fg={tokens.blueTintText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label={t("libraryPortal.available", "Available")}
                  value={String(overview.availableCopies)}
                  bg={tokens.successTintBg}
                  fg={tokens.successTintText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label={t("libraryPortal.issued", "Issued")}
                  value={String(overview.issuedCopies)}
                  bg={tokens.warningTintBg}
                  fg={tokens.warningTintText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label={t("libraryPortal.newArrivals", "New Arrivals")}
                  value={String(overview.newArrivals)}
                  bg={tokens.lavenderBg}
                  fg={tokens.lavenderText}
                  textColor={tokens.textPrimary}
                />
              </View>
            </View>

            {/* Recently Added Books */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.between}>
                <View style={styles.cardHeaderLeft}>
                  <BookOpen size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {t("libraryPortal.recentlyAdded", "Recently Added Books")}
                  </Text>
                </View>
                <Pressable onPress={() => onChangeFilters({ view: "browse", page: 1 })}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                    View All ›
                  </Text>
                </Pressable>
              </View>
              {workspace.recentBooks.length === 0 ? (
                <Text style={{ fontSize: 12.5, color: tokens.textMuted, paddingVertical: 8 }}>
                  No books cataloged yet. Ask the Librarian / School Admin to add titles.
                </Text>
              ) : (
                <View style={styles.recentGrid}>
                  {workspace.recentBooks.map((book) => (
                    <Pressable
                      key={book.id}
                      onPress={() => setSelectedBook(book)}
                      style={styles.recentCell}
                    >
                      <BookCover
                        coverUrl={book.coverUrl}
                        title={book.title}
                        resolveAssetUrl={resolveAssetUrl}
                        style={styles.recentCover}
                      />
                      <Text
                        numberOfLines={2}
                        style={{
                          fontSize: 11.5,
                          fontWeight: "700",
                          color: tokens.textPrimary,
                          marginTop: 5,
                        }}
                      >
                        {book.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{ fontSize: 10.5, color: tokens.textMuted }}
                      >
                        {book.author}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            {/* My Library Summary */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.between}>
                <View style={styles.cardHeaderLeft}>
                  <BookMarked size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {t("libraryPortal.mySummary", "My Library Summary")}
                  </Text>
                </View>
                <Pressable
                  onPress={() => onChangeFilters({ view: "fines", page: 1 })}
                  style={[styles.finesPill, { backgroundColor: tokens.pinkTintBg }]}
                >
                  <Wallet size={13} color={tokens.pinkTintText} />
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.pinkTintText }}>
                    {formatInrFromPaise(mySummary.unpaidFinesPaise)}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.statsGrid4}>
                <StatMini
                  label={t("libraryPortal.activeLoans", "Active Loans")}
                  value={String(mySummary.activeLoans)}
                  bg={tokens.blueTintBg}
                  fg={tokens.blueTintText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label={t("libraryPortal.nextDueIn", "Next Due In")}
                  value={mySummary.nextDueInDays !== null ? `${mySummary.nextDueInDays}d` : "—"}
                  bg={tokens.successTintBg}
                  fg={tokens.successTintText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label={t("libraryPortal.overdue", "Overdue")}
                  value={String(mySummary.overdueLoans)}
                  bg={tokens.warningTintBg}
                  fg={tokens.warningTintText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label={t("libraryPortal.totalBorrowed", "Borrowed")}
                  value={String(mySummary.totalBorrowed)}
                  bg={tokens.lavenderBg}
                  fg={tokens.lavenderText}
                  textColor={tokens.textPrimary}
                />
              </View>
            </View>
          </>
        ) : null}

        {/* ================= BROWSE BOOKS VIEW ================= */}
        {filters.view === "browse" && workspace ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
            >
              {["All Books", ...workspace.filterOptions.categories].map((cat) => {
                const active = filters.category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => onChangeFilters({ category: cat, page: 1 })}
                  >
                    {active ? (
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.catChipActive}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                          {cat}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View
                        style={[
                          styles.catChip,
                          { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.textPrimary }}>
                          {cat}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.between}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Books ({workspace.booksPagination.total})
                </Text>
                <Pressable
                  onPress={() => setSortOpen(true)}
                  style={[
                    styles.sortBtn,
                    { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <ArrowUpDown size={13} color={tokens.primary} />
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                    {BOOK_SORTS.find((s) => s.value === filters.sort)?.label ?? "Sort"}
                  </Text>
                </Pressable>
              </View>

              {workspace.books.length === 0 ? (
                <View style={styles.emptyBox}>
                  <BookOpen size={28} color={tokens.textMuted} />
                  <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                    No books match your filters.
                  </Text>
                  <Pressable
                    onPress={onResetBookFilters}
                    style={[styles.resetPill, { backgroundColor: tokens.lavenderBg }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                      Reset Filters
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {workspace.books.map((book) => {
                    const isAvail = book.availableCopies > 0;
                    return (
                      <Pressable
                        key={book.id}
                        onPress={() => setSelectedBook(book)}
                        style={[
                          styles.bookCard,
                          { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <BookCover
                          coverUrl={book.coverUrl}
                          title={book.title}
                          resolveAssetUrl={resolveAssetUrl}
                          style={styles.bookListCover}
                        />
                        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                          <Text
                            numberOfLines={2}
                            style={{ fontSize: 13.5, fontWeight: "800", color: tokens.textPrimary }}
                          >
                            {book.title}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{ fontSize: 12, color: tokens.textMuted }}
                          >
                            {book.author}
                          </Text>
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                            <View style={[styles.tagPill, { backgroundColor: tokens.lavenderBg }]}>
                              <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                                {book.category}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.tagPill,
                                {
                                  backgroundColor: isAvail
                                    ? tokens.successTintBg
                                    : tokens.warningTintBg,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: "700",
                                  color: isAvail
                                    ? tokens.successTintText
                                    : tokens.warningTintText,
                                }}
                              >
                                {isAvail ? "Available" : "Issued"} ({book.availableCopies}/{book.totalCopies})
                              </Text>
                            </View>
                          </View>
                          <Text style={{ fontSize: 11, color: tokens.textMuted }} numberOfLines={1}>
                            ISBN: {book.isbn}
                          </Text>
                        </View>
                        <ChevronRight size={17} color={tokens.textMuted} />
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <PaginationRow
                page={workspace.booksPagination.page}
                totalPages={workspace.booksPagination.totalPages}
                total={workspace.booksPagination.total}
                onPage={(p) => onChangeFilters({ page: p })}
                tokens={tokens}
                subSurface={subSurface}
              />
            </View>
          </>
        ) : null}

        {/* ================= MY LOANS / TOTAL BORROWED VIEW ================= */}
        {filters.view === "loans" && workspace ? (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.statsGrid4}>
                <StatMini
                  label="Total Borrowed"
                  value={String(loanCounts.all)}
                  bg={tokens.lavenderBg}
                  fg={tokens.lavenderText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label="Active"
                  value={String(loanCounts.active)}
                  bg={tokens.successTintBg}
                  fg={tokens.successTintText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label="Returned"
                  value={String(loanCounts.returned)}
                  bg={tokens.blueTintBg}
                  fg={tokens.blueTintText}
                  textColor={tokens.textPrimary}
                />
                <StatMini
                  label="Overdue"
                  value={String(loanCounts.overdue)}
                  bg={tokens.pinkTintBg}
                  fg={tokens.pinkTintText}
                  textColor={tokens.textPrimary}
                />
              </View>
            </View>

            {/* 5 Scrollable Status Filter Tabs (including Renewed) */}
            <View
              style={[
                styles.tabsCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: 6, paddingHorizontal: 2 }}
              >
                {(
                  [
                    ["all", `All (${loanCounts.all})`],
                    ["active", `Active (${loanCounts.active})`],
                    ["returned", `Returned (${loanCounts.returned})`],
                    ["overdue", `Overdue (${loanCounts.overdue})`],
                    ["renewed", `Renewed (${loanCounts.renewed})`],
                  ] as Array<[LibraryPortalLoanTab, string]>
                ).map(([tabKey, label]) => {
                  const active = filters.loanTab === tabKey;
                  return (
                    <Pressable
                      key={tabKey}
                      onPress={() => onChangeFilters({ loanTab: tabKey, page: 1 })}
                    >
                      {active ? (
                        <LinearGradient
                          colors={ACTIVE_GRADIENT}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[styles.tabPillActive, { paddingHorizontal: 14 }]}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" }} numberOfLines={1}>
                            {label}
                          </Text>
                        </LinearGradient>
                      ) : (
                        <View style={[styles.tabPill, { paddingHorizontal: 14 }]}>
                          <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }} numberOfLines={1}>
                            {label}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.between}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {filters.loanTab === "all"
                    ? "Total Borrowing History"
                    : filters.loanTab === "active"
                      ? "Active Loans"
                      : filters.loanTab === "returned"
                        ? "Returned Books"
                        : filters.loanTab === "renewed"
                          ? "Renewed Loans"
                          : "Overdue Loans"}
                </Text>
                <Pressable
                  onPress={() => setSortOpen(true)}
                  style={[
                    styles.sortBtn,
                    { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <ArrowUpDown size={13} color={tokens.primary} />
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                    {LOAN_SORTS.find((s) => s.value === filters.loanSort)?.label ?? "Sort"}
                  </Text>
                </Pressable>
              </View>

              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: subSurface, borderColor: tokens.surfaceBorder, flex: 0 },
                ]}
              >
                <Search size={16} color={tokens.textMuted} />
                <TextInput
                  value={filters.loanSearch}
                  onChangeText={(txt) => onChangeFilters({ loanSearch: txt, page: 1 })}
                  placeholder="Search title, author, ISBN, or loan ID..."
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.searchInput, { color: tokens.textPrimary }]}
                />
                {filters.loanSearch.length > 0 ? (
                  <Pressable onPress={() => onChangeFilters({ loanSearch: "", page: 1 })}>
                    <X size={15} color={tokens.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              {workspace.loans.length === 0 ? (
                <View style={styles.emptyBox}>
                  <BookMarked size={28} color={tokens.textMuted} />
                  <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                    No loans in this category.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {workspace.loans.map((loan) => {
                    const statusStyle =
                      loan.status === "returned"
                        ? { bg: tokens.blueTintBg, fg: tokens.blueTintText, label: "Returned" }
                        : loan.status === "overdue"
                          ? { bg: tokens.pinkTintBg, fg: tokens.pinkTintText, label: `Overdue ${loan.overdueDays}d` }
                          : { bg: tokens.successTintBg, fg: tokens.successTintText, label: "Active" };
                    return (
                      <Pressable
                        key={loan.id}
                        onPress={() => setSelectedLoan(loan)}
                        style={[
                          styles.bookCard,
                          { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <BookCover
                          coverUrl={loan.coverUrl}
                          title={loan.title}
                          resolveAssetUrl={resolveAssetUrl}
                          style={styles.bookListCover}
                        />
                        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                          <Text
                            numberOfLines={1}
                            style={{ fontSize: 13.5, fontWeight: "800", color: tokens.textPrimary }}
                          >
                            {loan.title}
                          </Text>
                          <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                            {loan.loanCode} · Issued {formatShortDate(loan.issueDate)}
                          </Text>
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                            <View style={[styles.tagPill, { backgroundColor: statusStyle.bg }]}>
                              <Text style={{ fontSize: 10.5, fontWeight: "700", color: statusStyle.fg }}>
                                {statusStyle.label}
                              </Text>
                            </View>
                            <View style={[styles.tagPill, { backgroundColor: tokens.lavenderBg }]}>
                              <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                                Due {formatShortDate(loan.dueDate)}
                              </Text>
                            </View>
                          </View>
                        </View>
                        <ChevronRight size={17} color={tokens.textMuted} />
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <PaginationRow
                page={workspace.loansPagination.page}
                totalPages={workspace.loansPagination.totalPages}
                total={workspace.loansPagination.total}
                onPage={(p) => onChangeFilters({ page: p })}
                tokens={tokens}
                subSurface={subSurface}
              />
            </View>

            {/* Library Policy Card */}
            <Pressable
              onPress={() => setPolicyOpen(true)}
              style={[
                styles.card,
                styles.between,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder, flexDirection: "row" },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }}>
                  Library Policy
                </Text>
                <Text style={{ fontSize: 11.5, color: tokens.lavenderText, marginTop: 2 }}>
                  Loan period: {finePolicy.loanPeriodDays} Days · Max books: {finePolicy.maxActiveLoans} · Renewals: Up to {finePolicy.maxRenewals} times
                </Text>
              </View>
              <View
                style={[
                  styles.sortBtn,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                  View Full
                </Text>
              </View>
            </Pressable>
          </>
        ) : null}

        {/* ================= FINES & DUES VIEW ================= */}
        {filters.view === "fines" && workspace ? (
          <FinesDuesSection
            workspace={workspace}
            fineTab={filters.fineTab}
            fineCategory={filters.fineCategory}
            fineSort={filters.fineSort}
            fineSearch={filters.fineSearch}
            onChange={(patch) => onChangeFilters(patch)}
            onSelectFine={(f) => setSelectedFine(f)}
            onOpenPolicy={() => setPolicyOpen(true)}
            resolveAssetUrl={resolveAssetUrl}
            tokens={tokens}
            cardSurface={cardSurface}
            subSurface={subSurface}
          />
        ) : null}

        {/* ================= CIRCULATION DESK VIEW (Read-Only) ================= */}
        {filters.view === "desk" && workspace ? (
          <CirculationDeskSection
            workspace={workspace}
            onSelectBook={(b) => setSelectedBook(b)}
            onSelectLoan={(l) => setSelectedLoan(l)}
            resolveAssetUrl={resolveAssetUrl}
            tokens={tokens}
            cardSurface={cardSurface}
            subSurface={subSurface}
          />
        ) : null}

        {/* ================= BOOK REQUESTS VIEW ================= */}
        {filters.view === "requests" && workspace ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.cardHeaderLeft}>
              <Sparkles size={18} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                My Book Requests ({reqCounts.all})
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 6 }}
            >
              {(
                [
                  ["all", `All (${reqCounts.all})`],
                  ["pending", `Pending (${reqCounts.pending})`],
                  ["approved", `Approved (${reqCounts.approved})`],
                  ["rejected", `Rejected (${reqCounts.rejected})`],
                  ["cancelled", `Cancelled (${reqCounts.cancelled})`],
                ] as Array<[LibraryPortalRequestFilter, string]>
              ).map(([statusKey, label]) => {
                const active = filters.requestStatus === statusKey;
                return (
                  <Pressable
                    key={statusKey}
                    onPress={() => onChangeFilters({ requestStatus: statusKey, page: 1 })}
                  >
                    {active ? (
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.catChipActive}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" }}>
                          {label}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View
                        style={[
                          styles.catChip,
                          { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
                          {label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            {workspace.requests.length === 0 ? (
              <View style={styles.emptyBox}>
                <Library size={28} color={tokens.textMuted} />
                <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                  No book requests found.
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                  Book requests are logged and reviewed by the Librarian / School Admin.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {workspace.requests.map((req) => {
                  const st =
                    req.status === "approved"
                      ? { bg: tokens.successTintBg, fg: tokens.successTintText, label: "Approved" }
                      : req.status === "rejected"
                        ? { bg: tokens.pinkTintBg, fg: tokens.pinkTintText, label: "Rejected" }
                        : req.status === "cancelled"
                          ? { bg: subSurface, fg: tokens.textMuted, label: "Cancelled" }
                          : { bg: tokens.warningTintBg, fg: tokens.warningTintText, label: "Pending" };
                  return (
                    <Pressable
                      key={req.id}
                      onPress={() => setSelectedRequest(req)}
                      style={[
                        styles.bookCard,
                        { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <BookCover
                        coverUrl={req.coverUrl}
                        title={req.bookTitle}
                        resolveAssetUrl={resolveAssetUrl}
                        style={styles.bookListCover}
                      />
                      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                        <Text
                          numberOfLines={1}
                          style={{ fontSize: 13.5, fontWeight: "800", color: tokens.textPrimary }}
                        >
                          {req.bookTitle}
                        </Text>
                        <Text numberOfLines={1} style={{ fontSize: 12, color: tokens.textMuted }}>
                          {req.author}
                        </Text>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                          <View style={[styles.tagPill, { backgroundColor: tokens.lavenderBg }]}>
                            <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                              {req.category}
                            </Text>
                          </View>
                          <View style={[styles.tagPill, { backgroundColor: st.bg }]}>
                            <Text style={{ fontSize: 10.5, fontWeight: "700", color: st.fg }}>
                              {st.label}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <ChevronRight size={17} color={tokens.textMuted} />
                    </Pressable>
                  );
                })}
              </View>
            )}

            <PaginationRow
              page={workspace.requestsPagination.page}
              totalPages={workspace.requestsPagination.totalPages}
              total={workspace.requestsPagination.total}
              onPage={(p) => onChangeFilters({ page: p })}
              tokens={tokens}
              subSurface={subSurface}
            />
          </View>
        ) : null}

        {/* Read-Only Notice */}
        <View
          style={[
            styles.readOnlyBox,
            { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Info size={16} color={tokens.primary} />
          <Text style={{ flex: 1, fontSize: 11.5, fontWeight: "600", color: tokens.lavenderText }}>
            {t(
              "libraryPortal.readOnlyHint",
              "Library catalog, book issues, and requests are managed by the Librarian / School Admin (read-only for teachers).",
            )}
          </Text>
        </View>
      </ScrollView>

      {/* ================= BOOK DETAILS MODAL ================= */}
      <Modal
        visible={Boolean(selectedBook)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedBook(null)}
      >
        {selectedBook ? (
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.sheetLarge,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <LinearGradient
                colors={tokens.headerGradient}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={styles.sheetHero}
              >
                <View style={styles.between}>
                  <Text style={styles.heroTitle}>{t("libraryPortal.bookDetails", "Book Details")}</Text>
                  <Pressable
                    onPress={() => setSelectedBook(null)}
                    accessibilityLabel="Close"
                    style={styles.heroBtn}
                  >
                    <X size={20} color="#FFFFFF" />
                  </Pressable>
                </View>
              </LinearGradient>

              <ScrollView contentContainerStyle={styles.sheetBody}>
                <View
                  style={[
                    styles.card,
                    styles.rowGap12,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <BookCover
                    coverUrl={selectedBook.coverUrl}
                    title={selectedBook.title}
                    resolveAssetUrl={resolveAssetUrl}
                    style={styles.detailCover}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.textPrimary }}>
                      {selectedBook.title}
                    </Text>
                    <Text style={{ fontSize: 13, color: tokens.textMuted }}>{selectedBook.author}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                      <View style={[styles.tagPill, { backgroundColor: tokens.lavenderBg }]}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                          {selectedBook.category}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.tagPill,
                          {
                            backgroundColor:
                              selectedBook.availableCopies > 0
                                ? tokens.successTintBg
                                : tokens.warningTintBg,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "700",
                            color:
                              selectedBook.availableCopies > 0
                                ? tokens.successTintText
                                : tokens.warningTintText,
                          }}
                        >
                          {selectedBook.availableCopies > 0 ? "Available" : "Issued"}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Book Metadata */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Book Information</Text>
                  <KvGrid
                    tokens={tokens}
                    subSurface={subSurface}
                    rows={[
                      ["ISBN", selectedBook.isbn],
                      ["Publisher", selectedBook.publisher],
                      ["Year", selectedBook.year ? String(selectedBook.year) : "—"],
                      ["Edition", selectedBook.edition],
                      ["Language", selectedBook.language],
                      ["Book Type", selectedBook.bookType],
                    ]}
                  />
                  <Text style={{ fontSize: 12.5, color: tokens.textSecondary, lineHeight: 18 }}>
                    {selectedBook.description}
                  </Text>
                </View>

                {/* Inventory & Shelf */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Inventory & Shelf Location
                  </Text>
                  <View style={styles.invGrid}>
                    <StatMini label="Total" value={String(selectedBook.totalCopies)} bg={tokens.blueTintBg} fg={tokens.blueTintText} textColor={tokens.textPrimary} />
                    <StatMini label="Available" value={String(selectedBook.availableCopies)} bg={tokens.successTintBg} fg={tokens.successTintText} textColor={tokens.textPrimary} />
                    <StatMini label="Issued" value={String(selectedBook.issuedCopies)} bg={tokens.warningTintBg} fg={tokens.warningTintText} textColor={tokens.textPrimary} />
                    <StatMini label="Reserved" value={String(selectedBook.reservedCopies)} bg={tokens.lavenderBg} fg={tokens.lavenderText} textColor={tokens.textPrimary} />
                    <StatMini label="Shelf" value={selectedBook.shelf} bg={subSurface} fg={tokens.textPrimary} textColor={tokens.textPrimary} />
                    <StatMini label="Rack" value={selectedBook.rack} bg={subSurface} fg={tokens.textPrimary} textColor={tokens.textPrimary} />
                  </View>
                </View>

                {selectedBook.attachmentUrl ? (
                  <Pressable onPress={() => openUrl(selectedBook.attachmentUrl)}>
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.primaryBtn}
                    >
                      <Download size={16} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>
                        {selectedBook.attachmentName || "Open Digital Attachment"}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                ) : null}
              </ScrollView>
            </View>
          </View>
        ) : null}
      </Modal>

      {/* ================= LOAN DETAILS MODAL ================= */}
      <Modal
        visible={Boolean(selectedLoan)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedLoan(null)}
      >
        {selectedLoan ? (
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.sheetLarge,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <LinearGradient
                colors={tokens.headerGradient}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={styles.sheetHero}
              >
                <View style={styles.between}>
                  <Text style={styles.heroTitle}>{t("libraryPortal.loanDetails", "Loan Details")}</Text>
                  <Pressable
                    onPress={() => setSelectedLoan(null)}
                    accessibilityLabel="Close"
                    style={styles.heroBtn}
                  >
                    <X size={20} color="#FFFFFF" />
                  </Pressable>
                </View>
              </LinearGradient>

              <ScrollView contentContainerStyle={styles.sheetBody}>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.textPrimary }}>
                    {selectedLoan.title}
                  </Text>
                  <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                    {selectedLoan.author} · {selectedLoan.isbn}
                  </Text>
                  <KvGrid
                    tokens={tokens}
                    subSurface={subSurface}
                    rows={[
                      ["Loan ID", selectedLoan.loanCode],
                      ["Issue Date", formatShortDate(selectedLoan.issueDate)],
                      ["Due Date", formatShortDate(selectedLoan.dueDate)],
                      ["Return Date", selectedLoan.returnDate ? formatShortDate(selectedLoan.returnDate) : "Not Returned"],
                      ["Renewals", `${selectedLoan.renewalCount} / ${selectedLoan.maxRenewals}`],
                      ["Fine", formatInrFromPaise(selectedLoan.fineAmountPaise)],
                    ]}
                  />
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Transaction Timeline</Text>
                  {selectedLoan.timeline.map((step, idx) => (
                    <TimelineRow key={`${step.step}-${idx}`} step={step} tokens={tokens} subSurface={subSurface} />
                  ))}
                </View>
              </ScrollView>
            </View>
          </View>
        ) : null}
      </Modal>

      {/* ================= REQUEST DETAILS MODAL ================= */}
      <Modal
        visible={Boolean(selectedRequest)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedRequest(null)}
      >
        {selectedRequest ? (
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.sheetLarge,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <LinearGradient
                colors={tokens.headerGradient}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={styles.sheetHero}
              >
                <View style={styles.between}>
                  <Text style={styles.heroTitle}>{t("libraryPortal.requestDetails", "Request Details")}</Text>
                  <Pressable
                    onPress={() => setSelectedRequest(null)}
                    accessibilityLabel="Close"
                    style={styles.heroBtn}
                  >
                    <X size={20} color="#FFFFFF" />
                  </Pressable>
                </View>
              </LinearGradient>

              <ScrollView contentContainerStyle={styles.sheetBody}>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.textPrimary }}>
                    {selectedRequest.bookTitle}
                  </Text>
                  <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                    {selectedRequest.author} · {selectedRequest.category}
                  </Text>
                  <KvGrid
                    tokens={tokens}
                    subSurface={subSurface}
                    rows={[
                      ["Request ID", selectedRequest.requestCode],
                      ["Requested Date", formatShortDate(selectedRequest.requestedAt)],
                      ["Priority", selectedRequest.priority],
                      ["Availability", selectedRequest.expectedAvailabilityDate],
                    ]}
                  />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textMuted }}>Reason</Text>
                  <Text style={{ fontSize: 12.5, color: tokens.textPrimary }}>
                    {selectedRequest.reason}
                  </Text>
                </View>

                {selectedRequest.reviewedBy ? (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Review & Approval
                    </Text>
                    <KvGrid
                      tokens={tokens}
                      subSurface={subSurface}
                      rows={[
                        ["Reviewed By", selectedRequest.reviewedBy],
                        ["Review Date", formatShortDate(selectedRequest.reviewedAt)],
                      ]}
                    />
                    {selectedRequest.reviewRemarks ? (
                      <Text style={{ fontSize: 12.5, color: tokens.textSecondary }}>
                        {selectedRequest.reviewRemarks}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Request Timeline</Text>
                  {selectedRequest.timeline.map((step, idx) => (
                    <TimelineRow key={`${step.step}-${idx}`} step={step} tokens={tokens} subSurface={subSurface} />
                  ))}
                </View>
              </ScrollView>
            </View>
          </View>
        ) : null}
      </Modal>

      {/* ================= FINE POLICY & DETAILS MODALS ================= */}
      <FinePolicyModal
        visible={policyOpen}
        policy={finePolicy}
        onClose={() => setPolicyOpen(false)}
        tokens={tokens}
        subSurface={subSurface}
      />

      <FineDetailsModal
        fine={selectedFine}
        onClose={() => setSelectedFine(null)}
        resolveAssetUrl={resolveAssetUrl}
        tokens={tokens}
        subSurface={subSurface}
      />

      {/* ================= SORT MODAL ================= */}
      <Modal
        visible={sortOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSortOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.sheetCompact,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.between}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {filters.view === "loans" ? "Sort Loans" : "Sort Books"}
              </Text>
              <Pressable onPress={() => setSortOpen(false)} accessibilityLabel="Close">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            {(filters.view === "loans" ? LOAN_SORTS : BOOK_SORTS).map((opt) => {
              const active =
                filters.view === "loans"
                  ? filters.loanSort === opt.value
                  : filters.sort === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    if (filters.view === "loans") {
                      onChangeFilters({ loanSort: opt.value as LibraryPortalLoanSort, page: 1 });
                    } else {
                      onChangeFilters({ sort: opt.value as LibraryPortalSort, page: 1 });
                    }
                    setSortOpen(false);
                  }}
                  style={[
                    styles.sortRow,
                    {
                      backgroundColor: active ? tokens.lavenderBg : "transparent",
                      borderColor: tokens.surfaceBorder,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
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

      {/* ================= ADVANCED FILTER MODAL ================= */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.sheetCompact,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.between}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Filter Books</Text>
              <Pressable onPress={() => setFilterOpen(false)} accessibilityLabel="Close">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 12 }}>
              <ChipSelect
                label="Availability"
                options={["all", "available", "issued"]}
                value={draftFilters.availability}
                onSelect={(v) =>
                  setDraftFilters((d) => ({
                    ...d,
                    availability: v as TeacherLibraryFilters["availability"],
                  }))
                }
                tokens={tokens}
              />
              <ChipSelect
                label="Language"
                options={["all", ...(workspace?.filterOptions.languages ?? [])]}
                value={draftFilters.language}
                onSelect={(v) => setDraftFilters((d) => ({ ...d, language: v }))}
                tokens={tokens}
              />
              <ChipSelect
                label="Book Type"
                options={["all", ...(workspace?.filterOptions.bookTypes ?? [])]}
                value={draftFilters.bookType}
                onSelect={(v) => setDraftFilters((d) => ({ ...d, bookType: v }))}
                tokens={tokens}
              />
              <ChipSelect
                label="Year"
                options={["all", ...(workspace?.filterOptions.years ?? []).map(String)]}
                value={draftFilters.year}
                onSelect={(v) => setDraftFilters((d) => ({ ...d, year: v }))}
                tokens={tokens}
              />
            </ScrollView>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => {
                  setFilterOpen(false);
                  onResetBookFilters();
                }}
                style={[styles.secondaryBtn, { backgroundColor: tokens.lavenderBg }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>Reset</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  onChangeFilters({
                    view: "browse",
                    availability: draftFilters.availability,
                    language: draftFilters.language,
                    bookType: draftFilters.bookType,
                    year: draftFilters.year,
                    page: 1,
                  });
                  setFilterOpen(false);
                }}
                style={{ flex: 1 }}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryBtn}
                >
                  <Text style={styles.primaryBtnText}>Apply Filters</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

function BookCover({
  coverUrl,
  title,
  resolveAssetUrl,
  style,
}: {
  coverUrl: string | null;
  title: string;
  resolveAssetUrl: (u: string) => string;
  style: object;
}) {
  if (coverUrl) {
    return (
      <Image
        source={{ uri: resolveAssetUrl(coverUrl) }}
        accessibilityLabel={title}
        style={[style, { resizeMode: "cover" }]}
      />
    );
  }
  return (
    <LinearGradient
      colors={["#080B63", "#6815F5"]}
      style={[style, { alignItems: "center", justifyContent: "center", padding: 6 }]}
    >
      <BookOpen size={20} color="#FFFFFF" />
      <Text
        numberOfLines={2}
        style={{ color: "#FFFFFF", fontSize: 9, fontWeight: "700", textAlign: "center", marginTop: 4 }}
      >
        {title}
      </Text>
    </LinearGradient>
  );
}

function StatMini({
  label,
  value,
  bg,
  fg,
  textColor,
}: {
  label: string;
  value: string;
  bg: string;
  fg: string;
  textColor: string;
}) {
  return (
    <View style={[styles.statMini, { backgroundColor: bg }]}>
      <Text style={{ fontSize: 15, fontWeight: "800", color: fg }} numberOfLines={1}>
        {value}
      </Text>
      <Text style={{ fontSize: 10, fontWeight: "600", color: textColor, textAlign: "center" }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function KvGrid({
  rows,
  tokens,
  subSurface,
}: {
  rows: Array<[string, string]>;
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
  subSurface: string;
}) {
  return (
    <View style={styles.kvGrid}>
      {rows.map(([k, v]) => (
        <View
          key={k}
          style={[styles.kvBox, { backgroundColor: subSurface, borderColor: tokens.surfaceBorder }]}
        >
          <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>{k}</Text>
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary, marginTop: 2 }}>
            {v}
          </Text>
        </View>
      ))}
    </View>
  );
}

function TimelineRow({
  step,
  tokens,
  subSurface,
}: {
  step: { step: string; date: string; done: boolean };
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
  subSurface: string;
}) {
  const isErr = step.step.toLowerCase().includes("overdue") || step.step.toLowerCase().includes("rejected");
  const icon = isErr ? (
    step.step.toLowerCase().includes("overdue") ? (
      <AlertTriangle size={15} color={tokens.pinkTintText} />
    ) : (
      <XCircle size={15} color={tokens.pinkTintText} />
    )
  ) : step.done ? (
    <CheckCircle2 size={15} color={tokens.successTintText} />
  ) : (
    <Clock size={15} color={tokens.warningTintText} />
  );
  const bg = isErr
    ? tokens.pinkTintBg
    : step.done
      ? tokens.successTintBg
      : tokens.warningTintBg;
  return (
    <View
      style={[
        styles.timelineRow,
        { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
      ]}
    >
      <View style={[styles.timelineIcon, { backgroundColor: bg }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
          {step.step}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 1 }}>
          <Calendar size={11} color={tokens.textMuted} />
          <Text style={{ fontSize: 11, color: tokens.textMuted }}>{step.date}</Text>
        </View>
      </View>
    </View>
  );
}

function ChipSelect({
  label,
  options,
  value,
  onSelect,
  tokens,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onSelect: (v: string) => void;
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
                  fontSize: 11.5,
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

function PaginationRow({
  page,
  totalPages,
  total,
  onPage,
  tokens,
  subSurface,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPage: (next: number) => void;
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
  subSurface: string;
}) {
  if (total <= 0) return null;
  return (
    <View style={styles.between}>
      <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
        Page {page} of {totalPages} ({total} total)
      </Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        <Pressable
          disabled={page <= 1}
          onPress={() => onPage(Math.max(1, page - 1))}
          style={[
            styles.pageBtn,
            { backgroundColor: subSurface, borderColor: tokens.surfaceBorder, opacity: page <= 1 ? 0.4 : 1 },
          ]}
        >
          <ChevronLeft size={15} color={tokens.textPrimary} />
        </Pressable>
        <Pressable
          disabled={page >= totalPages}
          onPress={() => onPage(Math.min(totalPages, page + 1))}
          style={[
            styles.pageBtn,
            { backgroundColor: subSurface, borderColor: tokens.surfaceBorder, opacity: page >= totalPages ? 0.4 : 1 },
          ]}
        >
          <ChevronRight size={15} color={tokens.textPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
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
  heroBtn: {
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
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  cardHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 7 },
  cardTitle: { fontSize: 14.5, fontWeight: "800" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rowGap12: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  filterBadgeText: { fontSize: 10, fontWeight: "800" },
  quickNavGrid: { flexDirection: "row", gap: 7 },
  quickNavCell: { flex: 1 },
  quickNavTile: {
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 62,
  },
  quickNavLabelActive: { color: "#FFFFFF", fontSize: 10.5, fontWeight: "700" },
  quickNavLabel: { fontSize: 10.5, fontWeight: "700" },
  statsGrid4: { flexDirection: "row", gap: 6 },
  statMini: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  recentGrid: { flexDirection: "row", gap: 8 },
  recentCell: { flex: 1 },
  recentCover: { width: "100%", aspectRatio: 3 / 4, borderRadius: 10 },
  finesPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  catChipActive: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  catChip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  tabsCard: {
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: 1,
    padding: 5,
    gap: 4,
  },
  tabPillActive: { borderRadius: 11, paddingVertical: 8, alignItems: "center", justifyContent: "center" },
  tabPill: { borderRadius: 11, paddingVertical: 8, alignItems: "center", justifyContent: "center" },
  bookCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bookListCover: { width: 56, height: 76, borderRadius: 9 },
  tagPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  emptyBox: { paddingVertical: 24, alignItems: "center", gap: 8 },
  resetPill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  errorBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: "600" },
  retryBtn: { borderRadius: 10, paddingHorizontal: 11, paddingVertical: 6 },
  loadingWrap: { alignItems: "center", gap: 6, paddingVertical: 20 },
  readOnlyBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(8,11,36,0.56)", justifyContent: "flex-end" },
  sheetLarge: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, maxHeight: "90%", overflow: "hidden" },
  sheetCompact: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 18, gap: 12 },
  sheetHero: { paddingHorizontal: 16, paddingVertical: 14 },
  sheetBody: { padding: 16, gap: 12, paddingBottom: 32 },
  detailCover: { width: 82, height: 112, borderRadius: 12 },
  kvGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kvBox: { minWidth: "46%", flex: 1, borderRadius: 10, borderWidth: 1, padding: 9 },
  invGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  secondaryBtn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  timelineIcon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  fineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
  },
  sortRow: { borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  sheetChip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  pageBtn: { width: 30, height: 30, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
