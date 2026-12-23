import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import { useTranslation } from "react-i18next";
import {
  Archive,
  Bus,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  Download,
  FileText,
  Filter,
  Megaphone,
  MoreVertical,
  Search,
  Share2,
  Star,
  Tag,
  Trophy,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type CircularAttachmentDTO,
  type CircularItemDTO,
  type CircularsTabKey,
  type CircularsWorkspaceResponse,
} from "@scholonix/mobile-shared";

type CircView =
  | { kind: "list" }
  | { kind: "details"; circularId: string }
  | { kind: "preview"; circular: CircularItemDTO; attachment: CircularAttachmentDTO };

export interface TeacherCircularsViewProps {
  mode: "light" | "dark";
  workspace: CircularsWorkspaceResponse | null;
  loading?: boolean;
  errorText?: string | null;
  filters: {
    tab: CircularsTabKey;
    academicYear: string;
    department: string;
    status: string;
    priority: string;
    search: string;
    page: number;
    pageSize: number;
  };
  onChangeFilters: (next: Partial<TeacherCircularsViewProps["filters"]>) => void;
  onRefresh: () => void;
  onMarkRead: (circularId: string) => Promise<void>;
  onAcknowledge: (circularId: string) => Promise<void>;
  onOpenAssetUrl: (url: string) => void;
  onShareLink: (title: string, refCode: string) => void;
  resolveAssetUrl: (url: string) => string;
}

