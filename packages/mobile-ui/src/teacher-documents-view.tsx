import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Filter,
  Folder,
  FolderOpen,
  GraduationCap,
  LayoutGrid,
  List,
  Lock,
  Megaphone,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type DocumentsPortalAccessFilter,
  type DocumentsPortalFileDTO,
  type DocumentsPortalFolderDTO,
  type DocumentsPortalTab,
  type DocumentsPortalTypeFilter,
  type DocumentsPortalWorkspaceDTO,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";

export interface TeacherDocumentsFilters {
  tab: DocumentsPortalTab;
  search: string;
  folderId: string;
  fileType: DocumentsPortalTypeFilter;
  access: DocumentsPortalAccessFilter;
  page: number;
}

export interface TeacherDocumentsViewProps {
  mode: ResolvedThemeMode;
  workspace: DocumentsPortalWorkspaceDTO | null;
  loading: boolean;
  refreshing: boolean;
  errorMessage: string | null;
  filters: TeacherDocumentsFilters;
  onChangeFilters: (patch: Partial<TeacherDocumentsFilters>) => void;
  onRefresh: () => void;
  resolveAssetUrl: (url: string) => string;
}

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];

const FILE_TYPES: readonly DocumentsPortalTypeFilter[] = [
  "all",
  "PDF",
  "DOCX",
  "XLSX",
  "PPTX",
  "IMAGE",
];

const ACCESS_FILTERS: readonly DocumentsPortalAccessFilter[] = ["all", "Private", "Shared"];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

