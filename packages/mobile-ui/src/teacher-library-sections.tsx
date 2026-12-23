import React, { useMemo, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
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
  Info,
  Lock,
  QrCode,
  Receipt,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-react-native";
import {
  formatInrFromPaise,
  type getTeacherAppThemeTokens,
  type LibraryPortalBookDTO,
  type LibraryPortalFineCategoryFilter,
  type LibraryPortalFineDTO,
  type LibraryPortalFinePolicyDTO,
  type LibraryPortalFineSort,
  type LibraryPortalFineTab,
  type LibraryPortalLoanDTO,
  type LibraryPortalWorkspaceDTO,
} from "@scholonix/mobile-shared";

type Tokens = ReturnType<typeof getTeacherAppThemeTokens>;

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];

const FINE_CATEGORIES: readonly LibraryPortalFineCategoryFilter[] = [
  "all",
  "Late Return",
  "Damaged Book",
  "Lost Book",
];

const FINE_SORTS: Array<{ value: LibraryPortalFineSort; label: string }> = [
  { value: "recent", label: "Most Recent" },
  { value: "oldest", label: "Oldest First" },
  { value: "highest", label: "Highest Fine" },
  { value: "lowest", label: "Lowest Fine" },
];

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

function CoverThumb({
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
      <BookOpen size={18} color="#FFFFFF" />
      <Text
        numberOfLines={2}
        style={{
          color: "#FFFFFF",
          fontSize: 8.5,
          fontWeight: "700",
          textAlign: "center",
          marginTop: 3,
        }}
      >
        {title}
      </Text>
    </LinearGradient>
  );
}

function MiniStatCard({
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
    <View style={[s.statMini, { backgroundColor: bg }]}>
      <Text style={{ fontSize: 13.5, fontWeight: "800", color: fg }} numberOfLines={1}>
        {value}
      </Text>
      <Text
        style={{ fontSize: 9.5, fontWeight: "600", color: textColor, textAlign: "center" }}
        numberOfLines={2}
      >
        {label}
      </Text>
    </View>
  );
}