export function TeacherCircularsView(props: TeacherCircularsViewProps) {
  const { mode, workspace, loading, errorText, filters } = props;
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [view, setView] = useState<CircView>({ kind: "list" });
  const [filterOpen, setFilterOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewZoom, setPreviewZoom] = useState<100 | 125>(100);

  const [draftStatus, setDraftStatus] = useState(filters.status);
  const [draftPriority, setDraftPriority] = useState(filters.priority);

  const flash = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2600);
  };

  const openDetails = (circ: CircularItemDTO) => {
    setMenuOpen(false);
    setView({ kind: "details", circularId: circ.id });
    if (!circ.isReadByMe) {
      void props.onMarkRead(circ.id).catch(() => undefined);
    }
  };

  const activeCircular: CircularItemDTO | null =
    view.kind === "details"
      ? (workspace?.circulars ?? []).find((c) => c.id === view.circularId) ?? null
      : null;

  const stats = workspace?.stats ?? { total: 0, active: 0, expiringSoon: 0, archived: 0 };
  const pagination = workspace?.pagination ?? { page: 1, pageSize: 5, total: 0, totalPages: 1 };

  const renderHero = (
    title: string,
    subtitle: string | null,
    icon: React.ReactNode,
    showBack = false,
    rightSlot?: React.ReactNode,
  ) => (
    <LinearGradient
      colors={["#080B63", "#1535D9", "#6815F5"]}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={styles.hero}
    >
      <View style={styles.heroRow}>
        <View style={styles.heroIconBox}>{icon}</View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={styles.heroTitle}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={styles.heroSub}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {rightSlot}
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => {
              setMenuOpen(false);
              if (view.kind === "preview") {
                setView({ kind: "details", circularId: view.circular.id });
              } else {
                setView({ kind: "list" });
              }
            }}
            style={styles.heroBtn}
          >
            <X size={20} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
    </LinearGradient>
  );

  // =========================================================================
  // SCREEN 3: CIRCULAR ATTACHMENT PREVIEW
  // =========================================================================
  if (view.kind === "preview") {
    const { circular, attachment } = view;
    const totalPages = Math.max(1, circular.pageCount || 3);
    const isImage = ["jpg", "jpeg", "png"].includes(attachment.extension.toLowerCase());
    const isPdf = attachment.extension.toLowerCase() === "pdf";
    const resolvedUrl = attachment.previewUrl ? props.resolveAssetUrl(attachment.previewUrl) : null;

    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHero(
          t("circulars.previewTitle", "Attachment Preview"),
          `${attachment.name}${attachment.sizeKb ? ` • ${attachment.sizeKb >= 1024 ? `${(attachment.sizeKb / 1024).toFixed(1)} MB` : `${attachment.sizeKb} KB`}` : ""}`,
          <FileText size={22} color="#FFFFFF" />,
          true,
        )}

        <ScrollView contentContainerStyle={styles.bodyContent}>
          <View
            style={[
              styles.controlsBar,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Pressable
                accessibilityLabel="Previous page"
                onPress={() => setPreviewPage((p) => Math.max(1, p - 1))}
                style={[styles.controlBtn, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}
              >
                <ChevronLeft size={16} color={tokens.textPrimary} />
              </Pressable>
              <Text style={{ color: tokens.textPrimary, fontSize: 12, fontWeight: "700" }}>
                Page {previewPage} of {totalPages}
              </Text>
              <Pressable
                accessibilityLabel="Next page"
                onPress={() => setPreviewPage((p) => Math.min(totalPages, p + 1))}
                style={[styles.controlBtn, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}
              >
                <ChevronRight size={16} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <Pressable
              onPress={() => setPreviewZoom((z) => (z === 100 ? 125 : 100))}
              style={[styles.zoomPill, { backgroundColor: tokens.lavenderBg }]}
            >
              <Text style={{ color: tokens.primary, fontSize: 12, fontWeight: "700" }}>
                {previewZoom}%
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.previewHeader, { borderBottomColor: tokens.surfaceBorder }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "700" }}>
                  {circular.department.toUpperCase()} • SCHOLONIX
                </Text>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary, marginTop: 2 }]}>
                  {circular.title}
                </Text>
              </View>
              <View style={[styles.miniPill, { backgroundColor: tokens.lavenderBg }]}>
                <Text style={{ color: tokens.primary, fontSize: 10, fontWeight: "700" }}>
                  {circular.circularNumber}
                </Text>
              </View>
            </View>

            {isImage && resolvedUrl ? (
              <Image
                accessibilityLabel={attachment.name}
                source={{ uri: resolvedUrl }}
                style={{ width: "100%", height: previewZoom === 125 ? 420 : 320, borderRadius: 12 }}
                resizeMode="contain"
              />
            ) : isPdf && Platform.OS === "web" && resolvedUrl ? (
              <View style={{ height: previewZoom === 125 ? 500 : 380, borderRadius: 12, overflow: "hidden" }}>
                <iframe
                  title={attachment.name}
                  src={`${resolvedUrl}#page=${previewPage}`}
                  style={{ width: "100%", height: "100%", border: 0 }}
                />
              </View>
            ) : (
              <Text
                style={[
                  styles.bodyCopy,
                  { color: tokens.textPrimary, fontSize: previewZoom === 125 ? 16 : 14 },
                ]}
              >
                {circular.body}
              </Text>
            )}
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              style={[
                styles.secondaryBtn,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
              onPress={() => {
                props.onShareLink(attachment.name, circular.circularNumber);
                flash(true, "Secure circular file link copied.");
              }}
            >
              <Share2 size={16} color={tokens.primary} />
              <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "700" }}>
                {t("circulars.shareFile", "Share File")}
              </Text>
            </Pressable>
            <Pressable
              style={{ flex: 1 }}
              onPress={() => {
                if (attachment.downloadUrl) {
                  props.onOpenAssetUrl(attachment.downloadUrl);
                  flash(true, `${attachment.name} download started.`);
                }
              }}
            >
              <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtn}>
                <Download size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {t("circulars.downloadPdf", "Download PDF")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>

          {toast ? (
            <View
              style={[
                styles.toast,
                { backgroundColor: toast.ok ? tokens.successTintBg : tokens.pinkTintBg },
              ]}
            >
              <Text style={{ color: toast.ok ? tokens.successTintText : tokens.pinkTintText, fontSize: 12, fontWeight: "600" }}>
                {toast.text}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  // =========================================================================
  // SCREEN 2: CIRCULAR DETAILS
  // =========================================================================
  if (view.kind === "details" && activeCircular) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHero(
          t("circulars.detailsTitle", "Circular Details"),
          `${activeCircular.circularNumber} • ${activeCircular.department}`,
          <FileText size={22} color="#FFFFFF" />,
          true,
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Pressable
              accessibilityLabel="Share circular"
              onPress={() => {
                props.onShareLink(activeCircular.title, activeCircular.circularNumber);
                flash(true, "Circular link copied for authorized school sharing.");
              }}
              style={styles.heroBtn}
            >
              <Share2 size={18} color="#FFFFFF" />
            </Pressable>
            <Pressable
              accessibilityLabel="More options"
              onPress={() => setMenuOpen((v) => !v)}
              style={styles.heroBtn}
            >
              <MoreVertical size={18} color="#FFFFFF" />
            </Pressable>
          </View>,
        )}

        {menuOpen ? (
          <View
            style={[
              styles.dropdown,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Pressable
              style={styles.dropdownItem}
              onPress={() => {
                setMenuOpen(false);
                void props
                  .onAcknowledge(activeCircular.id)
                  .then(() => flash(true, "Formal circular acknowledgment recorded."))
                  .catch((e) => flash(false, e instanceof Error ? e.message : "Failed."));
              }}
            >
              <Text style={[styles.dropdownText, { color: tokens.textPrimary }]}>
                {t("circulars.acknowledge", "Acknowledge Circular")}
              </Text>
            </Pressable>
            <View style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                {t("circulars.readOnlyHint", "Official circulars are read-only for teachers.")}
              </Text>
            </View>
          </View>
        ) : null}

        <ScrollView contentContainerStyle={styles.bodyContent}>
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <View style={[styles.pillBadge, { backgroundColor: tokens.pinkTintBg }]}>
                  <Text style={{ color: tokens.pinkTintText, fontSize: 11, fontWeight: "700" }}>
                    {activeCircular.priority === "NORMAL" ? "Official" : activeCircular.priority}
                  </Text>
                </View>
                <View style={[styles.pillBadge, { backgroundColor: tokens.lavenderBg }]}>
                  <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "700" }}>
                    {activeCircular.department}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.pillBadge,
                  { backgroundColor: tokens.successTintBg },
                ]}
              >
                <Text style={{ color: tokens.successTintText, fontSize: 11, fontWeight: "700" }}>
                  {activeCircular.isAcknowledgedByMe
                    ? t("circulars.acknowledged", "Acknowledged")
                    : activeCircular.isReadByMe
                      ? "Read"
                      : "Unread"}
                </Text>
              </View>
            </View>

            <Text style={[styles.detailTitle, { color: tokens.textPrimary }]}>
              {activeCircular.circularNumber} – {activeCircular.title}
            </Text>
            <Text style={[styles.bodyCopy, { color: tokens.textPrimary }]}>
              {activeCircular.body}
            </Text>
          </View>

          {activeCircular.attachments.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Attachments ({activeCircular.attachments.length})
              </Text>
              {activeCircular.attachments.map((att) => (
                <View
                  key={att.id}
                  style={[
                    styles.attCard,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View
                    style={[
                      styles.iconTile,
                      {
                        backgroundColor:
                          att.extension === "pdf" ? tokens.pinkTintBg : tokens.blueTintBg,
                      },
                    ]}
                  >
                    <FileText
                      size={18}
                      color={att.extension === "pdf" ? tokens.pinkTintText : tokens.blueTintText}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      {att.name}
                    </Text>
                    <Text style={[styles.cardSub, { color: tokens.textSecondary }]}>
                      {att.extension.toUpperCase()}
                      {att.sizeKb ? ` • ${att.sizeKb >= 1024 ? `${(att.sizeKb / 1024).toFixed(1)} MB` : `${att.sizeKb} KB`}` : ""}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setPreviewPage(1);
                      setPreviewZoom(100);
                      setView({ kind: "preview", circular: activeCircular, attachment: att });
                    }}
                    style={[
                      styles.previewChipBtn,
                      { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text style={{ color: tokens.textPrimary, fontSize: 11, fontWeight: "700" }}>
                      Preview
                    </Text>
                  </Pressable>
                  {att.downloadUrl ? (
                    <Pressable onPress={() => props.onOpenAssetUrl(att.downloadUrl!)}>
                      <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.dlCircleBtn}>
                        <Download size={15} color="#FFFFFF" />
                      </LinearGradient>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          <View
            style={[
              styles.metaGrid,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>
                Issuing Department
              </Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeCircular.department}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>
                Circular Status
              </Text>
              <Text style={[styles.metaValue, { color: tokens.successTintText }]}>
                {activeCircular.statusLabel}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>
                Published Date
              </Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeCircular.publishDate}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>
                Effective / Expiry
              </Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeCircular.validUntil || "Ongoing"}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Published By</Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeCircular.publishedBy}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>
                Target Audience
              </Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeCircular.applicableTo}
              </Text>
            </View>
          </View>

          {toast ? (
            <View
              style={[
                styles.toast,
                { backgroundColor: toast.ok ? tokens.successTintBg : tokens.pinkTintBg },
              ]}
            >
              <Text style={{ color: toast.ok ? tokens.successTintText : tokens.pinkTintText, fontSize: 12, fontWeight: "600" }}>
                {toast.text}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  // =========================================================================
  // SCREEN 1: CIRCULARS LIST
  // =========================================================================
  const statCards: Array<{
    key: CircularsTabKey;
    label: string;
    value: number;
    tintBg: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "all",
      label: t("circulars.total", "Total Circulars"),
      value: stats.total,
      tintBg: tokens.lavenderBg,
      icon: <FileText size={16} color={tokens.primary} />,
    },
    {
      key: "active",
      label: t("circulars.active", "Active"),
      value: stats.active,
      tintBg: tokens.successTintBg,
      icon: <CheckCircle2 size={16} color={tokens.successTintText} />,
    },
    {
      key: "expiring",
      label: t("circulars.expiringSoon", "Expiring Soon"),
      value: stats.expiringSoon,
      tintBg: tokens.warningTintBg,
      icon: <Clock size={16} color={tokens.warningTintText} />,
    },
    {
      key: "archived",
      label: t("circulars.archived", "Archived"),
      value: stats.archived,
      tintBg: tokens.pinkTintBg,
      icon: <Archive size={16} color={tokens.pinkTintText} />,
    },
  ];

  const tabs: Array<{ key: CircularsTabKey; label: string }> = [
    { key: "all", label: t("circulars.tabAll", "All Circulars") },
    { key: "active", label: t("circulars.active", "Active") },
    { key: "expiring", label: t("circulars.expiringSoon", "Expiring Soon") },
    { key: "archived", label: t("circulars.archived", "Archived") },
  ];

  const renderDeptIcon = (dept: string, color: string) => {
    const d = dept.toLowerCase();
    if (d.includes("transport")) return <Bus size={20} color={color} />;
    if (d.includes("event") || d.includes("sport")) return <Trophy size={20} color={color} />;
    if (d.includes("academic")) return <Megaphone size={20} color={color} />;
    return <FileText size={20} color={color} />;
  };

  const circulars = workspace?.circulars ?? [];
  const startIdx = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
  const endIdx = Math.min(pagination.page * pagination.pageSize, pagination.total);

  return (
    <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
      {renderHero(t("circulars.title", "Circulars"), null, <FileText size={22} color="#FFFFFF" />)}

      <ScrollView contentContainerStyle={styles.listContent}>
        {/* 4 Summary Stat Cards */}
        <View style={styles.statsGrid}>
          {statCards.map((s) => (
            <Pressable
              key={s.key}
              onPress={() => props.onChangeFilters({ tab: s.key, page: 1 })}
              style={[
                styles.statCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={[styles.statIconWrap, { backgroundColor: s.tintBg }]}>{s.icon}</View>
              <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{s.value}</Text>
              <Text numberOfLines={1} style={[styles.statLabel, { color: tokens.textSecondary }]}>
                {s.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* 4 Status Pill Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={[
            styles.tabBar,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          {tabs.map((tab) => {
            const active = filters.tab === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => props.onChangeFilters({ tab: tab.key, page: 1 })}
              >
                {active ? (
                  <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.tabActive}>
                    <Text style={styles.tabTextActive}>{tab.label}</Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.tabIdle}>
                    <Text style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                      {tab.label}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Academic Session & Department Selectors */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => {
              const years = workspace?.filterOptions.academicYears ?? ["2026-2027", "2025-2026"];
              const idx = years.indexOf(filters.academicYear);
              props.onChangeFilters({
                academicYear: years[(idx + 1) % years.length] ?? "2026-2027",
                page: 1,
              });
            }}
            style={[
              styles.selectorCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.selectorText, { color: tokens.textPrimary }]}>
              {filters.academicYear.replace("-", " – ")}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              const depts = ["ALL", ...(workspace?.filterOptions.departments ?? [])];
              const idx = depts.indexOf(filters.department);
              props.onChangeFilters({
                department: depts[(idx + 1) % depts.length] ?? "ALL",
                page: 1,
              });
            }}
            style={[
              styles.selectorCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text numberOfLines={1} style={[styles.selectorText, { color: tokens.textPrimary }]}>
              {filters.department === "ALL" ? "All Departments" : filters.department}
            </Text>
          </Pressable>
        </View>

        {/* Search & Filter Row */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View
            style={[
              styles.searchWrap,
              {
                flex: 1,
                backgroundColor: tokens.surfaceCard,
                borderColor: tokens.surfaceBorder,
              },
            ]}
          >
            <Search size={16} color={tokens.textSecondary} />
            <TextInput
              value={filters.search}
              onChangeText={(txt) => props.onChangeFilters({ search: txt, page: 1 })}
              placeholder="Search circulars by title, number or keyword..."
              placeholderTextColor={tokens.textSecondary}
              style={[styles.searchInput, { color: tokens.textPrimary }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open advanced filters"
            onPress={() => {
              setDraftStatus(filters.status);
              setDraftPriority(filters.priority);
              setFilterOpen(true);
            }}
          >
            <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.filterBtn}>
              <Filter size={18} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
        </View>

        {loading && !workspace ? (
          <ActivityIndicator color={tokens.primary} style={{ marginVertical: 20 }} />
        ) : null}

        {errorText ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.pinkTintBg },
            ]}
          >
            <View style={[styles.emptyIconCircle, { backgroundColor: tokens.pinkTintBg }]}>
              <CloudOff size={22} color={tokens.pinkTintText} />
            </View>
            <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
              Unable to load circulars
            </Text>
            <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>{errorText}</Text>
            <Pressable onPress={props.onRefresh}>
              <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>Retry</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}

        {!errorText
          ? circulars.map((c) => {
              const badgeBg =
                c.statusLabel === "Important"
                  ? tokens.pinkTintBg
                  : c.statusLabel === "Expiring Soon"
                    ? tokens.warningTintBg
                    : c.statusLabel === "Archived"
                      ? tokens.canvasBg
                      : tokens.successTintBg;
              const badgeColor =
                c.statusLabel === "Important"
                  ? tokens.pinkTintText
                  : c.statusLabel === "Expiring Soon"
                    ? tokens.warningTintText
                    : c.statusLabel === "Archived"
                      ? tokens.textSecondary
                      : tokens.successTintText;
              const iconBg =
                c.statusLabel === "Important"
                  ? tokens.lavenderBg
                  : c.statusLabel === "Expiring Soon"
                    ? tokens.successTintBg
                    : c.statusLabel === "Archived"
                      ? tokens.pinkTintBg
                      : tokens.blueTintBg;
              const iconColor =
                c.statusLabel === "Important"
                  ? tokens.primary
                  : c.statusLabel === "Expiring Soon"
                    ? tokens.successTintText
                    : c.statusLabel === "Archived"
                      ? tokens.pinkTintText
                      : tokens.blueTintText;

              return (
                <Pressable
                  key={c.id}
                  onPress={() => openDetails(c)}
                  style={[
                    styles.circCard,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.iconTile, { backgroundColor: iconBg }]}>
                    {renderDeptIcon(c.department, iconColor)}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.rowBetween}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                        {!c.isReadByMe ? (
                          <View style={[styles.unreadDot, { backgroundColor: tokens.primary }]} />
                        ) : null}
                        <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary, flex: 1 }]}>
                          {c.circularNumber} – {c.title}
                        </Text>
                      </View>
                      <View style={[styles.miniPill, { backgroundColor: badgeBg, flexDirection: "row", alignItems: "center", gap: 3 }]}>
                        {c.statusLabel === "Important" ? (
                          <Star size={10} color={badgeColor} />
                        ) : null}
                        <Text style={{ color: badgeColor, fontSize: 10, fontWeight: "700" }}>
                          {c.statusLabel}
                        </Text>
                      </View>
                    </View>
                    <Text numberOfLines={1} style={[styles.cardSub, { color: tokens.textSecondary, marginTop: 2 }]}>
                      {c.body}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 5 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Calendar size={12} color={tokens.textSecondary} />
                        <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                          {c.publishDate}
                        </Text>
                      </View>
                      <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>|</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Tag size={12} color={tokens.textSecondary} />
                        <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                          {c.department}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <ChevronRight size={18} color={tokens.primary} />
                </Pressable>
              );
            })
          : null}

        {!loading && !errorText && circulars.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
              <FileText size={22} color={tokens.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
              {t("circulars.emptyTitle", "No Results Found")}
            </Text>
            <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
              {t("circulars.emptyBody", "Try another search term or adjust your filters.")}
            </Text>
            <Pressable
              onPress={() =>
                props.onChangeFilters({
                  tab: "all",
                  department: "ALL",
                  status: "ALL",
                  priority: "ALL",
                  search: "",
                  page: 1,
                })
              }
            >
              <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>Reset Filters</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}

        {/* Pagination Bar */}
        {pagination.total > 0 ? (
          <View style={styles.paginationRow}>
            <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
              Showing {startIdx} – {endIdx} of {pagination.total} circulars
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Pressable
                disabled={pagination.page <= 1}
                onPress={() => props.onChangeFilters({ page: Math.max(1, pagination.page - 1) })}
                style={[
                  styles.pageBtn,
                  {
                    backgroundColor: tokens.surfaceCard,
                    borderColor: tokens.surfaceBorder,
                    opacity: pagination.page <= 1 ? 0.4 : 1,
                  },
                ]}
              >
                <ChevronLeft size={14} color={tokens.textPrimary} />
              </Pressable>
              {Array.from({ length: Math.min(4, pagination.totalPages) }, (_, i) => i + 1).map(
                (p) => {
                  const active = p === pagination.page;
                  return (
                    <Pressable key={p} onPress={() => props.onChangeFilters({ page: p })}>
                      {active ? (
                        <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.pageBtnActive}>
                          <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}>
                            {p}
                          </Text>
                        </LinearGradient>
                      ) : (
                        <View
                          style={[
                            styles.pageBtn,
                            {
                              backgroundColor: tokens.surfaceCard,
                              borderColor: tokens.surfaceBorder,
                            },
                          ]}
                        >
                          <Text style={{ color: tokens.textPrimary, fontSize: 11, fontWeight: "600" }}>
                            {p}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                },
              )}
              <Pressable
                disabled={pagination.page >= pagination.totalPages}
                onPress={() =>
                  props.onChangeFilters({
                    page: Math.min(pagination.totalPages, pagination.page + 1),
                  })
                }
                style={[
                  styles.pageBtn,
                  {
                    backgroundColor: tokens.surfaceCard,
                    borderColor: tokens.surfaceBorder,
                    opacity: pagination.page >= pagination.totalPages ? 0.4 : 1,
                  },
                ]}
              >
                <ChevronRight size={14} color={tokens.primary} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Filter Bottom Sheet */}
      <Modal visible={filterOpen} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("circulars.filterTitle", "Filter Circulars")}
              </Text>
              <Pressable onPress={() => setFilterOpen(false)}>
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>

            <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Status</Text>
            <View style={styles.chipWrap}>
              {["ALL", "Active", "Expiring Soon", "Archived"].map((st) => (
                <Pressable
                  key={st}
                  onPress={() => setDraftStatus(st)}
                  style={[
                    styles.chip,
                    draftStatus === st
                      ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
                      : { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ color: draftStatus === st ? "#FFFFFF" : tokens.textPrimary, fontSize: 11, fontWeight: "600" }}>
                    {st === "ALL" ? "All" : st}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Priority</Text>
            <View style={styles.chipWrap}>
              {["ALL", "IMPORTANT", "NORMAL"].map((pr) => (
                <Pressable
                  key={pr}
                  onPress={() => setDraftPriority(pr)}
                  style={[
                    styles.chip,
                    draftPriority === pr
                      ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
                      : { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ color: draftPriority === pr ? "#FFFFFF" : tokens.textPrimary, fontSize: 11, fontWeight: "600" }}>
                    {pr === "ALL" ? "All" : pr}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
              <Pressable
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                ]}
                onPress={() => {
                  setDraftStatus("ALL");
                  setDraftPriority("ALL");
                  setFilterOpen(false);
                  props.onChangeFilters({ status: "ALL", priority: "ALL", page: 1 });
                }}
              >
                <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "700" }}>
                  {t("circulars.reset", "Reset")}
                </Text>
              </Pressable>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => {
                  setFilterOpen(false);
                  props.onChangeFilters({ status: draftStatus, priority: draftPriority, page: 1 });
                }}
              >
                <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>
                    {t("circulars.applyFilters", "Apply Filters")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: {
    paddingTop: 18,
    paddingBottom: 20,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    zIndex: 1,
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2 },
  listContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 110, gap: 10 },
  bodyContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 110, gap: 12 },
  statsGrid: { flexDirection: "row", gap: 6 },
  statCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
  },
  statIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: { fontSize: 16, fontWeight: "800", marginTop: 5 },
  statLabel: { fontSize: 10, fontWeight: "500", marginTop: 1, textAlign: "center" },
  tabBar: {
    flexDirection: "row",
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 4,
    minWidth: "100%",
  },
  tabActive: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  tabIdle: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  tabTextActive: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabTextIdle: { fontSize: 12, fontWeight: "600" },
  selectorCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectorText: { fontSize: 13, fontWeight: "700" },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  filterBtn: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  circCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconTile: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  attCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { fontSize: 13, fontWeight: "700" },
  cardSub: { fontSize: 12 },
  sectionTitle: { fontSize: 13, fontWeight: "700" },
  detailTitle: { fontSize: 18, fontWeight: "800", lineHeight: 24 },
  bodyCopy: { fontSize: 14, lineHeight: 21 },
  pillBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  miniPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  previewChipBtn: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  dlCircleBtn: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  metaGrid: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  metaCell: { width: "47%" },
  metaLabel: { fontSize: 11, fontWeight: "600" },
  metaValue: { fontSize: 13, fontWeight: "700", marginTop: 2 },
  controlsBar: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  controlBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  zoomPill: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  previewHeader: { borderBottomWidth: 1, paddingBottom: 10, flexDirection: "row", alignItems: "center", gap: 8 },
  primaryBtn: { borderRadius: 12, paddingVertical: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  secondaryBtn: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  smallBtn: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  smallBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  toast: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 24, alignItems: "center", gap: 8 },
  emptyIconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 14, fontWeight: "700" },
  emptySub: { fontSize: 12, textAlign: "center" },
  dropdown: { marginHorizontal: 16, marginTop: 6, borderRadius: 12, borderWidth: 1, overflow: "hidden", zIndex: 40 },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 10 },
  dropdownText: { fontSize: 13, fontWeight: "600" },
  paginationRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 4 },
  pageBtn: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  pageBtnActive: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  sheetBackdrop: { flex: 1, backgroundColor: "rgba(15,15,35,0.5)", justifyContent: "flex-end" },
  sheetCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 18, gap: 10 },
  modalTitle: { fontSize: 16, fontWeight: "800" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
});
