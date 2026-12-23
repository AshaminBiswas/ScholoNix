import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
  Calendar,
  CalendarCheck,
  CheckCheck,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  Filter,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  MoreVertical,
  Paperclip,
  Plus,
  Search,
  Send,
  SquarePen,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type CommHubAttachmentDTO,
  type CommHubCircularDTO,
  type CommHubEventDTO,
  type CommHubMessageDTO,
  type CommHubNoticeDTO,
  type CommHubRecipientCategory,
  type CommHubRoomDetailResponse,
  type CommHubTabKey,
  type CommHubWorkspaceResponse,
} from "@scholonix/mobile-shared";

type ActiveScreen =
  | { kind: "hub" }
  | { kind: "room"; roomId: string }
  | { kind: "compose" }
  | { kind: "notice"; noticeId: string }
  | { kind: "circular"; circularId: string }
  | { kind: "event"; eventId: string };

type MessageFilter = "All" | "Unread" | "Students" | "Parents" | "Staff" | "Groups";

export interface TeacherCommunicationHubViewProps {
  mode: "light" | "dark";
  workspace: CommHubWorkspaceResponse | null;
  roomDetail: CommHubRoomDetailResponse | null;
  roomLoading?: boolean;
  loading?: boolean;
  initialTab?: CommHubTabKey;
  errorText?: string | null;
  onRefresh: () => void;
  onLoadRoom: (roomId: string) => void;
  onSendRoomMessage: (payload: {
    roomId: string;
    body: string;
    replyToMessageId?: string | null;
    replyToSnippet?: string | null;
    attachmentId?: string | null;
  }) => Promise<void>;
  onComposeBroadcast: (payload: {
    recipients: Array<{
      targetType: "ROOM" | "USER";
      roomId?: string | null;
      userId?: string | null;
      label?: string;
    }>;
    subject?: string;
    body: string;
    attachmentId?: string | null;
  }) => Promise<void>;
  onToggleMuteRoom: (roomId: string, muted: boolean) => Promise<void>;
  onAckNotice: (noticeId: string) => Promise<void>;
  onMarkNoticeRead: (noticeId: string) => Promise<void>;
  onToggleEventRsvp: (eventId: string) => Promise<{ isRsvpedByMe: boolean; rsvpCount: number }>;
  onCreateCircular: (payload: {
    circularNumber: string;
    title: string;
    body: string;
    department: string;
    applicableTo: string;
    validUntil?: string | null;
    pageCount: number;
    attachmentId?: string | null;
  }) => Promise<void>;
  onDeleteCircular: (circularId: string) => Promise<void>;
  onUploadAttachment: (scope: "MESSAGE" | "CIRCULAR") => Promise<CommHubAttachmentDTO | null>;
  onOpenAssetUrl: (url: string) => void;
  onExportChatSummary?: (title: string, messages: CommHubMessageDTO[]) => void;
}

const MONTH_ABBR = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

function parseDateBadge(isoDate: string): { day: string; month: string } {
  const parts = isoDate.slice(0, 10).split("-");
  const m = Number(parts[1] ?? 1);
  const d = parts[2] ?? "01";
  return {
    day: d.padStart(2, "0"),
    month: MONTH_ABBR[(m - 1 + 12) % 12] ?? "JAN",
  };
}