export function TeacherDocumentsView({
  mode,
  workspace,
  loading,
  refreshing,
  errorMessage,
  filters,
  onChangeFilters,
  onRefresh,
  resolveAssetUrl,
}: TeacherDocumentsViewProps) {
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";

  const [searchDraft, setSearchDraft] = useState(filters.search);
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [selectedDoc, setSelectedDoc] = useState<DocumentsPortalFileDTO | null>(null);

  useEffect(() => {
    setSearchDraft(filters.search);
  }, [filters.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchDraft !== filters.search) {
        onChangeFilters({ search: searchDraft, page: 1 });
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [filters.search, onChangeFilters, searchDraft]);

  const stats = workspace?.stats ?? { total: 0, files: 0, folders: 0, starred: 0 };
  const folders = workspace?.folders ?? [];
  const documents = workspace?.documents ?? [];
  const activeFolder = folders.find((f) => f.id === filters.folderId) ?? null;

  const cardSurface = isDark ? "#181C42" : "#FFFFFF";
  const subSurface = isDark ? "#121636" : "#F8FAFC";

  const openAsset = (raw: string | null | undefined) => {
    if (!raw) return;
    void Linking.openURL(resolveAssetUrl(raw)).catch(() => undefined);
  };

  const getTypePalette = (type: DocumentsPortalFileDTO["type"]) => {
    if (type === "PDF") return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText };
    if (type === "DOCX") return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
    if (type === "XLSX") return { bg: tokens.successTintBg, fg: tokens.successTintText };
    if (type === "PPTX") return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
    return { bg: tokens.lavenderBg, fg: tokens.primary };
  };

  const getFolderPalette = (tone: DocumentsPortalFolderDTO["tone"]) => {
    if (tone === "warning") return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
    if (tone === "blue") return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
    if (tone === "success") return { bg: tokens.successTintBg, fg: tokens.successTintText };
    if (tone === "pink") return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText };
    return { bg: tokens.lavenderBg, fg: tokens.primary };
  };

  const renderFolderIcon = (iconKey: DocumentsPortalFolderDTO["iconKey"], color: string) => {
    switch (iconKey) {
      case "school":
        return <GraduationCap size={20} color={color} />;
      case "groups":
        return <Users size={20} color={color} />;
      case "assignment":
        return <ClipboardList size={20} color={color} />;
      case "campaign":
        return <Megaphone size={20} color={color} />;
      case "verified_user":
        return <ShieldCheck size={20} color={color} />;
      case "folder":
      default:
        return <Folder size={20} color={color} />;
    }
  };

  const tabs: Array<{ key: DocumentsPortalTab; label: string }> = [
    { key: "all", label: "All" },
    { key: "my", label: "My Uploads" },
    { key: "shared", label: "Shared with Me" },
    { key: "starred", label: "Starred" },
    { key: "recent", label: "Recent" },
  ];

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
            <SvgLinearGradient id="docsHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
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
            stroke="url(#docsHdrWave)"
            strokeWidth={1.6}
          />
        </Svg>

        <SafeAreaView edges={["top"]}>
          <View style={styles.heroRow}>
            <View style={styles.heroIconBox}>
              <FolderOpen size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.heroTitle}>
                {t("documentsPortal.title", "Documents")}
              </Text>
              <Text numberOfLines={1} style={styles.heroSub}>
                {t("documentsPortal.subtitle", "Manage and access important school documents")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh Documents"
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
        {/* 4 Document Summary Cards */}
        <View style={styles.statsGrid4}>
          <Pressable
            onPress={() => onChangeFilters({ tab: "all", folderId: "", page: 1 })}
            style={[
              styles.statCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <FolderOpen size={18} color={tokens.primary} />
            <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
              {stats.total}
            </Text>
            <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.textMuted }}>
              {t("documentsPortal.total", "Total")}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onChangeFilters({ tab: "all", folderId: "", page: 1 })}
            style={[
              styles.statCard,
              { backgroundColor: tokens.successTintBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <FileText size={18} color={tokens.successTintText} />
            <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.successTintText }}>
              {stats.files}
            </Text>
            <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.successTintText }}>
              {t("documentsPortal.files", "Files")}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onChangeFilters({ tab: "all", page: 1 })}
            style={[
              styles.statCard,
              { backgroundColor: tokens.warningTintBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Folder size={18} color={tokens.warningTintText} />
            <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.warningTintText }}>
              {stats.folders}
            </Text>
            <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.warningTintText }}>
              {t("documentsPortal.folders", "Folders")}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onChangeFilters({ tab: "starred", folderId: "", page: 1 })}
            style={[
              styles.statCard,
              { backgroundColor: tokens.pinkTintBg, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Star size={18} color={tokens.pinkTintText} />
            <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.pinkTintText }}>
              {stats.starred}
            </Text>
            <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.pinkTintText }}>
              {t("documentsPortal.starred", "Starred")}
            </Text>
          </Pressable>
        </View>

        {/* Search, Filter & View Toggle */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Search size={16} color={tokens.textMuted} />
            <TextInput
              value={searchDraft}
              onChangeText={setSearchDraft}
              placeholder={t(
                "documentsPortal.searchPlaceholder",
                "Search documents, folders or file name...",
              )}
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
            accessibilityLabel="Filter documents"
            onPress={() => setFilterOpen((o) => !o)}
            style={[
              styles.iconCircleBtn,
              {
                backgroundColor: filterOpen ? tokens.lavenderBg : tokens.surfaceCard,
                borderColor: filterOpen ? tokens.primary : tokens.surfaceBorder,
              },
            ]}
          >
            <Filter size={18} color={tokens.primary} />
          </Pressable>
          <Pressable
            accessibilityLabel="Toggle list or grid view"
            onPress={() => setViewMode((v) => (v === "list" ? "grid" : "list"))}
          >
            <LinearGradient
              colors={ACTIVE_GRADIENT}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconCircleGrad}
            >
              {viewMode === "list" ? (
                <List size={18} color="#FFFFFF" />
              ) : (
                <LayoutGrid size={18} color="#FFFFFF" />
              )}
            </LinearGradient>
          </Pressable>
        </View>

        {filterOpen ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
              File Type
            </Text>
            <View style={styles.wrapRow}>
              {FILE_TYPES.map((ft) => {
                const active = filters.fileType === ft;
                return (
                  <Pressable
                    key={ft}
                    onPress={() => onChangeFilters({ fileType: ft, page: 1 })}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tokens.primary : subSurface,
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
                      {ft === "all" ? "All Types" : ft}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary, marginTop: 4 }}>
              Sharing Access
            </Text>
            <View style={styles.wrapRow}>
              {ACCESS_FILTERS.map((ac) => {
                const active = filters.access === ac;
                return (
                  <Pressable
                    key={ac}
                    onPress={() => onChangeFilters({ access: ac, page: 1 })}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tokens.primary : subSurface,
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
                      {ac === "all" ? "All Access" : ac}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* 5 Document Tabs */}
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
            {tabs.map((tab) => {
              const active = filters.tab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => onChangeFilters({ tab: tab.key, page: 1 })}
                >
                  {active ? (
                    <LinearGradient
                      colors={ACTIVE_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.tabPill}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" }}>
                        {tab.label}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.tabPill}>
                      <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
                        {tab.label}
                      </Text>
                    </View>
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
            <Text style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: tokens.pinkTintText }}>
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
            <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>Loading documents...</Text>
          </View>
        ) : null}

        {/* Folders Strip */}
        {workspace ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.between}>
              <View style={styles.leftRow}>
                <Folder size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("documentsPortal.folders", "Folders")} ({folders.length})
                </Text>
              </View>
              {activeFolder ? (
                <Pressable onPress={() => onChangeFilters({ folderId: "", page: 1 })}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                    View All ›
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8 }}
            >
              {folders.map((fld) => {
                const pal = getFolderPalette(fld.tone);
                const selected = filters.folderId === fld.id;
                return (
                  <Pressable
                    key={fld.id}
                    onPress={() =>
                      onChangeFilters({ folderId: selected ? "" : fld.id, page: 1 })
                    }
                    style={[
                      styles.folderTile,
                      {
                        backgroundColor: selected ? tokens.lavenderBg : subSurface,
                        borderColor: selected ? tokens.primary : tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <View style={[styles.folderIconBox, { backgroundColor: pal.bg }]}>
                      {renderFolderIcon(fld.iconKey, pal.fg)}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}
                    >
                      {fld.name}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>
                      {fld.itemCount} {fld.itemCount === 1 ? "Item" : "Items"}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {activeFolder ? (
          <View
            style={[
              styles.activeFolderBar,
              { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary },
            ]}
          >
            <View style={styles.leftRow}>
              <FolderOpen size={16} color={tokens.primary} />
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.primary }}>
                Folder: {activeFolder.name}
              </Text>
            </View>
            <Pressable onPress={() => onChangeFilters({ folderId: "", page: 1 })}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                Show All
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Documents List / Grid */}
        {workspace ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.between}>
              <View style={styles.leftRow}>
                <FileText size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("documentsPortal.recentDocuments", "Recent Documents")}
                </Text>
              </View>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                {workspace.pagination.total}{" "}
                {workspace.pagination.total === 1 ? "file" : "files"}
              </Text>
            </View>

            {documents.length === 0 ? (
              <View style={styles.emptyBox}>
                <View style={[styles.emptyIcon, { backgroundColor: tokens.lavenderBg }]}>
                  <FolderOpen size={24} color={tokens.primary} />
                </View>
                <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("documentsPortal.noDocuments", "No documents found")}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                  {t(
                    "documentsPortal.noDocumentsSub",
                    "Try a different filter or check back once School Admin publishes files.",
                  )}
                </Text>
              </View>
            ) : viewMode === "grid" ? (
              <View style={styles.gridWrap}>
                {documents.map((doc) => {
                  const pal = getTypePalette(doc.type);
                  return (
                    <Pressable
                      key={doc.id}
                      onPress={() => setSelectedDoc(doc)}
                      style={[
                        styles.gridCard,
                        { backgroundColor: cardSurface, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={styles.between}>
                        <View style={[styles.typeBadgeSm, { backgroundColor: pal.bg }]}>
                          <Text style={{ fontSize: 10.5, fontWeight: "800", color: pal.fg }}>
                            {doc.extLabel}
                          </Text>
                        </View>
                        {doc.starred ? <Star size={16} color={tokens.warningTintText} /> : null}
                      </View>
                      <Text
                        numberOfLines={2}
                        style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}
                      >
                        {doc.name}
                      </Text>
                      <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                        {doc.sizeLabel} · {doc.folderName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {documents.map((doc) => {
                  const pal = getTypePalette(doc.type);
                  return (
                    <View
                      key={doc.id}
                      style={[
                        styles.docRow,
                        { backgroundColor: subSurface, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <Pressable
                        onPress={() => setSelectedDoc(doc)}
                        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 }}
                      >
                        <View style={[styles.typeBadge, { backgroundColor: pal.bg }]}>
                          <FileText size={15} color={pal.fg} />
                          <Text style={{ fontSize: 9.5, fontWeight: "800", color: pal.fg }}>
                            {doc.extLabel}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            numberOfLines={1}
                            style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}
                          >
                            {doc.name}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{ fontSize: 11, color: tokens.textMuted, marginTop: 1 }}
                          >
                            {doc.sizeLabel} · {doc.uploadedAtLabel}
                          </Text>
                        </View>
                      </Pressable>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        {doc.starred ? <Star size={16} color={tokens.warningTintText} /> : null}
                        {doc.downloadUrl ? (
                          <Pressable
                            accessibilityLabel={`Download ${doc.name}`}
                            onPress={() => openAsset(doc.downloadUrl)}
                            style={styles.rowActionBtn}
                          >
                            <Download size={17} color={tokens.primary} />
                          </Pressable>
                        ) : null}
                        <Pressable
                          accessibilityLabel={`View details for ${doc.name}`}
                          onPress={() => setSelectedDoc(doc)}
                          style={styles.rowActionBtn}
                        >
                          <Eye size={17} color={tokens.textMuted} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {workspace.pagination.total > 0 ? (
              <View style={styles.between}>
                <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                  Page {workspace.pagination.page} of {workspace.pagination.totalPages} (
                  {workspace.pagination.total} total)
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Pressable
                    disabled={workspace.pagination.page <= 1}
                    onPress={() =>
                      onChangeFilters({ page: Math.max(1, workspace.pagination.page - 1) })
                    }
                    style={[
                      styles.pageBtn,
                      {
                        backgroundColor: subSurface,
                        borderColor: tokens.surfaceBorder,
                        opacity: workspace.pagination.page <= 1 ? 0.4 : 1,
                      },
                    ]}
                  >
                    <ChevronLeft size={15} color={tokens.textPrimary} />
                  </Pressable>
                  <Pressable
                    disabled={workspace.pagination.page >= workspace.pagination.totalPages}
                    onPress={() =>
                      onChangeFilters({
                        page: Math.min(
                          workspace.pagination.totalPages,
                          workspace.pagination.page + 1,
                        ),
                      })
                    }
                    style={[
                      styles.pageBtn,
                      {
                        backgroundColor: subSurface,
                        borderColor: tokens.surfaceBorder,
                        opacity:
                          workspace.pagination.page >= workspace.pagination.totalPages ? 0.4 : 1,
                      },
                    ]}
                  >
                    <ChevronRight size={15} color={tokens.textPrimary} />
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Read-Only Notice */}
        <View
          style={[
            styles.readOnlyBox,
            { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Lock size={15} color={tokens.primary} />
          <Text style={{ flex: 1, fontSize: 11.5, fontWeight: "600", color: tokens.lavenderText }}>
            {t(
              "documentsPortal.readOnlyHint",
              "Document uploads, folders, sharing, and deletions are managed by School Admin / Principal (read-only for teachers).",
            )}
          </Text>
        </View>
      </ScrollView>

      {/* Document Details & Preview Modal */}
      <Modal
        visible={Boolean(selectedDoc)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDoc(null)}
      >
        {selectedDoc ? (
          <View style={styles.backdrop}>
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
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.heroTitle}>
                      {selectedDoc.name}
                    </Text>
                    <Text style={{ fontSize: 12, color: "rgba(255,255,255,0.88)" }}>
                      {selectedDoc.type} · {selectedDoc.sizeLabel} · {selectedDoc.version}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedDoc(null)}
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
                    {
                      backgroundColor: tokens.surfaceCard,
                      borderColor: tokens.surfaceBorder,
                      alignItems: "center",
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.previewIconBox,
                      { backgroundColor: getTypePalette(selectedDoc.type).bg },
                    ]}
                  >
                    <FileText size={28} color={getTypePalette(selectedDoc.type).fg} />
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.textPrimary }}>
                    {selectedDoc.type} Document Preview
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      color: tokens.textSecondary,
                      textAlign: "center",
                      lineHeight: 17,
                    }}
                  >
                    {selectedDoc.description}
                  </Text>
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <KvLine label="Folder" value={selectedDoc.folderName} valueColor={tokens.primary} tokens={tokens} />
                  <KvLine label="Uploaded By" value={selectedDoc.ownerName} tokens={tokens} />
                  <KvLine label="Uploaded" value={selectedDoc.uploadedAtLabel} tokens={tokens} />
                  <KvLine
                    label="Access"
                    value={
                      selectedDoc.shared ? `Shared (${selectedDoc.permission})` : "Private"
                    }
                    tokens={tokens}
                  />
                  <KvLine label="Downloads" value={String(selectedDoc.downloads)} tokens={tokens} />
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.primary }}>
                    {t("documentsPortal.activityHistory", "Activity History")}
                  </Text>
                  {selectedDoc.activity.map((item, idx) => (
                    <Text key={`${idx}-${item}`} style={{ fontSize: 12, color: tokens.textSecondary }}>
                      • {item}
                    </Text>
                  ))}
                </View>

                <View style={{ flexDirection: "row", gap: 10 }}>
                  {selectedDoc.previewUrl ? (
                    <Pressable
                      onPress={() => openAsset(selectedDoc.previewUrl)}
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary },
                      ]}
                    >
                      <Eye size={15} color={tokens.primary} />
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>
                        Preview
                      </Text>
                    </Pressable>
                  ) : null}
                  {selectedDoc.downloadUrl ? (
                    <Pressable
                      onPress={() => openAsset(selectedDoc.downloadUrl)}
                      style={{ flex: 1 }}
                    >
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.primaryBtn}
                      >
                        <Download size={16} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>Download</Text>
                      </LinearGradient>
                    </Pressable>
                  ) : null}
                </View>
              </ScrollView>
            </View>
          </View>
        ) : null}
      </Modal>
    </LinearGradient>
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
  tokens: ReturnType<typeof getTeacherAppThemeTokens>;
}) {
  return (
    <View style={styles.between}>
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
  statsGrid4: { flexDirection: "row", gap: 8 },
  statCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 2,
  },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  iconCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircleGrad: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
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
  cardTitle: { fontSize: 14.5, fontWeight: "800" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  leftRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  tabsCard: { borderRadius: 999, borderWidth: 1, padding: 5 },
  tabPill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  folderTile: {
    minWidth: 86,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    alignItems: "center",
    gap: 5,
  },
  folderIconBox: { width: 40, height: 40, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  activeFolderBar: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  docRow: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  typeBadge: {
    width: 42,
    height: 46,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  typeBadgeSm: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  rowActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  gridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gridCard: {
    width: "48%",
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  emptyBox: { paddingVertical: 22, alignItems: "center", gap: 8 },
  emptyIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  errorBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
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
  pageBtn: { width: 30, height: 30, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(8,11,36,0.58)", justifyContent: "flex-end" },
  sheetLarge: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    maxHeight: "90%",
    overflow: "hidden",
  },
  sheetHero: { paddingHorizontal: 16, paddingVertical: 14 },
  sheetBody: { padding: 16, gap: 12, paddingBottom: 32 },
  previewIconBox: { width: 54, height: 54, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  secondaryBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
});
