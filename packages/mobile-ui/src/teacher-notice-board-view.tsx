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
  Bell,
  BellRing,
  Calendar,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  Download,
  FileText,
  Filter,
  Megaphone,
  MoreVertical,
  Paperclip,
  Search,
  Share2,
  Star,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type NoticeBoardAttachmentDTO,
  type NoticeBoardItemDTO,
  type NoticeBoardTabKey,
  type NoticeBoardWorkspaceResponse,
} from "@scholonix/mobile-shared";

type BoardView =
  | { kind: "board" }
  | { kind: "details"; noticeId: string }
  | { kind: "preview"; notice: NoticeBoardItemDTO; attachment: NoticeBoardAttachmentDTO };

export interface TeacherNoticeBoardViewProps {
  mode: "light" | "dark";
  workspace: NoticeBoardWorkspaceResponse | null;
  loading?: boolean;
  errorText?: string | null;
  filters: {
    tab: NoticeBoardTabKey;
    academicYear: string;
    className: string;
    sectionName: string;
    category: string;
    status: string;
    priority: string;
    search: string;
  };
  onChangeFilters: (next: Partial<TeacherNoticeBoardViewProps["filters"]>) => void;
  onRefresh: () => void;
  onMarkRead: (noticeId: string) => Promise<void>;
  onMarkUnread: (noticeId: string) => Promise<void>;
  onAcknowledge: (noticeId: string) => Promise<void>;
  onToggleImportant: (noticeId: string, important: boolean) => Promise<void>;
  onToggleArchive: (noticeId: string, archived: boolean) => Promise<void>;
  onOpenAssetUrl: (url: string) => void;
  onShareLink: (title: string, refCode: string) => void;
  resolveAssetUrl: (url: string) => string;
}