function formatShortTime(iso: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "PDF";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function TeacherCommunicationHubView(props: TeacherCommunicationHubViewProps) {
  const { mode, workspace, roomDetail, roomLoading, loading } = props;
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [screen, setScreen] = useState<ActiveScreen>({ kind: "hub" });
  const [activeTab, setActiveTab] = useState<CommHubTabKey>(props.initialTab ?? "messages");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [msgFilter, setMsgFilter] = useState<MessageFilter>("All");
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Message room state
  const [roomDraft, setRoomDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<{ id: string; snippet: string } | null>(null);
  const [roomAttachment, setRoomAttachment] = useState<CommHubAttachmentDTO | null>(null);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);

  // Compose state
  const [composeCat, setComposeCat] = useState<CommHubRecipientCategory>("GROUPS");
  const [composeSearch, setComposeSearch] = useState("");
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeAttachment, setComposeAttachment] = useState<CommHubAttachmentDTO | null>(null);

  // Create circular modal state
  const [circularModalOpen, setCircularModalOpen] = useState(false);
  const [circNumber, setCircNumber] = useState(`CIR/${new Date().getFullYear()}/`);
  const [circTitle, setCircTitle] = useState("");
  const [circDept, setCircDept] = useState("Examination Cell");
  const [circApplicable, setCircApplicable] = useState("All Faculty & Parents");
  const [circValidUntil, setCircValidUntil] = useState("");
  const [circPages, setCircPages] = useState("1");
  const [circBody, setCircBody] = useState("");
  const [circAttachment, setCircAttachment] = useState<CommHubAttachmentDTO | null>(null);

  const flash = useCallback((ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  const openRoom = useCallback(
    (roomId: string) => {
      setReplyTarget(null);
      setRoomAttachment(null);
      setRoomMenuOpen(false);
      setScreen({ kind: "room", roomId });
      props.onLoadRoom(roomId);
    },
    [props],
  );

  const openNotice = useCallback(
    (notice: CommHubNoticeDTO) => {
      setScreen({ kind: "notice", noticeId: notice.id });
      if (!notice.isReadByMe) {
        void props.onMarkNoticeRead(notice.id).catch(() => undefined);
      }
    },
    [props],
  );

  const stats = workspace?.stats ?? {
    messagesCount: 0,
    unreadMessagesCount: 0,
    noticesCount: 0,
    eventsCount: 0,
    circularsCount: 0,
  };

  const rooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (workspace?.rooms ?? []).filter((r) => {
      const matchesQ =
        !q || `${r.title} ${r.lastMessagePreview}`.toLowerCase().includes(q);
      let matchesFilter = true;
      if (msgFilter === "Unread") matchesFilter = r.unreadCount > 0;
      else if (msgFilter === "Students") matchesFilter = r.roleTags.includes("STUDENTS");
      else if (msgFilter === "Parents") matchesFilter = r.roleTags.includes("PARENTS");
      else if (msgFilter === "Staff")
        matchesFilter = r.roleTags.includes("STAFF") || r.roleTags.includes("TEACHERS");
      else if (msgFilter === "Groups") matchesFilter = r.roleTags.includes("GROUPS");
      return matchesQ && matchesFilter;
    });
  }, [workspace?.rooms, searchQuery, msgFilter]);

  const notices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (workspace?.notices ?? []).filter(
      (n) => !q || `${n.title} ${n.category} ${n.body}`.toLowerCase().includes(q),
    );
  }, [workspace?.notices, searchQuery]);

  const circulars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (workspace?.circulars ?? []).filter(
      (c) =>
        !q ||
        `${c.circularNumber} ${c.title} ${c.department} ${c.body}`.toLowerCase().includes(q),
    );
  }, [workspace?.circulars, searchQuery]);

  const events = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (workspace?.events ?? []).filter(
      (e) =>
        !q ||
        `${e.title} ${e.venueName ?? ""} ${e.categoryName} ${e.organizerName ?? ""}`
          .toLowerCase()
          .includes(q),
    );
  }, [workspace?.events, searchQuery]);

  const filteredRecipients = useMemo(() => {
    const q = composeSearch.trim().toLowerCase();
    return (workspace?.recipients ?? []).filter(
      (r) =>
        r.category === composeCat &&
        (!q || `${r.label} ${r.subtitle}`.toLowerCase().includes(q)),
    );
  }, [workspace?.recipients, composeCat, composeSearch]);

  const selectedSummary = useMemo(() => {
    const map = new Map((workspace?.recipients ?? []).map((r) => [r.id, r]));
    let total = 0;
    for (const id of selectedRecipientIds) {
      total += map.get(id)?.recipientCount ?? 1;
    }
    return { items: selectedRecipientIds.length, recipients: total };
  }, [workspace?.recipients, selectedRecipientIds]);

  const activeNotice: CommHubNoticeDTO | null =
    screen.kind === "notice"
      ? (workspace?.notices ?? []).find((n) => n.id === screen.noticeId) ?? null
      : null;

  const activeCircular: CommHubCircularDTO | null =
    screen.kind === "circular"
      ? (workspace?.circulars ?? []).find((c) => c.id === screen.circularId) ?? null
      : null;

  const activeEvent: CommHubEventDTO | null =
    screen.kind === "event"
      ? (workspace?.events ?? []).find((e) => e.id === screen.eventId) ?? null
      : null;

  const handleSendRoom = async () => {
    if (screen.kind !== "room") return;
    const text = roomDraft.trim();
    if (!text) return;
    setBusy(true);
    try {
      await props.onSendRoomMessage({
        roomId: screen.roomId,
        body: text,
        replyToMessageId: replyTarget?.id ?? null,
        replyToSnippet: replyTarget?.snippet ?? null,
        attachmentId: roomAttachment?.id ?? null,
      });
      setRoomDraft("");
      setReplyTarget(null);
      setRoomAttachment(null);
    } catch (err) {
      flash(false, err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setBusy(false);
    }
  };

  const handleComposeSubmit = async () => {
    const map = new Map((workspace?.recipients ?? []).map((r) => [r.id, r]));
    const recipients = selectedRecipientIds
      .map((id) => map.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map((r) => ({
        targetType: r.targetType,
        roomId: r.roomId,
        userId: r.userId,
        label: r.label,
      }));
    if (recipients.length === 0) {
      flash(false, "Please select at least one recipient.");
      return;
    }
    if (!composeBody.trim()) {
      flash(false, "Please enter a message before sending.");
      return;
    }
    setBusy(true);
    try {
      await props.onComposeBroadcast({
        recipients,
        subject: composeSubject.trim() || undefined,
        body: composeBody.trim(),
        attachmentId: composeAttachment?.id ?? null,
      });
      setComposeBody("");
      setComposeSubject("");
      setComposeAttachment(null);
      setSelectedRecipientIds([]);
      flash(true, "Message sent to selected recipients.");
      setScreen({ kind: "hub" });
    } catch (err) {
      flash(false, err instanceof Error ? err.message : "Failed to deliver message.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCircular = async () => {
    if (!circNumber.trim() || !circTitle.trim() || !circBody.trim()) {
      flash(false, "Circular number, title, and body are required.");
      return;
    }
    setBusy(true);
    try {
      await props.onCreateCircular({
        circularNumber: circNumber.trim(),
        title: circTitle.trim(),
        body: circBody.trim(),
        department: circDept.trim() || "Administration",
        applicableTo: circApplicable.trim() || "All Faculty & Parents",
        validUntil: circValidUntil.trim() || null,
        pageCount: Math.max(1, Number(circPages) || 1),
        attachmentId: circAttachment?.id ?? null,
      });
      setCircularModalOpen(false);
      setCircTitle("");
      setCircBody("");
      setCircValidUntil("");
      setCircPages("1");
      setCircAttachment(null);
      setCircNumber(`CIR/${new Date().getFullYear()}/`);
      flash(true, "Circular published and synced to Student & Parent apps.");
    } catch (err) {
      flash(false, err instanceof Error ? err.message : "Failed to publish circular.");
    } finally {
      setBusy(false);
    }
  };

  const handleAttach = async (target: "room" | "compose" | "circular") => {
    try {
      const uploaded = await props.onUploadAttachment(target === "circular" ? "CIRCULAR" : "MESSAGE");
      if (!uploaded) return;
      if (target === "room") setRoomAttachment(uploaded);
      else if (target === "compose") setComposeAttachment(uploaded);
      else setCircAttachment(uploaded);
      flash(true, `Attached ${uploaded.fileName}`);
    } catch (err) {
      flash(false, err instanceof Error ? err.message : "Upload failed.");
    }
  };

  const renderHeroHeader = (
    title: string,
    subtitle: string,
    icon: React.ReactNode,
    showBack = false,
    rightAction?: React.ReactNode,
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
        {rightAction}
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => {
              setRoomMenuOpen(false);
              setScreen({ kind: "hub" });
            }}
            style={styles.heroIconBtn}
          >
            <X size={20} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
    </LinearGradient>
  );

  // =========================================================================
  // SUB-SCREEN: MESSAGE ROOM
  // =========================================================================
  if (screen.kind === "room") {
    const activeRoom =
      roomDetail?.room ?? (workspace?.rooms ?? []).find((r) => r.id === screen.roomId);
    const messages = roomDetail?.messages ?? [];

    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHeroHeader(
          activeRoom?.title || "Conversation",
          `${activeRoom?.participantCount ?? 0} participants${activeRoom?.isMuted ? " • Muted" : ""}`,
          <Users size={22} color="#FFFFFF" />,
          true,
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Conversation options"
            onPress={() => setRoomMenuOpen((v) => !v)}
            style={styles.heroIconBtn}
          >
            <MoreVertical size={20} color="#FFFFFF" />
          </Pressable>,
        )}

        {roomMenuOpen ? (
          <View
            style={[
              styles.dropdown,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Pressable
              style={styles.dropdownItem}
              onPress={() => {
                setRoomMenuOpen(false);
                if (!activeRoom) return;
                void props
                  .onToggleMuteRoom(activeRoom.id, !activeRoom.isMuted)
                  .then(() =>
                    flash(
                      true,
                      !activeRoom.isMuted
                        ? "Muted notifications."
                        : "Notifications unmuted.",
                    ),
                  )
                  .catch((e) => flash(false, e instanceof Error ? e.message : "Failed."));
              }}
            >
              <Text style={[styles.dropdownText, { color: tokens.textPrimary }]}>
                {activeRoom?.isMuted
                  ? t("commHub.unmuteNotifications", "Unmute Notifications")
                  : t("commHub.muteNotifications", "Mute Notifications")}
              </Text>
            </Pressable>
            <Pressable
              style={styles.dropdownItem}
              onPress={() => {
                setRoomMenuOpen(false);
                setParticipantsOpen(true);
              }}
            >
              <Text style={[styles.dropdownText, { color: tokens.textPrimary }]}>
                {t("commHub.viewParticipants", "View Participants")}
              </Text>
            </Pressable>
            <Pressable
              style={styles.dropdownItem}
              onPress={() => {
                setRoomMenuOpen(false);
                if (props.onExportChatSummary && activeRoom) {
                  props.onExportChatSummary(activeRoom.title, messages);
                  flash(true, "Chat summary exported.");
                } else {
                  flash(true, `${messages.length} message(s) ready to export.`);
                }
              }}
            >
              <Text style={[styles.dropdownText, { color: tokens.textPrimary }]}>
                {t("commHub.exportChat", "Export Chat Summary")}
              </Text>
            </Pressable>
          </View>
        ) : null}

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

        <ScrollView contentContainerStyle={styles.threadContent}>
          {roomLoading ? (
            <ActivityIndicator color={tokens.primary} style={{ marginTop: 32 }} />
          ) : messages.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <MessageSquare size={26} color={tokens.primary} />
              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                Start the conversation
              </Text>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                Messages and attachments are synced instantly to enrolled members.
              </Text>
            </View>
          ) : (
            messages.map((m) => (
              <View
                key={m.id}
                style={[styles.bubbleWrap, m.isMine ? styles.bubbleMineWrap : styles.bubbleOtherWrap]}
              >
                {m.isMine ? (
                  <LinearGradient
                    colors={["#A52BFF", "#6815F5", "#1535D9"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.bubbleMine}
                  >
                    {m.replyToSnippet ? (
                      <View style={styles.replyQuoteMine}>
                        <Text numberOfLines={1} style={styles.replyQuoteMineText}>
                          {m.replyToSnippet}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={styles.bubbleMineText}>{m.body}</Text>
                    {m.attachment ? (
                      <Pressable
                        onPress={() => props.onOpenAssetUrl(m.attachment!.downloadUrl)}
                        style={styles.msgAttachmentMine}
                      >
                        <FileText size={16} color="#FFFFFF" />
                        <Text numberOfLines={1} style={styles.msgAttachmentMineText}>
                          {m.attachment.fileName}
                        </Text>
                        <Download size={14} color="#FFFFFF" />
                      </Pressable>
                    ) : null}
                    <View style={styles.bubbleMetaRow}>
                      <Text style={styles.bubbleMineTime}>{formatShortTime(m.createdAt)}</Text>
                      <CheckCheck size={13} color="#FFFFFF" />
                    </View>
                  </LinearGradient>
                ) : (
                  <View
                    style={[
                      styles.bubbleOther,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text style={[styles.bubbleSender, { color: tokens.primary }]}>
                      {m.senderName}
                    </Text>
                    {m.replyToSnippet ? (
                      <View style={[styles.replyQuoteOther, { backgroundColor: tokens.lavenderBg }]}>
                        <Text numberOfLines={1} style={{ color: tokens.textSecondary, fontSize: 11 }}>
                          {m.replyToSnippet}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={[styles.bubbleOtherText, { color: tokens.textPrimary }]}>
                      {m.body}
                    </Text>
                    {m.attachment ? (
                      <Pressable
                        onPress={() => props.onOpenAssetUrl(m.attachment!.downloadUrl)}
                        style={[styles.msgAttachmentOther, { backgroundColor: tokens.lavenderBg }]}
                      >
                        <FileText size={16} color={tokens.primary} />
                        <Text numberOfLines={1} style={{ color: tokens.primary, fontSize: 12, fontWeight: "600", flex: 1 }}>
                          {m.attachment.fileName}
                        </Text>
                        <Download size={14} color={tokens.primary} />
                      </Pressable>
                    ) : null}
                    <View style={styles.bubbleMetaRow}>
                      <Pressable
                        onPress={() =>
                          setReplyTarget({
                            id: m.id,
                            snippet: `${m.senderName}: ${m.body.slice(0, 60)}`,
                          })
                        }
                      >
                        <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "600" }}>
                          {t("commHub.reply", "Reply")}
                        </Text>
                      </Pressable>
                      <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                        {formatShortTime(m.createdAt)}
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            ))
          )}
        </ScrollView>

        <View
          style={[
            styles.composerFooter,
            { backgroundColor: tokens.surfaceCard, borderTopColor: tokens.surfaceBorder },
          ]}
        >
          {replyTarget ? (
            <View style={[styles.replyBanner, { backgroundColor: tokens.lavenderBg }]}>
              <Text numberOfLines={1} style={{ color: tokens.primary, fontSize: 12, flex: 1 }}>
                Replying to: {replyTarget.snippet}
              </Text>
              <Pressable onPress={() => setReplyTarget(null)}>
                <X size={15} color={tokens.primary} />
              </Pressable>
            </View>
          ) : null}
          {roomAttachment ? (
            <View style={[styles.replyBanner, { backgroundColor: tokens.successTintBg }]}>
              <Text numberOfLines={1} style={{ color: tokens.successTintText, fontSize: 12, flex: 1 }}>
                {roomAttachment.fileName} ({formatBytes(roomAttachment.fileSizeBytes)})
              </Text>
              <Pressable onPress={() => setRoomAttachment(null)}>
                <X size={15} color={tokens.successTintText} />
              </Pressable>
            </View>
          ) : null}
          <View style={styles.composerRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Attach file"
              onPress={() => void handleAttach("room")}
              style={[styles.attachIconBtn, { backgroundColor: tokens.lavenderBg }]}
            >
              <Paperclip size={18} color={tokens.primary} />
            </Pressable>
            <TextInput
              value={roomDraft}
              onChangeText={setRoomDraft}
              placeholder={t("commHub.typeMessage", "Type a message...")}
              placeholderTextColor={tokens.textSecondary}
              style={[
                styles.composerInput,
                {
                  backgroundColor: tokens.canvasBg,
                  borderColor: tokens.surfaceBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              disabled={busy || !roomDraft.trim()}
              onPress={() => void handleSendRoom()}
            >
              <LinearGradient
                colors={["#A52BFF", "#6815F5", "#1535D9"]}
                style={[styles.sendIconBtn, (busy || !roomDraft.trim()) && { opacity: 0.5 }]}
              >
                <Send size={18} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>
          </View>
        </View>

        <Modal visible={participantsOpen} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                  Participants ({roomDetail?.participants.length ?? 0})
                </Text>
                <Pressable onPress={() => setParticipantsOpen(false)}>
                  <X size={20} color={tokens.textSecondary} />
                </Pressable>
              </View>
              <ScrollView style={{ maxHeight: 300 }}>
                {(roomDetail?.participants ?? []).map((p) => (
                  <View
                    key={p.userId}
                    style={[styles.participantRow, { borderBottomColor: tokens.surfaceBorder }]}
                  >
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      {p.userName}
                    </Text>
                    <View style={[styles.pillBadge, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "600" }}>
                        {p.role}
                      </Text>
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // =========================================================================
  // SUB-SCREEN: COMPOSE MESSAGE
  // =========================================================================
  if (screen.kind === "compose") {
    const categories: Array<{ key: CommHubRecipientCategory; label: string }> = [
      { key: "GROUPS", label: "Groups" },
      { key: "STUDENTS", label: "Students" },
      { key: "PARENTS", label: "Parents" },
      { key: "TEACHERS", label: "Teachers" },
      { key: "STAFF", label: "Admin & Staff" },
    ];

    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHeroHeader(
          t("commHub.newMessage", "New Message"),
          t("commHub.newMessageSub", "Select recipients and compose update"),
          <SquarePen size={22} color="#FFFFFF" />,
          true,
        )}
        <ScrollView contentContainerStyle={styles.bodyContent}>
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

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Recipient Category
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {categories.map((cat) => {
                const active = composeCat === cat.key;
                return (
                  <Pressable
                    key={cat.key}
                    onPress={() => setComposeCat(cat.key)}
                    style={[
                      styles.chip,
                      active
                        ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
                        : { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? "#FFFFFF" : tokens.textPrimary,
                        fontSize: 12,
                        fontWeight: "600",
                      }}
                    >
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View
              style={[
                styles.searchWrap,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Search size={16} color={tokens.textSecondary} />
              <TextInput
                value={composeSearch}
                onChangeText={setComposeSearch}
                placeholder="Search class, group or name..."
                placeholderTextColor={tokens.textSecondary}
                style={[styles.searchInput, { color: tokens.textPrimary }]}
              />
            </View>

            <View style={{ gap: 6, maxHeight: 200 }}>
              <ScrollView nestedScrollEnabled contentContainerStyle={{ gap: 6 }}>
                {filteredRecipients.length === 0 ? (
                  <Text style={{ color: tokens.textSecondary, fontSize: 12, paddingVertical: 8 }}>
                    No recipients found in this category.
                  </Text>
                ) : (
                  filteredRecipients.map((r) => {
                    const checked = selectedRecipientIds.includes(r.id);
                    return (
                      <Pressable
                        key={r.id}
                        onPress={() =>
                          setSelectedRecipientIds((prev) =>
                            checked ? prev.filter((id) => id !== r.id) : [...prev, r.id],
                          )
                        }
                        style={[
                          styles.recipientRow,
                          {
                            backgroundColor: checked ? tokens.lavenderBg : tokens.canvasBg,
                            borderColor: checked ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                            {r.label}
                          </Text>
                          <Text numberOfLines={1} style={[styles.cardSub, { color: tokens.textSecondary }]}>
                            {r.subtitle}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.pillBadge,
                            { backgroundColor: checked ? tokens.primary : tokens.blueTintBg },
                          ]}
                        >
                          <Text
                            style={{
                              color: checked ? "#FFFFFF" : tokens.blueTintText,
                              fontSize: 11,
                              fontWeight: "600",
                            }}
                          >
                            {checked ? "Selected" : r.badgeLabel}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            </View>

            <Text style={{ color: tokens.primary, fontSize: 12, fontWeight: "600" }}>
              {selectedSummary.items > 0
                ? `Selected: ${selectedSummary.items} item(s) (${selectedSummary.recipients} recipients)`
                : "Please select at least one recipient"}
            </Text>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Subject / Topic</Text>
            <TextInput
              value={composeSubject}
              onChangeText={setComposeSubject}
              placeholder="e.g. Unit Test – Chapter 4 Revision"
              placeholderTextColor={tokens.textSecondary}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.canvasBg,
                  borderColor: tokens.surfaceBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />

            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Message</Text>
              <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                {composeBody.length} / 500
              </Text>
            </View>
            <TextInput
              value={composeBody}
              onChangeText={(txt) => setComposeBody(txt.slice(0, 500))}
              multiline
              numberOfLines={4}
              placeholder="Write your update for students, parents, or staff..."
              placeholderTextColor={tokens.textSecondary}
              style={[
                styles.textarea,
                {
                  backgroundColor: tokens.canvasBg,
                  borderColor: tokens.surfaceBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />

            <View
              style={[
                styles.attachBox,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                <Paperclip size={18} color={tokens.primary} />
                <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 12, flex: 1 }}>
                  {composeAttachment
                    ? `${composeAttachment.fileName} (${formatBytes(composeAttachment.fileSizeBytes)})`
                    : "No file attached (PDF/JPG/DOC up to 10 MB)"}
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  composeAttachment
                    ? setComposeAttachment(null)
                    : void handleAttach("compose")
                }
                style={[styles.chip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
              >
                <Text style={{ color: tokens.primary, fontSize: 12, fontWeight: "600" }}>
                  {composeAttachment ? "Remove" : "Attach"}
                </Text>
              </Pressable>
            </View>

            <Pressable disabled={busy} onPress={() => void handleComposeSubmit()}>
              <LinearGradient
                colors={["#A52BFF", "#6815F5", "#1535D9"]}
                style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
              >
                <Send size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {busy ? "Sending..." : t("commHub.sendMessage", "Send Message")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // =========================================================================
  // SUB-SCREEN: NOTICE DETAILS
  // =========================================================================
  if (screen.kind === "notice" && activeNotice) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHeroHeader(
          t("commHub.noticeDetails", "Notice Details"),
          "Official school announcement",
          <Megaphone size={22} color="#FFFFFF" />,
          true,
        )}
        <ScrollView contentContainerStyle={styles.bodyContent}>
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

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={[styles.pillBadge, { backgroundColor: tokens.successTintBg }]}>
                <Text style={{ color: tokens.successTintText, fontSize: 11, fontWeight: "600" }}>
                  {activeNotice.category}
                </Text>
              </View>
              <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
                Published: {activeNotice.publishDate}
              </Text>
            </View>
            <Text style={[styles.detailTitle, { color: tokens.textPrimary }]}>
              {activeNotice.title}
            </Text>

            <View
              style={[
                styles.metaGrid,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.metaCell}>
                <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Published By</Text>
                <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                  {activeNotice.publishedBy}
                </Text>
              </View>
              <View style={styles.metaCell}>
                <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Valid Until</Text>
                <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                  {activeNotice.validUntil || "Ongoing"}
                </Text>
              </View>
              <View style={[styles.metaFull, { borderTopColor: tokens.surfaceBorder }]}>
                <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>
                  Target Audience
                </Text>
                <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                  {activeNotice.targetAudience}
                </Text>
              </View>
            </View>

            <Text style={[styles.bodyCopy, { color: tokens.textPrimary }]}>
              {activeNotice.body}
            </Text>

            {activeNotice.requiresAcknowledgement && !activeNotice.isAcknowledgedByMe ? (
              <Pressable
                onPress={() =>
                  void props
                    .onAckNotice(activeNotice.id)
                    .then(() => flash(true, "Notice acknowledged."))
                    .catch((e) => flash(false, e instanceof Error ? e.message : "Failed."))
                }
              >
                <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtn}>
                  <CheckCheck size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Acknowledge Notice</Text>
                </LinearGradient>
              </Pressable>
            ) : null}
          </View>

          {activeNotice.attachments.map((att) => (
            <View
              key={att.id}
              style={[
                styles.attRowCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={[styles.iconTile, { backgroundColor: tokens.pinkTintBg }]}>
                <FileText size={20} color={tokens.pinkTintText} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {att.name}
                </Text>
                <Text style={[styles.cardSub, { color: tokens.textSecondary }]}>
                  {att.sizeKb ? `${att.sizeKb} KB • ` : ""}PDF Document
                </Text>
              </View>
              {att.fileUrl ? (
                <Pressable onPress={() => props.onOpenAssetUrl(att.fileUrl!)}>
                  <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.smallPillBtn}>
                    <Download size={14} color="#FFFFFF" />
                    <Text style={styles.smallPillBtnText}>
                      {t("commHub.download", "Download")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              ) : null}
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  // =========================================================================
  // SUB-SCREEN: CIRCULAR DETAILS
  // =========================================================================
  if (screen.kind === "circular" && activeCircular) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHeroHeader(
          t("commHub.circularDetails", "Circular Details"),
          "Official administrative circular",
          <FileText size={22} color="#FFFFFF" />,
          true,
          workspace?.canManageCirculars && !activeCircular.id.startsWith("notice-circ:") ? (
            <Pressable
              accessibilityLabel="Delete circular"
              onPress={() =>
                void props
                  .onDeleteCircular(activeCircular.id)
                  .then(() => {
                    flash(true, "Circular deleted.");
                    setScreen({ kind: "hub" });
                  })
                  .catch((e) => flash(false, e instanceof Error ? e.message : "Failed."))
              }
              style={styles.heroIconBtn}
            >
              <Trash2 size={18} color="#FFFFFF" />
            </Pressable>
          ) : undefined,
        )}
        <ScrollView contentContainerStyle={styles.bodyContent}>
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={[styles.pillBadge, { backgroundColor: tokens.lavenderBg }]}>
                <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "700" }}>
                  {activeCircular.circularNumber}
                </Text>
              </View>
              <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
                {activeCircular.publishDate}
              </Text>
            </View>
            <Text style={[styles.detailTitle, { color: tokens.textPrimary }]}>
              {activeCircular.title}
            </Text>

            <View
              style={[
                styles.metaGrid,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.metaCell}>
                <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Department</Text>
                <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                  {activeCircular.department}
                </Text>
              </View>
              <View style={styles.metaCell}>
                <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Applicable To</Text>
                <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                  {activeCircular.applicableTo}
                </Text>
              </View>
            </View>

            <Text style={[styles.bodyCopy, { color: tokens.textPrimary }]}>
              {activeCircular.body}
            </Text>
          </View>

          {activeCircular.fileName || activeCircular.downloadUrl ? (
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={[styles.iconTile, { backgroundColor: tokens.pinkTintBg }]}>
                  <FileText size={22} color={tokens.pinkTintText} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {activeCircular.fileName || `${activeCircular.circularNumber}.pdf`}
                  </Text>
                  <Text style={[styles.cardSub, { color: tokens.textSecondary }]}>
                    {formatBytes(activeCircular.fileSizeBytes)} • {activeCircular.pageCount} Pages •{" "}
                    {activeCircular.downloadCount} downloads
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                  onPress={() => {
                    if (activeCircular.fileUrl || activeCircular.downloadUrl) {
                      props.onOpenAssetUrl(
                        (activeCircular.fileUrl || activeCircular.downloadUrl)!,
                      );
                    }
                  }}
                >
                  <Eye size={16} color={tokens.textPrimary} />
                  <Text style={{ color: tokens.textPrimary, fontSize: 12, fontWeight: "600" }}>
                    {t("commHub.previewPdf", "Preview PDF")}
                  </Text>
                </Pressable>
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => {
                    if (activeCircular.downloadUrl) {
                      props.onOpenAssetUrl(activeCircular.downloadUrl);
                    }
                  }}
                >
                  <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtnSm}>
                    <Download size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>
                      {t("commHub.download", "Download")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  // =========================================================================
  // SUB-SCREEN: EVENT DETAILS
  // =========================================================================
  if (screen.kind === "event" && activeEvent) {
    const badge = parseDateBadge(activeEvent.startDate);
    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHeroHeader(
          t("commHub.eventDetails", "Event Details"),
          "School calendar & schedule",
          <Calendar size={22} color="#FFFFFF" />,
          true,
        )}
        <ScrollView contentContainerStyle={styles.bodyContent}>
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

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <View style={[styles.dateBoxLg, { backgroundColor: tokens.warningTintBg }]}>
                <Text style={[styles.dateDayLg, { color: tokens.warningTintText }]}>
                  {badge.day}
                </Text>
                <Text style={[styles.dateMonthLg, { color: tokens.warningTintText }]}>
                  {badge.month}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={[styles.pillBadge, { backgroundColor: tokens.successTintBg, alignSelf: "flex-start" }]}>
                  <Text style={{ color: tokens.successTintText, fontSize: 11, fontWeight: "600" }}>
                    {activeEvent.status}
                  </Text>
                </View>
                <Text style={[styles.detailTitle, { color: tokens.textPrimary, marginTop: 4 }]}>
                  {activeEvent.title}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.eventMetaCard,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.eventMetaRow}>
                <Clock size={16} color={tokens.primary} />
                <Text style={{ color: tokens.textPrimary, fontSize: 13 }}>
                  {activeEvent.startTime && activeEvent.endTime
                    ? `${activeEvent.startTime} – ${activeEvent.endTime}`
                    : activeEvent.startDate}
                </Text>
              </View>
              <View style={styles.eventMetaRow}>
                <MapPin size={16} color={tokens.electricBlue} />
                <Text style={{ color: tokens.textPrimary, fontSize: 13 }}>
                  {activeEvent.venueName || "School Campus"}
                </Text>
              </View>
              <View style={styles.eventMetaRow}>
                <User size={16} color={tokens.success} />
                <Text style={{ color: tokens.textPrimary, fontSize: 13 }}>
                  {activeEvent.organizerName || activeEvent.categoryName}
                </Text>
              </View>
            </View>

            <Text style={[styles.bodyCopy, { color: tokens.textPrimary }]}>
              {activeEvent.description ||
                "Scheduled school event synced with the academic calendar."}
            </Text>

            <Pressable
              disabled={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  const res = await props.onToggleEventRsvp(activeEvent.id);
                  flash(
                    true,
                    res.isRsvpedByMe
                      ? "Event added to your teaching schedule."
                      : "Event removed from your schedule.",
                  );
                } catch (e) {
                  flash(false, e instanceof Error ? e.message : "Failed.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LinearGradient
                colors={activeEvent.isRsvpedByMe ? ["#0B825B", "#065F46"] : ["#A52BFF", "#6815F5", "#1535D9"]}
                style={styles.primaryBtn}
              >
                <CalendarCheck size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {activeEvent.isRsvpedByMe
                    ? t("commHub.addedToSchedule", "Added to Schedule")
                    : t("commHub.addToSchedule", "Add to My Schedule")}
                  {activeEvent.rsvpCount > 0 ? ` (${activeEvent.rsvpCount})` : ""}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // =========================================================================
  // MAIN HUB SCREEN
  // =========================================================================
  const statCards: Array<{
    key: CommHubTabKey;
    label: string;
    value: number;
    tintBg: string;
    tintText: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "messages",
      label: t("commHub.tabMessages", "Messages"),
      value: stats.messagesCount,
      tintBg: tokens.lavenderBg,
      tintText: tokens.primary,
      icon: <Mail size={16} color={tokens.primary} />,
    },
    {
      key: "notices",
      label: t("commHub.tabNotices", "Notices"),
      value: stats.noticesCount,
      tintBg: tokens.successTintBg,
      tintText: tokens.successTintText,
      icon: <Megaphone size={16} color={tokens.successTintText} />,
    },
    {
      key: "events",
      label: t("commHub.tabEvents", "Events"),
      value: stats.eventsCount,
      tintBg: tokens.warningTintBg,
      tintText: tokens.warningTintText,
      icon: <Calendar size={16} color={tokens.warningTintText} />,
    },
    {
      key: "circulars",
      label: t("commHub.tabCirculars", "Circulars"),
      value: stats.circularsCount,
      tintBg: tokens.pinkTintBg,
      tintText: tokens.pinkTintText,
      icon: <FileText size={16} color={tokens.pinkTintText} />,
    },
  ];

  const tabs: Array<{ key: CommHubTabKey; label: string }> = [
    { key: "messages", label: t("commHub.tabMessages", "Messages") },
    { key: "notices", label: t("commHub.tabNotices", "Notices") },
    { key: "circulars", label: t("commHub.tabCirculars", "Circulars") },
    { key: "events", label: t("commHub.tabEvents", "Events") },
  ];

  const filterChips: Array<{ key: MessageFilter; label: string }> = [
    { key: "All", label: "All" },
    { key: "Unread", label: "Unread Only" },
    { key: "Students", label: "Students" },
    { key: "Parents", label: "Parents" },
    { key: "Staff", label: "Teachers & Staff" },
    { key: "Groups", label: "Groups" },
  ];

  const visibleCount =
    activeTab === "messages"
      ? rooms.length
      : activeTab === "notices"
        ? notices.length
        : activeTab === "circulars"
          ? circulars.length
          : events.length;

  return (
    <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
      {renderHeroHeader(
        t("commHub.title", "Communication"),
        t("commHub.subtitle", "Stay connected with students, parents & staff"),
        <MessageSquare size={22} color="#FFFFFF" />,
        false,
        workspace?.storage ? (
          <View style={styles.storagePill}>
            <Text style={styles.storagePillText}>
              {workspace.storage.activeProvider.toUpperCase()}
            </Text>
          </View>
        ) : undefined,
      )}

      <ScrollView contentContainerStyle={styles.hubContent}>
        {/* 4 Summary Stat Cards */}
        <View style={styles.statsGrid}>
          {statCards.map((s) => (
            <Pressable
              key={s.key}
              onPress={() => setActiveTab(s.key)}
              style={[
                styles.statCard,
                {
                  backgroundColor: tokens.surfaceCard,
                  borderColor: activeTab === s.key ? tokens.primary : tokens.surfaceBorder,
                },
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

        {/* 4 Navigation Pill Tabs */}
        <View
          style={[
            styles.tabBar,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveTab(tab.key)}
                style={{ flex: 1 }}
              >
                {active ? (
                  <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.tabPillActive}>
                    <Text numberOfLines={1} style={styles.tabTextActive}>
                      {tab.label}
                    </Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.tabPillIdle}>
                    <Text numberOfLines={1} style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                      {tab.label}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Search, Filter & Compose Bar */}
        <View style={styles.searchActionRow}>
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
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={`Search ${activeTab}...`}
              placeholderTextColor={tokens.textSecondary}
              style={[styles.searchInput, { color: tokens.textPrimary }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter conversations"
            onPress={() => setFilterOpen((v) => !v)}
          >
            <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.squareBtn}>
              <Filter size={18} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={activeTab === "circulars" ? "Publish circular" : "Compose message"}
            onPress={() =>
              activeTab === "circulars" && workspace?.canManageCirculars
                ? setCircularModalOpen(true)
                : setScreen({ kind: "compose" })
            }
            style={[
              styles.squareBtn,
              {
                backgroundColor: tokens.surfaceCard,
                borderWidth: 1,
                borderColor: tokens.surfaceBorder,
              },
            ]}
          >
            {activeTab === "circulars" && workspace?.canManageCirculars ? (
              <Plus size={18} color={tokens.primary} />
            ) : (
              <SquarePen size={18} color={tokens.primary} />
            )}
          </Pressable>
        </View>

        {/* Collapsible Filter Chips Drawer */}
        {filterOpen ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Filter Conversations
              </Text>
              <Pressable
                onPress={() => {
                  setSearchQuery("");
                  setMsgFilter("All");
                }}
              >
                <Text style={{ color: tokens.primary, fontSize: 12, fontWeight: "600" }}>
                  Reset
                </Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {filterChips.map((c) => {
                const active = msgFilter === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setMsgFilter(c.key)}
                    style={[
                      styles.chip,
                      active
                        ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
                        : { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? "#FFFFFF" : tokens.textPrimary,
                        fontSize: 12,
                        fontWeight: "600",
                      }}
                    >
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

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

        {props.errorText ? (
          <View style={[styles.toast, { backgroundColor: tokens.pinkTintBg }]}>
            <Text style={{ color: tokens.pinkTintText, fontSize: 12, fontWeight: "600" }}>
              {props.errorText}
            </Text>
          </View>
        ) : null}

        {loading && !workspace ? (
          <ActivityIndicator color={tokens.primary} style={{ marginTop: 28 }} />
        ) : null}

        {/* Panel: Messages */}
        {activeTab === "messages"
          ? rooms.map((r) => (
              <Pressable
                key={r.id}
                onPress={() => openRoom(r.id)}
                style={[
                  styles.listCard,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View
                  style={[
                    styles.avatarCircle,
                    {
                      backgroundColor: r.roleTags.includes("PARENTS")
                        ? tokens.blueTintBg
                        : r.roleTags.includes("STAFF")
                          ? tokens.pinkTintBg
                          : tokens.lavenderBg,
                    },
                  ]}
                >
                  <Users
                    size={20}
                    color={
                      r.roleTags.includes("PARENTS")
                        ? tokens.blueTintText
                        : r.roleTags.includes("STAFF")
                          ? tokens.pinkTintText
                          : tokens.primary
                    }
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {r.title}
                      </Text>
                      {r.participantCount > 1 ? (
                        <View style={[styles.miniPill, { backgroundColor: tokens.lavenderBg }]}>
                          <Text style={{ color: tokens.primary, fontSize: 10, fontWeight: "700" }}>
                            {r.participantCount}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                      {formatShortTime(r.lastMessageAt)}
                    </Text>
                  </View>
                  <View style={[styles.rowBetween, { marginTop: 2 }]}>
                    <Text numberOfLines={1} style={[styles.cardSub, { color: tokens.textSecondary, flex: 1 }]}>
                      {r.lastMessagePreview}
                    </Text>
                    {r.unreadCount > 0 ? (
                      <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.unreadBadge}>
                        <Text style={styles.unreadBadgeText}>{r.unreadCount}</Text>
                      </LinearGradient>
                    ) : null}
                  </View>
                </View>
                <ChevronRight size={18} color={tokens.primary} />
              </Pressable>
            ))
          : null}

        {/* Panel: Notices */}
        {activeTab === "notices"
          ? notices.map((n) => (
              <Pressable
                key={n.id}
                onPress={() => openNotice(n)}
                style={[
                  styles.listCard,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.iconTile, { backgroundColor: tokens.successTintBg }]}>
                  <Megaphone size={20} color={tokens.successTintText} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.rowBetween}>
                    <View style={[styles.miniPill, { backgroundColor: tokens.successTintBg }]}>
                      <Text style={{ color: tokens.successTintText, fontSize: 10, fontWeight: "700" }}>
                        {n.category}
                      </Text>
                    </View>
                    <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                      {n.publishDate}
                    </Text>
                  </View>
                  <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary, marginTop: 4 }]}>
                    {n.title}
                  </Text>
                  <Text numberOfLines={1} style={[styles.cardSub, { color: tokens.textSecondary }]}>
                    {n.body}
                  </Text>
                </View>
                <ChevronRight size={18} color={tokens.primary} />
              </Pressable>
            ))
          : null}

        {/* Panel: Circulars */}
        {activeTab === "circulars"
          ? circulars.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setScreen({ kind: "circular", circularId: c.id })}
                style={[
                  styles.listCard,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.iconTile, { backgroundColor: tokens.pinkTintBg }]}>
                  <FileText size={20} color={tokens.pinkTintText} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.rowBetween}>
                    <View style={[styles.miniPill, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={{ color: tokens.primary, fontSize: 10, fontWeight: "700" }}>
                        {c.circularNumber}
                      </Text>
                    </View>
                    <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                      {c.publishDate}
                    </Text>
                  </View>
                  <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary, marginTop: 4 }]}>
                    {c.title}
                  </Text>
                  <Text numberOfLines={1} style={[styles.cardSub, { color: tokens.textSecondary }]}>
                    {c.department} • {c.fileName ? "1 Attachment" : `${c.pageCount} Pages`}
                  </Text>
                </View>
                <ChevronRight size={18} color={tokens.primary} />
              </Pressable>
            ))
          : null}

        {/* Panel: Events */}
        {activeTab === "events"
          ? events.map((e) => {
              const badge = parseDateBadge(e.startDate);
              return (
                <Pressable
                  key={e.id}
                  onPress={() => setScreen({ kind: "event", eventId: e.id })}
                  style={[
                    styles.listCard,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.dateBox, { backgroundColor: tokens.warningTintBg }]}>
                    <Text style={[styles.dateDay, { color: tokens.warningTintText }]}>
                      {badge.day}
                    </Text>
                    <Text style={[styles.dateMonth, { color: tokens.warningTintText }]}>
                      {badge.month}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.rowBetween}>
                      <View
                        style={[
                          styles.miniPill,
                          {
                            backgroundColor: e.isRsvpedByMe
                              ? tokens.successTintBg
                              : tokens.blueTintBg,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: e.isRsvpedByMe ? tokens.successTintText : tokens.blueTintText,
                            fontSize: 10,
                            fontWeight: "700",
                          }}
                        >
                          {e.isRsvpedByMe ? "In Schedule" : e.status}
                        </Text>
                      </View>
                      <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
                        {e.startTime || e.startDate}
                      </Text>
                    </View>
                    <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary, marginTop: 4 }]}>
                      {e.title}
                    </Text>
                    <Text numberOfLines={1} style={[styles.cardSub, { color: tokens.textSecondary }]}>
                      {e.venueName || "School Campus"} • {e.organizerName || e.categoryName}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={tokens.primary} />
                </Pressable>
              );
            })
          : null}

        {/* Empty State */}
        {!loading && visibleCount === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
              <Search size={22} color={tokens.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
              {t("commHub.emptyTitle", "No matching items")}
            </Text>
            <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
              {t("commHub.emptyBody", "Try a different search keyword or reset your filters.")}
            </Text>
            <Pressable
              onPress={() => {
                setSearchQuery("");
                setMsgFilter("All");
              }}
            >
              <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.smallPillBtn}>
                <Text style={styles.smallPillBtnText}>
                  {t("commHub.clearFilters", "Clear Filters")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {/* Publish Circular Modal */}
      <Modal visible={circularModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("commHub.publishCircular", "Publish Circular")}
              </Text>
              <Pressable onPress={() => setCircularModalOpen(false)}>
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: 10 }}>
              <TextInput
                value={circNumber}
                onChangeText={setCircNumber}
                placeholder="Circular No. (e.g. CIR/2027/041)"
                placeholderTextColor={tokens.textSecondary}
                style={[styles.input, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
              />
              <TextInput
                value={circTitle}
                onChangeText={setCircTitle}
                placeholder="Circular Title"
                placeholderTextColor={tokens.textSecondary}
                style={[styles.input, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
              />
              <TextInput
                value={circDept}
                onChangeText={setCircDept}
                placeholder="Department"
                placeholderTextColor={tokens.textSecondary}
                style={[styles.input, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
              />
              <TextInput
                value={circApplicable}
                onChangeText={setCircApplicable}
                placeholder="Applicable To"
                placeholderTextColor={tokens.textSecondary}
                style={[styles.input, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
              />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={circValidUntil}
                  onChangeText={setCircValidUntil}
                  placeholder="Valid Until (YYYY-MM-DD)"
                  placeholderTextColor={tokens.textSecondary}
                  style={[styles.input, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                />
                <TextInput
                  value={circPages}
                  onChangeText={setCircPages}
                  keyboardType="numeric"
                  placeholder="Pages"
                  placeholderTextColor={tokens.textSecondary}
                  style={[styles.input, { width: 76, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                />
              </View>
              <TextInput
                value={circBody}
                onChangeText={setCircBody}
                multiline
                numberOfLines={4}
                placeholder="Circular details & guidelines..."
                placeholderTextColor={tokens.textSecondary}
                style={[styles.textarea, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
              />
              <View
                style={[
                  styles.attachBox,
                  { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary },
                ]}
              >
                <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 12, flex: 1 }}>
                  {circAttachment
                    ? circAttachment.fileName
                    : Platform.OS === "web"
                      ? "Attach PDF/DOC (ImageKit / R2)"
                      : "PDF upload available on Web"}
                </Text>
                <Pressable
                  onPress={() =>
                    circAttachment ? setCircAttachment(null) : void handleAttach("circular")
                  }
                  style={[styles.chip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
                >
                  <Text style={{ color: tokens.primary, fontSize: 12, fontWeight: "600" }}>
                    {circAttachment ? "Remove" : "Upload"}
                  </Text>
                </Pressable>
              </View>
              <Pressable disabled={busy} onPress={() => void handleCreateCircular()}>
                <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>
                    {busy ? "Publishing..." : t("commHub.publishCircular", "Publish Circular")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </ScrollView>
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
  heroIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2 },
  storagePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  storagePillText: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
  hubContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 110, gap: 10 },
  bodyContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 110, gap: 12 },
  threadContent: { paddingHorizontal: 16, paddingVertical: 14, paddingBottom: 24, gap: 10 },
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
  statLabel: { fontSize: 11, fontWeight: "500", marginTop: 1 },
  tabBar: {
    flexDirection: "row",
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 3,
  },
  tabPillActive: {
    borderRadius: 999,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  tabPillIdle: {
    borderRadius: 999,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  tabTextActive: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  tabTextIdle: { fontSize: 11, fontWeight: "600" },
  searchActionRow: { flexDirection: "row", alignItems: "center", gap: 8 },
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
  squareBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  listCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  dateBox: {
    width: 44,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dateDay: { fontSize: 14, fontWeight: "800" },
  dateMonth: { fontSize: 10, fontWeight: "700" },
  dateBoxLg: {
    width: 56,
    height: 56,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  dateDayLg: { fontSize: 18, fontWeight: "800" },
  dateMonthLg: { fontSize: 11, fontWeight: "700" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { fontSize: 13, fontWeight: "700" },
  cardSub: { fontSize: 12 },
  sectionTitle: { fontSize: 13, fontWeight: "700" },
  detailTitle: { fontSize: 18, fontWeight: "800", lineHeight: 24 },
  bodyCopy: { fontSize: 14, lineHeight: 21 },
  pillBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  miniPill: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  metaCell: { width: "47%" },
  metaFull: { width: "100%", borderTopWidth: 1, paddingTop: 8 },
  metaLabel: { fontSize: 11, fontWeight: "600" },
  metaValue: { fontSize: 13, fontWeight: "700", marginTop: 2 },
  eventMetaCard: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 8 },
  eventMetaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  attRowCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnSm: {
    borderRadius: 12,
    paddingVertical: 10,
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
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  smallPillBtn: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  smallPillBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  fieldLabel: { fontSize: 12, fontWeight: "700" },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  textarea: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 88,
    textAlignVertical: "top",
  },
  attachBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  recipientRow: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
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
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 11 },
  dropdownText: { fontSize: 13, fontWeight: "600" },
  bubbleWrap: { maxWidth: "85%" },
  bubbleMineWrap: { alignSelf: "flex-end" },
  bubbleOtherWrap: { alignSelf: "flex-start" },
  bubbleMine: { borderRadius: 16, borderBottomRightRadius: 4, padding: 11, gap: 5 },
  bubbleMineText: { color: "#FFFFFF", fontSize: 13, lineHeight: 19 },
  bubbleMineTime: { color: "rgba(255,255,255,0.85)", fontSize: 10 },
  bubbleOther: {
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    padding: 11,
    gap: 4,
  },
  bubbleSender: { fontSize: 11, fontWeight: "700" },
  bubbleOtherText: { fontSize: 13, lineHeight: 19 },
  bubbleMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 2,
  },
  replyQuoteMine: {
    borderLeftWidth: 2,
    borderLeftColor: "rgba(255,255,255,0.7)",
    paddingLeft: 8,
    paddingVertical: 2,
  },
  replyQuoteMineText: { color: "rgba(255,255,255,0.88)", fontSize: 11 },
  replyQuoteOther: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  msgAttachmentMine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  msgAttachmentMineText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600", flex: 1 },
  msgAttachmentOther: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  composerFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  replyBanner: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  composerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  attachIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  composerInput: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  sendIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,15,35,0.55)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 12 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 16, fontWeight: "800" },
  participantRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
});