export function FinesDuesSection({
  workspace,
  fineTab,
  fineCategory,
  fineSort,
  fineSearch,
  onChange,
  onSelectFine,
  onOpenPolicy,
  resolveAssetUrl,
  tokens,
  cardSurface,
  subSurface,
}: {
  workspace: LibraryPortalWorkspaceDTO;
  fineTab: LibraryPortalFineTab;
  fineCategory: LibraryPortalFineCategoryFilter;
  fineSort: LibraryPortalFineSort;
  fineSearch: string;
  onChange: (patch: {
    fineTab?: LibraryPortalFineTab;
    fineCategory?: LibraryPortalFineCategoryFilter;
    fineSort?: LibraryPortalFineSort;
    fineSearch?: string;
    page?: number;
  }) => void;
  onSelectFine: (fine: LibraryPortalFineDTO) => void;
  onOpenPolicy: () => void;
  resolveAssetUrl: (u: string) => string;
  tokens: Tokens;
  cardSurface: string;
  subSurface: string;
}) {
  const [sortSheet, setSortSheet] = useState(false);
  const summary = workspace.fineSummary;
  const counts = workspace.fineCounts;
  const policy = workspace.finePolicy;

  return (
    <>
      {/* 4-Stat Fine Summary */}
      <View
        style={[
          s.card,
          { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
        ]}
      >
        <View style={s.row4}>
          <MiniStatCard
            label="Outstanding"
            value={formatInrFromPaise(summary.totalOutstandingPaise)}
            bg={tokens.lavenderBg}
            fg={tokens.primary}
            textColor={tokens.textPrimary}
          />
          <MiniStatCard
            label="Paid"
            value={formatInrFromPaise(summary.paidAmountPaise)}
            bg={tokens.successTintBg}
            fg={tokens.successTintText}
            textColor={tokens.textPrimary}
          />
          <MiniStatCard
            label="Pending"
            value={formatInrFromPaise(summary.pendingAmountPaise)}
            bg={tokens.warningTintBg}
            fg={tokens.warningTintText}
            textColor={tokens.textPrimary}
          />
          <MiniStatCard
            label="Overdue Books"
            value={String(summary.overdueBooks)}
            bg={tokens.pinkTintBg}
            fg={tokens.pinkTintText}
            textColor={tokens.textPrimary}
          />
        </View>
      </View>

      {/* Library Fine Policy Banner */}
      <Pressable
        onPress={onOpenPolicy}
        accessibilityRole="button"
        style={[
          s.card,
          s.policyBanner,
          { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
        ]}
      >
        <View style={[s.policyIcon, { backgroundColor: tokens.lavenderBg }]}>
          <Info size={18} color={tokens.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 13.5, fontWeight: "800", color: tokens.textPrimary }}>
            Library Fine Policy
          </Text>
          <Text style={{ fontSize: 11.5, color: tokens.textMuted, marginTop: 1 }}>
            Late Return: {formatInrFromPaise(policy.lateFeePerDayPaise)}/day · {policy.gracePeriodDays}d grace · Cap {formatInrFromPaise(policy.maxLateCapPaise)}
          </Text>
        </View>
        <ChevronRight size={18} color={tokens.textMuted} />
      </Pressable>

      {/* 3 Fine Tabs */}
      <View
        style={[
          s.tabsCard,
          { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
        ]}
      >
        {(
          [
            ["all", `All (${counts.all})`],
            ["pending", `Pending (${counts.pending})`],
            ["paid", `Paid (${counts.paid})`],
          ] as Array<[LibraryPortalFineTab, string]>
        ).map(([key, label]) => {
          const active = fineTab === key;
          return (
            <Pressable
              key={key}
              onPress={() => onChange({ fineTab: key, page: 1 })}
              style={{ flex: 1 }}
            >
              {active ? (
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={s.tabPill}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" }} numberOfLines={1}>
                    {label}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={s.tabPill}>
                  <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }} numberOfLines={1}>
                    {label}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Fine Transactions List */}
      <View
        style={[
          s.card,
          { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
        ]}
      >
        <View style={s.between}>
          <View style={s.leftRow}>
            <Wallet size={18} color={tokens.primary} />
            <Text style={[s.cardTitle, { color: tokens.textPrimary }]}>Fine Transactions</Text>
          </View>
          <Pressable
            onPress={() => setSortSheet(true)}
            style={[
              s.sortBtn,
              { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <ArrowUpDown size={13} color={tokens.primary} />
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
              {FINE_SORTS.find((x) => x.value === fineSort)?.label ?? "Sort"}
            </Text>
          </Pressable>
        </View>

        <View
          style={[
            s.searchBox,
            { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Search size={16} color={tokens.textMuted} />
          <TextInput
            value={fineSearch}
            onChangeText={(txt) => onChange({ fineSearch: txt, page: 1 })}
            placeholder="Search title, author, Fine ID, or ref..."
            placeholderTextColor={tokens.textMuted}
            style={[s.searchInput, { color: tokens.textPrimary }]}
          />
          {fineSearch.length > 0 ? (
            <Pressable onPress={() => onChange({ fineSearch: "", page: 1 })}>
              <X size={15} color={tokens.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 6 }}
        >
          {FINE_CATEGORIES.map((cat) => {
            const active = fineCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => onChange({ fineCategory: cat, page: 1 })}
                style={[
                  s.chip,
                  {
                    backgroundColor: active ? tokens.primary : subSurface,
                    borderColor: active ? tokens.primary : tokens.surfaceBorder,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: active ? "#FFFFFF" : tokens.textPrimary,
                  }}
                >
                  {cat === "all" ? "All Categories" : cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {workspace.fines.length === 0 ? (
          <View style={s.emptyBox}>
            <ShieldCheck size={28} color={tokens.successTintText} />
            <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
              No fines in this view.
            </Text>
            <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
              Great job returning books on time!
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {workspace.fines.map((fine) => (
              <Pressable
                key={fine.id}
                onPress={() => onSelectFine(fine)}
                style={[
                  s.fineCard,
                  { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={s.rowStart10}>
                  <CoverThumb
                    coverUrl={fine.coverUrl}
                    title={fine.bookTitle}
                    resolveAssetUrl={resolveAssetUrl}
                    style={s.fineCover}
                  />
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 13.5, fontWeight: "800", color: tokens.textPrimary }}
                    >
                      {fine.bookTitle}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 11.5, color: tokens.textMuted }}>
                      {fine.author}
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      <View style={[s.tag, { backgroundColor: tokens.lavenderBg }]}>
                        <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                          {fine.category}
                        </Text>
                      </View>
                      <View
                        style={[
                          s.tag,
                          {
                            backgroundColor: fine.paid
                              ? tokens.successTintBg
                              : tokens.warningTintBg,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: "700",
                            color: fine.paid
                              ? tokens.successTintText
                              : tokens.warningTintText,
                          }}
                        >
                          {fine.paid ? "Paid" : "Pending"}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                      Due: {formatShortDate(fine.dueDate)} · {fine.fineCode}
                    </Text>
                  </View>
                </View>

                <View style={[s.fineFooter, { borderTopColor: tokens.surfaceBorder }]}>
                  <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                    {fine.paid
                      ? `Paid on ${formatShortDate(fine.paymentDate)}`
                      : `Assessed ${formatShortDate(fine.assessedDate)}`}
                  </Text>
                  <View style={s.leftRow}>
                    <Text
                      style={{
                        fontSize: 14.5,
                        fontWeight: "800",
                        color: fine.paid ? tokens.textPrimary : tokens.pinkTintText,
                      }}
                    >
                      {formatInrFromPaise(fine.amountPaise)}
                    </Text>
                    <View
                      style={[
                        s.detailsPill,
                        { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                        Details
                      </Text>
                      <ChevronRight size={13} color={tokens.primary} />
                    </View>
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {/* Pagination */}
        {workspace.finesPagination.total > 0 ? (
          <View style={s.between}>
            <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
              Page {workspace.finesPagination.page} of {workspace.finesPagination.totalPages} ({workspace.finesPagination.total} total)
            </Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Pressable
                disabled={workspace.finesPagination.page <= 1}
                onPress={() => onChange({ page: Math.max(1, workspace.finesPagination.page - 1) })}
                style={[
                  s.pageBtn,
                  {
                    backgroundColor: subSurface,
                    borderColor: tokens.surfaceBorder,
                    opacity: workspace.finesPagination.page <= 1 ? 0.4 : 1,
                  },
                ]}
              >
                <ChevronLeft size={15} color={tokens.textPrimary} />
              </Pressable>
              <Pressable
                disabled={workspace.finesPagination.page >= workspace.finesPagination.totalPages}
                onPress={() =>
                  onChange({
                    page: Math.min(
                      workspace.finesPagination.totalPages,
                      workspace.finesPagination.page + 1,
                    ),
                  })
                }
                style={[
                  s.pageBtn,
                  {
                    backgroundColor: subSurface,
                    borderColor: tokens.surfaceBorder,
                    opacity:
                      workspace.finesPagination.page >= workspace.finesPagination.totalPages
                        ? 0.4
                        : 1,
                  },
                ]}
              >
                <ChevronRight size={15} color={tokens.textPrimary} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      <Modal visible={sortSheet} transparent animationType="fade" onRequestClose={() => setSortSheet(false)}>
        <View style={s.backdrop}>
          <View
            style={[
              s.sheetCompact,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={s.between}>
              <Text style={[s.cardTitle, { color: tokens.textPrimary }]}>Sort Fines</Text>
              <Pressable onPress={() => setSortSheet(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            {FINE_SORTS.map((opt) => {
              const active = fineSort === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    onChange({ fineSort: opt.value, page: 1 });
                    setSortSheet(false);
                  }}
                  style={[
                    s.sortRow,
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
    </>
  );
}

export function CirculationDeskSection({
  workspace,
  onSelectBook,
  onSelectLoan,
  resolveAssetUrl,
  tokens,
  cardSurface,
  subSurface,
}: {
  workspace: LibraryPortalWorkspaceDTO;
  onSelectBook: (book: LibraryPortalBookDTO) => void;
  onSelectLoan: (loan: LibraryPortalLoanDTO) => void;
  resolveAssetUrl: (u: string) => string;
  tokens: Tokens;
  cardSurface: string;
  subSurface: string;
}) {
  const [deskTab, setDeskTab] = useState<"scan" | "manual" | "return">("scan");
  const [scanIndex, setScanIndex] = useState(0);
  const [bookQuery, setBookQuery] = useState("");
  const [borrowerType, setBorrowerType] = useState<"Student" | "Teacher" | "Staff" | "Other">("Student");
  const [returnTab, setReturnTab] = useState<"active" | "overdue" | "returned">("active");
  const [returnQuery, setReturnQuery] = useState("");

  const catalogBooks = useMemo(() => {
    return workspace.books.length > 0 ? workspace.books : workspace.recentBooks;
  }, [workspace.books, workspace.recentBooks]);

  const scannedBook = catalogBooks[scanIndex % Math.max(1, catalogBooks.length)] ?? null;
  const filteredBooks = useMemo(() => {
    const q = bookQuery.trim().toLowerCase();
    if (!q) return catalogBooks.slice(0, 4);
    return catalogBooks.filter((b) =>
      `${b.title} ${b.author} ${b.isbn} ${b.accessionCode}`.toLowerCase().includes(q),
    );
  }, [bookQuery, catalogBooks]);

  const returnLoans = useMemo(() => {
    const q = returnQuery.trim().toLowerCase();
    const list =
      returnTab === "returned"
        ? workspace.deskSummary.recentReturns
        : workspace.loans.filter((l) => l.status === returnTab);
    if (!q) return list;
    return list.filter((l) =>
      `${l.title} ${l.isbn} ${l.loanCode} ${l.memberName}`.toLowerCase().includes(q),
    );
  }, [returnQuery, returnTab, workspace.deskSummary.recentReturns, workspace.loans]);

  const policy = workspace.finePolicy;

  return (
    <>
      {/* 3 Segmented Desk Tabs: Scan & Issue | Manual Issue | Return Book */}
      <View
        style={[
          s.tabsCard,
          { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
        ]}
      >
        {(
          [
            ["scan", "Scan & Issue"],
            ["manual", "Manual Issue"],
            ["return", "Return Book"],
          ] as const
        ).map(([key, label]) => {
          const active = deskTab === key;
          return (
            <Pressable key={key} onPress={() => setDeskTab(key)} style={{ flex: 1 }}>
              {active ? (
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={s.tabPill}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: "#FFFFFF" }} numberOfLines={1}>
                    {label}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={s.tabPill}>
                  <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.textPrimary }} numberOfLines={1}>
                    {label}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* SCAN & ISSUE (Read-Only ISBN Lookup Preview) */}
      {deskTab === "scan" ? (
        <View
          style={[
            s.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={s.scannerFrame}>
            <ScanLine size={26} color="#FFFFFF" />
            <View style={s.scannerBox}>
              <Text style={s.scannerIsbn}>
                {scannedBook ? `ISBN ${scannedBook.isbn}` : "No books in catalog"}
              </Text>
            </View>
            <Text style={{ color: "rgba(255,255,255,0.88)", fontSize: 11.5, textAlign: "center" }}>
              Align the barcode or ISBN within the frame
            </Text>
            {catalogBooks.length > 1 ? (
              <Pressable
                onPress={() => setScanIndex((i) => (i + 1) % catalogBooks.length)}
                style={s.scannerBtn}
              >
                <QrCode size={14} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" }}>
                  Lookup Next ISBN
                </Text>
              </Pressable>
            ) : null}
          </View>

          {scannedBook ? (
            <>
              <View style={[s.foundBanner, { backgroundColor: tokens.successTintBg }]}>
                <CheckCircle2 size={18} color={tokens.successTintText} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.successTintText }}>
                    Book Found
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.successTintText }}>
                    ISBN: {scannedBook.isbn}
                  </Text>
                </View>
                <Pressable
                  onPress={() => onSelectBook(scannedBook)}
                  style={[s.detailsPill, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.successTintText }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.successTintText }}>
                    View
                  </Text>
                </Pressable>
              </View>

              <BookSummaryTile
                book={scannedBook}
                resolveAssetUrl={resolveAssetUrl}
                onPress={() => onSelectBook(scannedBook)}
                tokens={tokens}
                subSurface={subSurface}
              />
            </>
          ) : null}

          <PolicySummaryBox policy={policy} tokens={tokens} />
        </View>
      ) : null}

      {/* MANUAL ISSUE (Read-Only Book & Policy Lookup) */}
      {deskTab === "manual" ? (
        <View
          style={[
            s.card,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={s.leftRow}>
            <BookOpen size={18} color={tokens.primary} />
            <Text style={[s.cardTitle, { color: tokens.textPrimary }]}>Catalog Book Lookup</Text>
          </View>

          <View
            style={[
              s.searchBox,
              { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Search size={16} color={tokens.textMuted} />
            <TextInput
              value={bookQuery}
              onChangeText={setBookQuery}
              placeholder="Search book by title, author or ISBN..."
              placeholderTextColor={tokens.textMuted}
              style={[s.searchInput, { color: tokens.textPrimary }]}
            />
          </View>

          <View style={{ gap: 8 }}>
            {filteredBooks.length === 0 ? (
              <Text style={{ fontSize: 12, color: tokens.textMuted, paddingVertical: 8 }}>
                No matching books found.
              </Text>
            ) : (
              filteredBooks.map((book) => (
                <BookSummaryTile
                  key={book.id}
                  book={book}
                  resolveAssetUrl={resolveAssetUrl}
                  onPress={() => onSelectBook(book)}
                  tokens={tokens}
                  subSurface={subSurface}
                />
              ))
            )}
          </View>

          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary, marginTop: 4 }}>
            Borrower Categories (Policy Reference)
          </Text>
          <View style={s.row4}>
            {(["Student", "Teacher", "Staff", "Other"] as const).map((bt) => {
              const active = borrowerType === bt;
              return (
                <Pressable
                  key={bt}
                  onPress={() => setBorrowerType(bt)}
                  style={[
                    s.chip,
                    {
                      flex: 1,
                      alignItems: "center",
                      backgroundColor: active ? tokens.lavenderBg : subSurface,
                      borderColor: active ? tokens.primary : tokens.surfaceBorder,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: active ? tokens.primary : tokens.textPrimary,
                    }}
                  >
                    {bt}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <PolicySummaryBox policy={policy} tokens={tokens} />
        </View>
      ) : null}

      {/* RETURN BOOK (Read-Only Summary & Records) */}
      {deskTab === "return" ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <View
              style={[
                s.returnStat,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={[s.returnIcon, { backgroundColor: tokens.blueTintBg }]}>
                <BookMarked size={17} color={tokens.blueTintText} />
              </View>
              <View>
                <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.textPrimary }}>
                  {workspace.deskSummary.activeLoans}
                </Text>
                <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>Active Loans</Text>
              </View>
            </View>
            <View
              style={[
                s.returnStat,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={[s.returnIcon, { backgroundColor: tokens.successTintBg }]}>
                <Calendar size={17} color={tokens.successTintText} />
              </View>
              <View>
                <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.textPrimary }}>
                  {workspace.deskSummary.dueToday}
                </Text>
                <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>Due Today</Text>
              </View>
            </View>
            <View
              style={[
                s.returnStat,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={[s.returnIcon, { backgroundColor: tokens.warningTintBg }]}>
                <Clock size={17} color={tokens.warningTintText} />
              </View>
              <View>
                <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.textPrimary }}>
                  {workspace.deskSummary.overdueLoans}
                </Text>
                <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>Overdue</Text>
              </View>
            </View>
            <View
              style={[
                s.returnStat,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={[s.returnIcon, { backgroundColor: tokens.lavenderBg }]}>
                <RotateCcw size={17} color={tokens.primary} />
              </View>
              <View>
                <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.textPrimary }}>
                  {workspace.deskSummary.returnedToday}
                </Text>
                <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>Returned Today</Text>
              </View>
            </View>
          </View>

          <View
            style={[
              s.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View
              style={[
                s.searchBox,
                { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Search size={16} color={tokens.textMuted} />
              <TextInput
                value={returnQuery}
                onChangeText={setReturnQuery}
                placeholder="Search by book title, ISBN or Loan ID..."
                placeholderTextColor={tokens.textMuted}
                style={[s.searchInput, { color: tokens.textPrimary }]}
              />
            </View>

            <View style={{ flexDirection: "row", gap: 6 }}>
              {(
                [
                  ["active", `Active (${workspace.loanCounts.active})`],
                  ["overdue", `Overdue (${workspace.loanCounts.overdue})`],
                  ["returned", `Returned (${workspace.loanCounts.returned})`],
                ] as const
              ).map(([k, label]) => {
                const active = returnTab === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setReturnTab(k)}
                    style={[
                      s.chip,
                      {
                        flex: 1,
                        alignItems: "center",
                        backgroundColor: active ? tokens.primary : subSurface,
                        borderColor: active ? tokens.primary : tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "700",
                        color: active ? "#FFFFFF" : tokens.textPrimary,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {returnLoans.length === 0 ? (
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center", paddingVertical: 14 }}>
                No loan records found for this tab.
              </Text>
            ) : (
              <View style={{ gap: 8 }}>
                {returnLoans.map((loan) => (
                  <Pressable
                    key={loan.id}
                    onPress={() => onSelectLoan(loan)}
                    style={[
                      s.fineCard,
                      { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={s.between}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }}>
                          {loan.title}
                        </Text>
                        <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                          {loan.loanCode} · Due {formatShortDate(loan.dueDate)}
                        </Text>
                      </View>
                      <ChevronRight size={16} color={tokens.textMuted} />
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </>
      ) : null}

      {/* Desk Read-Only Lock Notice */}
      <View
        style={[
          s.lockBox,
          { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
        ]}
      >
        <Lock size={15} color={tokens.primary} />
        <Text style={{ flex: 1, fontSize: 11.5, fontWeight: "600", color: tokens.lavenderText }}>
          Issuing, scanning, returning books, and recording fine payments are performed by the Librarian / School Admin (read-only for teachers).
        </Text>
      </View>
    </>
  );
}

function BookSummaryTile({
  book,
  resolveAssetUrl,
  onPress,
  tokens,
  subSurface,
}: {
  book: LibraryPortalBookDTO;
  resolveAssetUrl: (u: string) => string;
  onPress: () => void;
  tokens: Tokens;
  subSurface: string;
}) {
  const isAvail = book.availableCopies > 0;
  return (
    <Pressable
      onPress={onPress}
      style={[
        s.fineCard,
        { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
      ]}
    >
      <View style={s.rowStart10}>
        <CoverThumb
          coverUrl={book.coverUrl}
          title={book.title}
          resolveAssetUrl={resolveAssetUrl}
          style={s.fineCover}
        />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }} numberOfLines={1}>
            {book.title}
          </Text>
          <Text style={{ fontSize: 11.5, color: tokens.textMuted }} numberOfLines={1}>
            {book.author}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
            <View
              style={[
                s.tag,
                { backgroundColor: isAvail ? tokens.successTintBg : tokens.warningTintBg },
              ]}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "700",
                  color: isAvail ? tokens.successTintText : tokens.warningTintText,
                }}
              >
                {isAvail ? "Available" : "Issued"} ({book.availableCopies}/{book.totalCopies})
              </Text>
            </View>
            <View style={[s.tag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.primary }}>
                Shelf {book.shelf} · Rack {book.rack}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function PolicySummaryBox({
  policy,
  tokens,
}: {
  policy: LibraryPortalFinePolicyDTO;
  tokens: Tokens;
}) {
  return (
    <View
      style={[
        s.lockBox,
        { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
      ]}
    >
      <Info size={15} color={tokens.primary} />
      <Text style={{ flex: 1, fontSize: 11.5, color: tokens.lavenderText, fontWeight: "600" }}>
        Loan Period: {policy.loanPeriodDays} Days · Max Books: {policy.maxActiveLoans} · Renewals: Up to {policy.maxRenewals} times
      </Text>
    </View>
  );
}

export function FinePolicyModal({
  visible,
  policy,
  onClose,
  tokens,
  subSurface,
}: {
  visible: boolean;
  policy: LibraryPortalFinePolicyDTO;
  onClose: () => void;
  tokens: Tokens;
  subSurface: string;
}) {
  const rate = formatInrFromPaise(policy.lateFeePerDayPaise);
  const cap = formatInrFromPaise(policy.maxLateCapPaise);
  const rules = [
    {
      title: "1. Late Return Fines",
      body: `Chargeable late days equal Actual Return Date minus Due Date minus the ${policy.gracePeriodDays}-day grace period, billed at ${rate} per day up to a ${cap} maximum cap per book.`,
    },
    {
      title: "2. Damaged & Missing Pages",
      body: "Minor cover or binding damage is assessed by the librarian based on repair cost. Severe damage or torn pages may incur up to full replacement cost.",
    },
    {
      title: "3. Lost Book Replacement",
      body: "Lost books require either a new identical edition copy or full replacement value as listed in the school library catalog.",
    },
    {
      title: "4. Payment Deadlines & Waivers",
      body: `Fines are due within ${policy.paymentDueDays} days of assessment. Only authorized librarians or school administrators may approve fine waivers or adjustments.`,
    },
    {
      title: "5. Dispute & Appeal Procedure",
      body: `Teachers may appeal a fine through the Librarian / School Admin within ${policy.disputeWindowDays} days of fine assessment.`,
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View
          style={[
            s.sheetLarge,
            { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <LinearGradient
            colors={tokens.headerGradient}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={s.sheetHero}
          >
            <View style={s.between}>
              <View>
                <Text style={s.heroTitle}>Library Fine Policy</Text>
                <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.88)" }}>
                  School library fine rates & guidelines
                </Text>
              </View>
              <Pressable onPress={onClose} accessibilityLabel="Close" style={s.heroClose}>
                <X size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          </LinearGradient>

          <ScrollView contentContainerStyle={s.sheetBody}>
            <View
              style={[
                s.card,
                s.row3,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <MiniStatCard
                label="Late Return"
                value={`${rate}/day`}
                bg={tokens.lavenderBg}
                fg={tokens.primary}
                textColor={tokens.textPrimary}
              />
              <MiniStatCard
                label="Grace Period"
                value={`${policy.gracePeriodDays} Day`}
                bg={tokens.warningTintBg}
                fg={tokens.warningTintText}
                textColor={tokens.textPrimary}
              />
              <MiniStatCard
                label="Max Late Cap"
                value={cap}
                bg={tokens.blueTintBg}
                fg={tokens.blueTintText}
                textColor={tokens.textPrimary}
              />
            </View>

            <View
              style={[
                s.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              {rules.map((r) => (
                <View
                  key={r.title}
                  style={[
                    s.ruleBox,
                    { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }}>
                    {r.title}
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.textSecondary, marginTop: 3, lineHeight: 17 }}>
                    {r.body}
                  </Text>
                </View>
              ))}
            </View>

            <View
              style={[
                s.lockBox,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Lock size={15} color={tokens.primary} />
              <Text style={{ flex: 1, fontSize: 11.5, fontWeight: "600", color: tokens.lavenderText }}>
                Read-only policy configured by ScholoNix School Administration.
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function FineDetailsModal({
  fine,
  onClose,
  resolveAssetUrl,
  tokens,
  subSurface,
}: {
  fine: LibraryPortalFineDTO | null;
  onClose: () => void;
  resolveAssetUrl: (u: string) => string;
  tokens: Tokens;
  subSurface: string;
}) {
  const [receiptOpen, setReceiptOpen] = useState(false);

  return (
    <Modal visible={Boolean(fine)} transparent animationType="slide" onRequestClose={onClose}>
      {fine ? (
        <View style={s.backdrop}>
          <View
            style={[
              s.sheetLarge,
              { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <LinearGradient
              colors={tokens.headerGradient}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={s.sheetHero}
            >
              <View style={s.between}>
                <View>
                  <Text style={s.heroTitle}>Fine Details</Text>
                  <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.88)" }}>
                    Transaction {fine.fineCode}
                  </Text>
                </View>
                <Pressable onPress={onClose} accessibilityLabel="Close" style={s.heroClose}>
                  <X size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </LinearGradient>

            <ScrollView contentContainerStyle={s.sheetBody}>
              {/* Book Summary */}
              <View
                style={[
                  s.card,
                  s.rowStart10,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <CoverThumb
                  coverUrl={fine.coverUrl}
                  title={fine.bookTitle}
                  resolveAssetUrl={resolveAssetUrl}
                  style={s.detailCover}
                />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                    {fine.bookTitle}
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.textMuted }}>{fine.author}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    <View style={[s.tag, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.primary }}>
                        {fine.category}
                      </Text>
                    </View>
                    <View
                      style={[
                        s.tag,
                        {
                          backgroundColor: fine.paid
                            ? tokens.successTintBg
                            : tokens.warningTintBg,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: "700",
                          color: fine.paid
                            ? tokens.successTintText
                            : tokens.warningTintText,
                        }}
                      >
                        {fine.paid ? "Paid" : "Pending"}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                    ISBN: {fine.isbn}
                  </Text>
                </View>
              </View>

              {/* Payment Summary */}
              <View
                style={[
                  s.card,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={[s.cardTitle, { color: tokens.textPrimary }]}>
                  Fine & Payment Summary
                </Text>
                <View
                  style={[
                    s.ruleBox,
                    { backgroundColor: subSurface, borderColor: tokens.surfaceBorder, gap: 7 },
                  ]}
                >
                  <KvLine label="Fine Transaction ID" value={fine.fineCode} tokens={tokens} />
                  <KvLine label="Loan Reference" value={fine.loanCode} tokens={tokens} />
                  <KvLine
                    label="Assessed Fine"
                    value={formatInrFromPaise(fine.amountPaise)}
                    tokens={tokens}
                  />
                  <KvLine
                    label="Amount Paid"
                    value={formatInrFromPaise(fine.paidAmountPaise)}
                    valueColor={tokens.successTintText}
                    tokens={tokens}
                  />
                  <KvLine
                    label="Outstanding Balance"
                    value={formatInrFromPaise(fine.outstandingAmountPaise)}
                    valueColor={fine.outstandingAmountPaise > 0 ? tokens.pinkTintText : tokens.textPrimary}
                    tokens={tokens}
                  />
                  <KvLine
                    label="Payment Method"
                    value={fine.paymentMethod || "Pending"}
                    tokens={tokens}
                  />
                  <KvLine
                    label="Payment Reference"
                    value={fine.paymentRef || "—"}
                    valueColor={tokens.primary}
                    tokens={tokens}
                  />
                  <Text style={{ fontSize: 11.5, color: tokens.textMuted, marginTop: 2 }}>
                    {fine.calculationLabel}
                  </Text>
                </View>

                {fine.paid ? (
                  <Pressable onPress={() => setReceiptOpen(true)}>
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={s.primaryBtn}
                    >
                      <Receipt size={16} color="#FFFFFF" />
                      <Text style={s.primaryBtnText}>View Receipt</Text>
                    </LinearGradient>
                  </Pressable>
                ) : null}
              </View>

              {/* Timeline */}
              <View
                style={[
                  s.card,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={[s.cardTitle, { color: tokens.textPrimary }]}>Fine Timeline</Text>
                {fine.timeline.map((step, idx) => {
                  const isErr = step.step.toLowerCase().includes("pending");
                  return (
                    <View
                      key={`${step.step}-${idx}`}
                      style={[
                        s.timelineRow,
                        { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View
                        style={[
                          s.timelineIcon,
                          {
                            backgroundColor: isErr
                              ? tokens.warningTintBg
                              : tokens.successTintBg,
                          },
                        ]}
                      >
                        {isErr ? (
                          <AlertTriangle size={14} color={tokens.warningTintText} />
                        ) : (
                          <CheckCircle2 size={14} color={tokens.successTintText} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                          {step.step}
                        </Text>
                        <Text style={{ fontSize: 11, color: tokens.textMuted }}>{step.date}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Dispute History */}
              <View
                style={[
                  s.card,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={[s.cardTitle, { color: tokens.textPrimary }]}>
                  Dispute & Appeal History
                </Text>
                {fine.disputes.length === 0 ? (
                  <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                    No disputes have been raised for this fine transaction.
                  </Text>
                ) : (
                  fine.disputes.map((d) => (
                    <View
                      key={d.id}
                      style={[
                        s.ruleBox,
                        { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={s.between}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                          {d.category}
                        </Text>
                        <View
                          style={[
                            s.tag,
                            {
                              backgroundColor:
                                d.status === "Resolved"
                                  ? tokens.successTintBg
                                  : d.status === "Rejected"
                                    ? tokens.pinkTintBg
                                    : tokens.warningTintBg,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 10.5,
                              fontWeight: "700",
                              color:
                                d.status === "Resolved"
                                  ? tokens.successTintText
                                  : d.status === "Rejected"
                                    ? tokens.pinkTintText
                                    : tokens.warningTintText,
                            }}
                          >
                            {d.status}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 12, color: tokens.textSecondary, marginTop: 3 }}>
                        {d.description}
                      </Text>
                      {d.resolutionRemarks ? (
                        <Text style={{ fontSize: 11, color: tokens.textMuted, marginTop: 3 }}>
                          Review: {d.resolutionRemarks}
                        </Text>
                      ) : null}
                    </View>
                  ))
                )}
                <View
                  style={[
                    s.lockBox,
                    { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Lock size={14} color={tokens.primary} />
                  <Text style={{ flex: 1, fontSize: 11, color: tokens.lavenderText, fontWeight: "600" }}>
                    Fine payments & dispute resolutions are processed by the Librarian / School Admin.
                  </Text>
                </View>
              </View>
            </ScrollView>

            {/* Inner Receipt Dialog */}
            <Modal
              visible={receiptOpen}
              transparent
              animationType="fade"
              onRequestClose={() => setReceiptOpen(false)}
            >
              <View style={s.backdrop}>
                <View
                  style={[
                    s.sheetCompact,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={s.between}>
                    <View style={s.leftRow}>
                      <Receipt size={18} color={tokens.primary} />
                      <Text style={[s.cardTitle, { color: tokens.textPrimary }]}>
                        Payment Receipt
                      </Text>
                    </View>
                    <Pressable onPress={() => setReceiptOpen(false)}>
                      <XCircle size={20} color={tokens.textPrimary} />
                    </Pressable>
                  </View>
                  <View
                    style={[
                      s.ruleBox,
                      { backgroundColor: subSurface, borderColor: tokens.surfaceBorder, gap: 7 },
                    ]}
                  >
                    <KvLine label="Receipt For" value={fine.bookTitle} tokens={tokens} />
                    <KvLine label="Transaction ID" value={fine.fineCode} tokens={tokens} />
                    <KvLine label="Paid Amount" value={formatInrFromPaise(fine.paidAmountPaise)} valueColor={tokens.successTintText} tokens={tokens} />
                    <KvLine label="Payment Date" value={formatShortDate(fine.paymentDate)} tokens={tokens} />
                    <KvLine label="Method" value={fine.paymentMethod || "—"} tokens={tokens} />
                    <KvLine label="Reference" value={fine.paymentRef || "—"} valueColor={tokens.primary} tokens={tokens} />
                  </View>
                  <Text style={{ fontSize: 11, color: tokens.textMuted, textAlign: "center" }}>
                    Official ScholoNix Library Payment Receipt
                  </Text>
                </View>
              </View>
            </Modal>
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

function KvLine({
  label,
  value,
  valueColor,
  tokens,
}: {
  label: string;
  value: string;
  valueColor?: string;
  tokens: Tokens;
}) {
  return (
    <View style={s.between}>
      <Text style={{ fontSize: 12, color: tokens.textMuted }}>{label}</Text>
      <Text
        style={{
          fontSize: 12,
          fontWeight: "700",
          color: valueColor ?? tokens.textPrimary,
          textAlign: "right",
          flexShrink: 1,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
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
  cardTitle: { fontSize: 14.5, fontWeight: "800" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  leftRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowStart10: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  row4: { flexDirection: "row", gap: 6 },
  row3: { flexDirection: "row", gap: 8 },
  statMini: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  policyBanner: { flexDirection: "row", alignItems: "center", gap: 10 },
  policyIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  tabsCard: { flexDirection: "row", borderRadius: 16, borderWidth: 1, padding: 5, gap: 4 },
  tabPill: { borderRadius: 11, paddingVertical: 8, alignItems: "center", justifyContent: "center" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  tag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  emptyBox: { paddingVertical: 22, alignItems: "center", gap: 6 },
  fineCard: { borderRadius: 14, borderWidth: 1, padding: 11, gap: 8 },
  fineCover: { width: 52, height: 70, borderRadius: 8 },
  fineFooter: {
    borderTopWidth: 1,
    paddingTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  detailsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pageBtn: { width: 30, height: 30, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  scannerFrame: {
    borderRadius: 16,
    backgroundColor: "#0E1338",
    padding: 18,
    alignItems: "center",
    gap: 10,
  },
  scannerBox: {
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.75)",
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  scannerIsbn: { color: "#FFFFFF", fontSize: 13, fontWeight: "800", letterSpacing: 0.6 },
  scannerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    backgroundColor: "rgba(104,21,245,0.85)",
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  foundBanner: {
    borderRadius: 12,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  returnStat: {
    width: "48%",
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  returnIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  lockBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backdrop: { flex: 1, backgroundColor: "rgba(8,11,36,0.58)", justifyContent: "flex-end" },
  sheetLarge: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    maxHeight: "90%",
    overflow: "hidden",
  },
  sheetCompact: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
    gap: 12,
  },
  sheetHero: { paddingHorizontal: 16, paddingVertical: 14 },
  sheetBody: { padding: 16, gap: 12, paddingBottom: 32 },
  heroTitle: { color: "#FFFFFF", fontSize: 19, fontWeight: "800" },
  heroClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(165,43,255,0.42)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  detailCover: { width: 70, height: 96, borderRadius: 10 },
  ruleBox: { borderRadius: 12, borderWidth: 1, padding: 11 },
  sortRow: { borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  timelineIcon: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