export function TeacherNoticeBoardView(props: TeacherNoticeBoardViewProps) {
  const { mode, workspace, loading, errorText, filters } = props;
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [view, setView] = useState<BoardView>({ kind: "board" });
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewZoom, setPreviewZoom] = useState<100 | 125>(100);

  // Draft advanced filter sheet state
  const [draftCat, setDraftCat] = useState(filters.category);
  const [draftStatus, setDraftStatus] = useState(filters.status);
  const [draftPriority, setDraftPriority] = useState(filters.priority);
  const [draftSection, setDraftSection] = useState(filters.sectionName);

  const flash = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2600);
  };

  const openNoticeDetails = (notice: NoticeBoardItemDTO) => {
    setMoreMenuOpen(false);
    setView({ kind: "details", noticeId: notice.id });
    if (!notice.isReadByMe) {
      void props.onMarkRead(notice.id).catch(() => undefined);
    }
  };

  const openAttachmentPreview = (
    notice: NoticeBoardItemDTO,
    attachment: NoticeBoardAttachmentDTO,
  ) => {
    setPreviewPage(1);
    setPreviewZoom(100);
    setView({ kind: "preview", notice, attachment });
  };

  const stats = workspace?.stats ?? {
    total: 0,
    active: 0,
    expiringSoon: 0,
    archived: 0,
    unreadCount: 0,
  };

  const activeNotice: NoticeBoardItemDTO | null =
    view.kind === "details"
      ? (workspace?.notices ?? []).find((n) => n.id === view.noticeId) ?? null
      : null;

  const renderHero = (
    title: string,
    subtitle: string,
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
          <Text numberOfLines={1} style={styles.heroSub}>
            {subtitle}
          </Text>
        </View>
        {rightSlot}
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => {
              setMoreMenuOpen(false);
              if (view.kind === "preview") {
                setView({ kind: "details", noticeId: view.notice.id });
              } else {
                setView({ kind: "board" });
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
  // SCREEN 3: ATTACHMENT PREVIEW
  // =========================================================================
  if (view.kind === "preview") {
    const { notice, attachment } = view;
    const isImage = ["jpg", "jpeg", "png"].includes(attachment.extension.toLowerCase());
    const isPdf = attachment.extension.toLowerCase() === "pdf";
    const resolvedPreviewUrl = attachment.previewUrl
      ? props.resolveAssetUrl(attachment.previewUrl)
      : null;
    const totalPages = 4;

    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHero(
          t("noticeBoard.previewTitle", "Attachment Preview"),
          `${attachment.name}${attachment.sizeKb ? ` • ${attachment.sizeKb >= 1024 ? `${(attachment.sizeKb / 1024).toFixed(1)} MB` : `${attachment.sizeKb} KB`}` : ""}`,
          <FileText size={22} color="#FFFFFF" />,
          true,
        )}

        <ScrollView contentContainerStyle={styles.bodyContent}>
          {/* Controls Bar */}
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
                style={[
                  styles.controlBtn,
                  { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                ]}
              >
                <ChevronLeft size={16} color={tokens.textPrimary} />
              </Pressable>
              <Text style={{ color: tokens.textPrimary, fontSize: 12, fontWeight: "700" }}>
                Page {previewPage} of {totalPages}
              </Text>
              <Pressable
                accessibilityLabel="Next page"
                onPress={() => setPreviewPage((p) => Math.min(totalPages, p + 1))}
                style={[
                  styles.controlBtn,
                  { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                ]}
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

          {/* Preview Surface */}
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View
              style={[
                styles.previewHeader,
                { borderBottomColor: tokens.surfaceBorder },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "700" }}>
                  SCHOLONIX ACADEMY
                </Text>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary, marginTop: 2 }]}>
                  {notice.title}
                </Text>
              </View>
              <View style={[styles.miniPill, { backgroundColor: tokens.lavenderBg }]}>
                <Text style={{ color: tokens.primary, fontSize: 10, fontWeight: "700" }}>
                  {notice.circularNumber}
                </Text>
              </View>
            </View>

            {isImage && resolvedPreviewUrl ? (
              <Image
                accessibilityLabel={attachment.name}
                source={{ uri: resolvedPreviewUrl }}
                style={{
                  width: "100%",
                  height: previewZoom === 125 ? 420 : 320,
                  borderRadius: 12,
                }}
                resizeMode="contain"
              />
            ) : isPdf && Platform.OS === "web" && resolvedPreviewUrl ? (
              <View style={{ height: previewZoom === 125 ? 500 : 380, borderRadius: 12, overflow: "hidden" }}>
                <iframe
                  title={attachment.name}
                  src={`${resolvedPreviewUrl}#page=${previewPage}`}
                  style={{ width: "100%", height: "100%", border: 0 }}
                />
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <View
                  style={[
                    styles.previewMetaRow,
                    { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ color: tokens.textSecondary, fontSize: 11, fontWeight: "700", flex: 1 }}>
                    File
                  </Text>
                  <Text style={{ color: tokens.textSecondary, fontSize: 11, fontWeight: "700" }}>
                    {attachment.extension.toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.bodyCopy, { color: tokens.textPrimary, fontSize: previewZoom === 125 ? 16 : 14 }]}>
                  {notice.body}
                </Text>
              </View>
            )}
          </View>

          {/* Actions */}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              style={[
                styles.secondaryBtn,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
              onPress={() => {
                props.onShareLink(attachment.name, notice.circularNumber);
                flash(true, "Secure file link copied for sharing.");
              }}
            >
              <Share2 size={16} color={tokens.primary} />
              <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "700" }}>
                {t("noticeBoard.shareFile", "Share File")}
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
                  {t("noticeBoard.downloadPdf", "Download PDF")}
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
  // SCREEN 2: NOTICE DETAILS
  // =========================================================================
  if (view.kind === "details" && activeNotice) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHero(
          t("noticeBoard.detailsTitle", "Notice Details"),
          `${activeNotice.circularNumber} • ${activeNotice.category}`,
          <Megaphone size={22} color="#FFFFFF" />,
          true,
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Pressable
              accessibilityLabel="Share notice"
              onPress={() => {
                props.onShareLink(activeNotice.title, activeNotice.circularNumber);
                flash(true, "Notice link copied for authorized school sharing.");
              }}
              style={styles.heroBtn}
            >
              <Share2 size={18} color="#FFFFFF" />
            </Pressable>
            <Pressable
              accessibilityLabel="More options"
              onPress={() => setMoreMenuOpen((v) => !v)}
              style={styles.heroBtn}
            >
              <MoreVertical size={18} color="#FFFFFF" />
            </Pressable>
          </View>,
        )}

        {moreMenuOpen ? (
          <View
            style={[
              styles.dropdown,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Pressable
              style={styles.dropdownItem}
              onPress={() => {
                setMoreMenuOpen(false);
                if (activeNotice.isReadByMe) {
                  void props
                    .onMarkUnread(activeNotice.id)
                    .then(() => flash(true, "Marked notice as unread."));
                } else {
                  void props
                    .onMarkRead(activeNotice.id)
                    .then(() => flash(true, "Marked notice as read."));
                }
              }}
            >
              <Text style={[styles.dropdownText, { color: tokens.textPrimary }]}>
                {activeNotice.isReadByMe
                  ? t("noticeBoard.markUnread", "Mark as Unread")
                  : t("noticeBoard.markRead", "Mark as Read")}
              </Text>
            </Pressable>
            <Pressable
              style={styles.dropdownItem}
              onPress={() => {
                setMoreMenuOpen(false);
                void props
                  .onToggleImportant(activeNotice.id, !activeNotice.isImportantByMe)
                  .then(() => flash(true, "Updated important status."));
              }}
            >
              <Text style={[styles.dropdownText, { color: tokens.textPrimary }]}>
                {activeNotice.isImportantByMe ? "Remove Important" : "Mark Important"}
              </Text>
            </Pressable>
            <Pressable
              style={styles.dropdownItem}
              onPress={() => {
                setMoreMenuOpen(false);
                void props
                  .onToggleArchive(activeNotice.id, !activeNotice.isArchivedByMe)
                  .then(() => flash(true, activeNotice.isArchivedByMe ? "Unarchived notice." : "Archived notice."));
              }}
            >
              <Text style={[styles.dropdownText, { color: tokens.textPrimary }]}>
                {activeNotice.isArchivedByMe ? "Unarchive Notice" : "Archive Notice"}
              </Text>
            </Pressable>
            <View style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                {t("noticeBoard.readOnlyHint", "Admin-published notices are read-only for teachers.")}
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
              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                <View style={[styles.pillBadge, { backgroundColor: tokens.pinkTintBg }]}>
                  <Text style={{ color: tokens.pinkTintText, fontSize: 11, fontWeight: "700" }}>
                    {activeNotice.priority === "NORMAL" ? activeNotice.category : activeNotice.priority}
                  </Text>
                </View>
                <View style={[styles.pillBadge, { backgroundColor: tokens.lavenderBg }]}>
                  <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "700" }}>
                    {activeNotice.category}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.pillBadge,
                  {
                    backgroundColor: activeNotice.isReadByMe
                      ? tokens.successTintBg
                      : tokens.warningTintBg,
                  },
                ]}
              >
                <Text
                  style={{
                    color: activeNotice.isReadByMe
                      ? tokens.successTintText
                      : tokens.warningTintText,
                    fontSize: 11,
                    fontWeight: "700",
                  }}
                >
                  {activeNotice.isReadByMe ? "Read" : "Unread"}
                </Text>
              </View>
            </View>

            <Text style={[styles.detailTitle, { color: tokens.textPrimary }]}>
              {activeNotice.title}
            </Text>

            <Text style={[styles.bodyCopy, { color: tokens.textPrimary }]}>
              {activeNotice.body}
            </Text>

            {activeNotice.requiresAcknowledgement && !activeNotice.isAcknowledgedByMe ? (
              <Pressable
                onPress={() =>
                  void props
                    .onAcknowledge(activeNotice.id)
                    .then(() => flash(true, "Notice acknowledged."))
                }
              >
                <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtn}>
                  <CheckCheck size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Acknowledge Notice</Text>
                </LinearGradient>
              </Pressable>
            ) : null}
          </View>

          {/* Attachments */}
          {activeNotice.attachments.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Attachments ({activeNotice.attachments.length})
              </Text>
              {activeNotice.attachments.map((att) => (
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
                      color={
                        att.extension === "pdf" ? tokens.pinkTintText : tokens.blueTintText
                      }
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
                    onPress={() => openAttachmentPreview(activeNotice, att)}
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

          {/* Additional Information Metadata Grid */}
          <View
            style={[
              styles.metaGrid,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Published By</Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeNotice.publishedBy}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Notice Status</Text>
              <Text style={[styles.metaValue, { color: tokens.successTintText }]}>
                {activeNotice.statusLabel}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Published Date</Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeNotice.publishDate}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Expiry Date</Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeNotice.expiryDate || "Ongoing"}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Last Updated</Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeNotice.updatedAt.slice(0, 10)}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Target Classes</Text>
              <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                {activeNotice.targetClassesLabel}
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
  // SCREEN 1: NOTICE BOARD
  // =========================================================================
  const statCards: Array<{
    key: NoticeBoardTabKey;
    label: string;
    value: number;
    tintBg: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "all",
      label: t("noticeBoard.totalNotices", "Total Notices"),
      value: stats.total,
      tintBg: tokens.lavenderBg,
      icon: <Megaphone size={16} color={tokens.primary} />,
    },
    {
      key: "all",
      label: t("noticeBoard.active", "Active"),
      value: stats.active,
      tintBg: tokens.successTintBg,
      icon: <BellRing size={16} color={tokens.successTintText} />,
    },
    {
      key: "important",
      label: t("noticeBoard.expiringSoon", "Expiring Soon"),
      value: stats.expiringSoon,
      tintBg: tokens.warningTintBg,
      icon: <Clock size={16} color={tokens.warningTintText} />,
    },
    {
      key: "archived",
      label: t("noticeBoard.archived", "Archived"),
      value: stats.archived,
      tintBg: tokens.blueTintBg,
      icon: <Archive size={16} color={tokens.blueTintText} />,
    },
  ];

  const tabs: Array<{ key: NoticeBoardTabKey; label: string }> = [
    { key: "all", label: t("noticeBoard.tabAll", "All Notices") },
    { key: "important", label: t("noticeBoard.tabImportant", "Important") },
    { key: "myclass", label: t("noticeBoard.tabMyClass", "My Class") },
    { key: "archived", label: t("noticeBoard.tabArchived", "Archived") },
  ];

  const notices = workspace?.notices ?? [];

  return (
    <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
      {renderHero(
        t("noticeBoard.title", "Notice Board"),
        t("noticeBoard.subtitle", "Stay updated with school announcements"),
        <Megaphone size={22} color="#FFFFFF" />,
        false,
        <View style={styles.bellBox}>
          <Bell size={19} color="#FFFFFF" />
          {stats.unreadCount > 0 ? (
            <View style={[styles.unreadDotBadge, { backgroundColor: tokens.pinkTintBg }]}>
              <Text style={{ color: tokens.pinkTintText, fontSize: 10, fontWeight: "800" }}>
                {stats.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>,
      )}

      <ScrollView contentContainerStyle={styles.boardContent}>
        {/* 4 Summary Stat Cards */}
        <View style={styles.statsGrid}>
          {statCards.map((s, idx) => (
            <Pressable
              key={`${s.key}-${idx}`}
              onPress={() => props.onChangeFilters({ tab: s.key })}
              style={[
                styles.statCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={[styles.statIconWrap, { backgroundColor: s.tintBg }]}>
                {s.icon}
              </View>
              <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{s.value}</Text>
              <Text numberOfLines={1} style={[styles.statLabel, { color: tokens.textSecondary }]}>
                {s.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* 4 Pill Tabs */}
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
                onPress={() => props.onChangeFilters({ tab: tab.key })}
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

        {/* Session & Class Selector Row */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => {
              const years = workspace?.filterOptions.academicYears ?? ["2026-2027", "2025-2026"];
              const idx = years.indexOf(filters.academicYear);
              props.onChangeFilters({ academicYear: years[(idx + 1) % years.length] ?? "2026-2027" });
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
              const classes = ["ALL", ...(workspace?.filterOptions.classes ?? [])];
              const idx = classes.indexOf(filters.className);
              props.onChangeFilters({ className: classes[(idx + 1) % classes.length] ?? "ALL" });
            }}
            style={[
              styles.selectorCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text numberOfLines={1} style={[styles.selectorText, { color: tokens.textPrimary }]}>
              {filters.className === "ALL" ? "All Classes" : filters.className}
            </Text>
          </Pressable>
        </View>

        {/* Search & Advanced Filter Row */}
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
              onChangeText={(txt) => props.onChangeFilters({ search: txt })}
              placeholder="Search notices by title or keyword..."
              placeholderTextColor={tokens.textSecondary}
              style={[styles.searchInput, { color: tokens.textPrimary }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open advanced filters"
            onPress={() => {
              setDraftCat(filters.category);
              setDraftStatus(filters.status);
              setDraftPriority(filters.priority);
              setDraftSection(filters.sectionName);
              setFilterSheetOpen(true);
            }}
          >
            <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.filterBtn}>
              <Filter size={18} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
        </View>

        {/* Loading Skeleton */}
        {loading && !workspace ? (
          <View style={{ gap: 8 }}>
            <ActivityIndicator color={tokens.primary} style={{ marginVertical: 16 }} />
          </View>
        ) : null}

        {/* Error State */}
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
              Unable to load notices
            </Text>
            <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>{errorText}</Text>
            <Pressable onPress={props.onRefresh}>
              <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>Retry</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}

        {/* Notices List */}
        {!errorText
          ? notices.map((n) => {
              const badgeBg =
                n.statusLabel === "Important"
                  ? tokens.pinkTintBg
                  : n.statusLabel === "Expiring Soon"
                    ? tokens.warningTintBg
                    : n.statusLabel === "Archived"
                      ? tokens.blueTintBg
                      : tokens.successTintBg;
              const badgeColor =
                n.statusLabel === "Important"
                  ? tokens.pinkTintText
                  : n.statusLabel === "Expiring Soon"
                    ? tokens.warningTintText
                    : n.statusLabel === "Archived"
                      ? tokens.blueTintText
                      : tokens.successTintText;

              return (
                <Pressable
                  key={n.id}
                  onPress={() => openNoticeDetails(n)}
                  style={[
                    styles.noticeCard,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.iconTile, { backgroundColor: badgeBg }]}>
                    {n.statusLabel === "Important" ? (
                      <Star size={20} color={badgeColor} />
                    ) : n.statusLabel === "Expiring Soon" ? (
                      <Clock size={20} color={badgeColor} />
                    ) : n.statusLabel === "Archived" ? (
                      <Archive size={20} color={badgeColor} />
                    ) : (
                      <Megaphone size={20} color={badgeColor} />
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.rowBetween}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                        {!n.isReadByMe ? (
                          <View style={[styles.unreadDot, { backgroundColor: tokens.primary }]} />
                        ) : null}
                        <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary, flex: 1 }]}>
                          {n.title}
                        </Text>
                      </View>
                      <View style={[styles.miniPill, { backgroundColor: badgeBg }]}>
                        <Text style={{ color: badgeColor, fontSize: 10, fontWeight: "700" }}>
                          {n.statusLabel}
                        </Text>
                      </View>
                    </View>
                    <Text numberOfLines={2} style={[styles.cardSub, { color: tokens.textSecondary, marginTop: 3 }]}>
                      {n.body}
                    </Text>
                    <View style={[styles.rowBetween, { marginTop: 6 }]}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flex: 1 }}>
                        <Calendar size={12} color={tokens.textSecondary} />
                        <Text numberOfLines={1} style={{ color: tokens.textSecondary, fontSize: 11 }}>
                          {n.publishDate}
                          {n.expiryDate ? ` • Expires: ${n.expiryDate}` : ` • ${n.targetClassesLabel}`}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        {n.attachments.length > 0 ? (
                          <Paperclip size={13} color={tokens.primary} />
                        ) : null}
                        <ChevronRight size={16} color={tokens.primary} />
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })
          : null}

        {/* Empty State */}
        {!loading && !errorText && notices.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
              <Bell size={22} color={tokens.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
              {t("noticeBoard.emptyTitle", "No Results Found")}
            </Text>
            <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
              {t("noticeBoard.emptyBody", "Try another search term or change your filters.")}
            </Text>
            <Pressable
              onPress={() =>
                props.onChangeFilters({
                  tab: "all",
                  className: "ALL",
                  sectionName: "ALL",
                  category: "ALL",
                  status: "ALL",
                  priority: "ALL",
                  search: "",
                })
              }
            >
              <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>Reset Filters</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {/* Advanced Filter Bottom Sheet */}
      <Modal visible={filterSheetOpen} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("noticeBoard.filterTitle", "Filter Notices")}
              </Text>
              <Pressable onPress={() => setFilterSheetOpen(false)}>
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>

            <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Category</Text>
            <View style={styles.chipWrap}>
              {["ALL", ...(workspace?.filterOptions.categories ?? ["NOTICE", "EXAM", "HOLIDAY"])].map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => setDraftCat(cat)}
                  style={[
                    styles.chip,
                    draftCat === cat
                      ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
                      : { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ color: draftCat === cat ? "#FFFFFF" : tokens.textPrimary, fontSize: 11, fontWeight: "600" }}>
                    {cat === "ALL" ? "All" : cat}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Status</Text>
            <View style={styles.chipWrap}>
              {["ALL", "Important", "Active", "Expiring Soon"].map((st) => (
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
              {["ALL", "IMPORTANT", "URGENT", "NORMAL"].map((pr) => (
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
                  setDraftCat("ALL");
                  setDraftStatus("ALL");
                  setDraftPriority("ALL");
                  setDraftSection("ALL");
                  setFilterSheetOpen(false);
                  props.onChangeFilters({
                    category: "ALL",
                    status: "ALL",
                    priority: "ALL",
                    sectionName: "ALL",
                  });
                }}
              >
                <Text style={{ color: tokens.textPrimary, fontSize: 13, fontWeight: "700" }}>
                  {t("noticeBoard.reset", "Reset")}
                </Text>
              </Pressable>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => {
                  setFilterSheetOpen(false);
                  props.onChangeFilters({
                    category: draftCat,
                    status: draftStatus,
                    priority: draftPriority,
                    sectionName: draftSection,
                  });
                }}
              >
                <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>
                    {t("noticeBoard.applyFilters", "Apply Filters")}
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
  bellBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDotBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  boardContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 110, gap: 10 },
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
  filterBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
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
  cardSub: { fontSize: 12, lineHeight: 17 },
  sectionTitle: { fontSize: 13, fontWeight: "700" },
  detailTitle: { fontSize: 18, fontWeight: "800", lineHeight: 24 },
  bodyCopy: { fontSize: 14, lineHeight: 21 },
  pillBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  miniPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  previewChipBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dlCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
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
  controlBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  zoomPill: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  previewHeader: {
    borderBottomWidth: 1,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  previewMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  secondaryBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  smallBtn: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  smallBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  toast: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 14, fontWeight: "700" },
  emptySub: { fontSize: 12, textAlign: "center" },
  dropdown: {
    marginHorizontal: 16,
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    zIndex: 40,
  },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 10 },
  dropdownText: { fontSize: 13, fontWeight: "600" },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,15,35,0.5)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  modalTitle: { fontSize: 16, fontWeight: "800" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
});
