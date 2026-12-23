import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  Calendar,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileText,
  Flag,
  Info,
  Layers,
  MapPin,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Trophy,
  User,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type CalendarEventAttachmentDTO,
  type CalendarEventCategoryFilter,
  type CalendarEventItemDTO,
  type CalendarEventStatusFilter,
  type CalendarEventViewTab,
  type CalendarEventsWorkspaceDTO,
} from "@scholonix/mobile-shared";

type ScreenMode =
  | { kind: "calendar" }
  | { kind: "list" }
  | { kind: "details"; eventId: string };

export interface UpsertCalendarEventPayload {
  id?: string | null;
  title: string;
  description: string;
  categoryName: string;
  status: "UPCOMING" | "ONGOING" | "COMPLETED";
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  isAllDay: boolean;
  venueName: string;
  organizerName: string;
  classScope: string;
  attachments: CalendarEventAttachmentDTO[];
}

export interface CalendarEventsPortalViewProps {
  mode: "light" | "dark";
  workspace: CalendarEventsWorkspaceDTO | null;
  loading?: boolean;
  refreshing?: boolean;
  errorText?: string | null;
  listFilters: {
    search: string;
    status: CalendarEventStatusFilter;
    category: CalendarEventCategoryFilter;
    page: number;
    pageSize: number;
  };
  onChangeListFilters: (patch: Partial<CalendarEventsPortalViewProps["listFilters"]>) => void;
  onBack: () => void;
  onRefresh: () => void;
  onSaveEvent: (payload: UpsertCalendarEventPayload) => Promise<void>;
  onUploadAttachment: () => Promise<CalendarEventAttachmentDTO | null>;
  onOpenAssetUrl: (url: string) => void;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAY_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const WEEKDAY_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const CAT_KEYS: Array<Exclude<CalendarEventCategoryFilter, "all">> = [
  "academic",
  "examination",
  "event",
  "holiday",
  "meeting",
];

const CAT_LABELS: Record<Exclude<CalendarEventCategoryFilter, "all">, string> = {
  academic: "Academic",
  examination: "Examination",
  event: "Event",
  holiday: "Holiday",
  meeting: "Meeting",
};

function isoDate(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function todayIso(): string {
  const n = new Date();
  return isoDate(n.getFullYear(), n.getMonth(), n.getDate());
}

export function CalendarEventsPortalView(props: CalendarEventsPortalViewProps) {
  const { mode, workspace, loading, refreshing, errorText, listFilters } = props;
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const canWrite = Boolean(workspace?.canWrite);

  const now = new Date();
  const [screen, setScreen] = useState<ScreenMode>({ kind: "calendar" });
  const [activeTab, setActiveTab] = useState<CalendarEventViewTab>("calendar");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [checkedCats, setCheckedCats] = useState<Set<Exclude<CalendarEventCategoryFilter, "all">>>(
    () => new Set(CAT_KEYS),
  );
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);

  // Create / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [catName, setCatName] = useState("Academic");
  const [evStatus, setEvStatus] = useState<"UPCOMING" | "ONGOING" | "COMPLETED">("UPCOMING");
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [isAllDay, setIsAllDay] = useState(false);
  const [venueName, setVenueName] = useState("");
  const [organizerName, setOrganizerName] = useState("");
  const [classScope, setClassScope] = useState("All Classes");
  const [draftAttachments, setDraftAttachments] = useState<CalendarEventAttachmentDTO[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const flash = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 3000);
  };

  const catColor = (cat: Exclude<CalendarEventCategoryFilter, "all">) => {
    switch (cat) {
      case "academic":
        return { bg: tokens.successTintBg, fg: tokens.successTintText, dot: tokens.success, Icon: Layers };
      case "examination":
        return { bg: tokens.blueTintBg, fg: tokens.blueTintText, dot: tokens.electricBlue, Icon: FileText };
      case "holiday":
        return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText, dot: "#EC4899", Icon: Sparkles };
      case "meeting":
        return { bg: tokens.lavenderBg, fg: tokens.primary, dot: tokens.primary, Icon: MessageSquare };
      default:
        return { bg: tokens.warningTintBg, fg: tokens.warningTintText, dot: tokens.warningTintText, Icon: Trophy };
    }
  };

  const allEvents = useMemo(() => workspace?.events ?? [], [workspace?.events]);
  const upcomingEvents = workspace?.upcomingEvents ?? [];
  const stats = workspace?.stats ?? { total: 0, upcoming: 0, ongoing: 0, completed: 0 };
  const pagination = workspace?.pagination ?? { page: 1, pageSize: 5, total: 0, totalPages: 1 };

  const activeCategories = useMemo(() => {
    if (activeTab === "events") {
      return new Set((["event", "meeting"] as const).filter((c) => checkedCats.has(c)));
    }
    if (activeTab === "academic") {
      return new Set((["academic", "examination"] as const).filter((c) => checkedCats.has(c)));
    }
    if (activeTab === "holiday") {
      return new Set((["holiday"] as const).filter((c) => checkedCats.has(c)));
    }
    return checkedCats;
  }, [activeTab, checkedCats]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const cells: Array<{ day: number; inMonth: boolean; iso: string | null }> = [];
    for (let i = firstDay - 1; i >= 0; i--) {
      cells.push({ day: prevMonthDays - i, inMonth: false, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, inMonth: true, iso: isoDate(year, month, d) });
    }
    const target = Math.ceil(cells.length / 7) * 7;
    for (let i = 1; cells.length < target; i++) {
      cells.push({ day: i, inMonth: false, iso: null });
    }
    return cells;
  }, [year, month]);

  const selectedDateEvents = useMemo(
    () =>
      allEvents.filter(
        (ev) =>
          ev.startDate <= selectedDate &&
          ev.endDate >= selectedDate &&
          activeCategories.has(ev.categoryKey),
      ),
    [allEvents, selectedDate, activeCategories],
  );

  const selectedDateHeading = useMemo(() => {
    const [y, m, d] = selectedDate.split("-").map(Number);
    if (!y || !m || !d) return `Events on ${selectedDate}`;
    const dt = new Date(y, m - 1, d);
    return `Events on ${WEEKDAY_FULL[dt.getDay()]}, ${d} ${MONTH_NAMES[m - 1]} ${y}`;
  }, [selectedDate]);

  const activeDetail: CalendarEventItemDTO | null =
    screen.kind === "details"
      ? allEvents.find((e) => e.id === screen.eventId) ??
        (workspace?.allFilteredEvents ?? []).find((e) => e.id === screen.eventId) ??
        null
      : null;

  const openCreateModal = () => {
    setEditingId(null);
    setTitle("");
    setDesc("");
    setCatName("Academic");
    setEvStatus("UPCOMING");
    setStartDate(selectedDate);
    setEndDate(selectedDate);
    setStartTime("09:00");
    setEndTime("11:00");
    setIsAllDay(false);
    setVenueName("");
    setOrganizerName("");
    setClassScope("All Classes");
    setDraftAttachments([]);
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (ev: CalendarEventItemDTO) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDesc(ev.description);
    setCatName(ev.categoryLabel);
    setEvStatus(
      ev.statusKey === "ongoing"
        ? "ONGOING"
        : ev.statusKey === "completed"
          ? "COMPLETED"
          : "UPCOMING",
    );
    setStartDate(ev.startDate);
    setEndDate(ev.endDate);
    setStartTime(ev.startTime || "09:00");
    setEndTime(ev.endTime || "11:00");
    setIsAllDay(ev.isAllDay);
    setVenueName(ev.venueName);
    setOrganizerName(ev.organizerName);
    setClassScope(ev.classScope);
    setDraftAttachments(ev.attachments);
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSave = async () => {
    setFormError(null);
    if (title.trim().length < 2) return setFormError("Please enter an event title.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return setFormError("Use YYYY-MM-DD format for Start and End dates.");
    }
    if (endDate < startDate) {
      return setFormError("End Date cannot be earlier than Start Date.");
    }
    setSaving(true);
    try {
      await props.onSaveEvent({
        id: editingId,
        title: title.trim(),
        description: desc.trim(),
        categoryName: catName,
        status: evStatus,
        startDate,
        endDate,
        startTime: isAllDay ? null : startTime || null,
        endTime: isAllDay ? null : endTime || null,
        isAllDay,
        venueName: venueName.trim(),
        organizerName: organizerName.trim(),
        classScope: classScope.trim() || "All Classes",
        attachments: draftAttachments,
      });
      setEditorOpen(false);
      flash(true, editingId ? "Event updated successfully." : "Event created successfully.");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save event.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async () => {
    setUploading(true);
    setFormError(null);
    try {
      const asset = await props.onUploadAttachment();
      if (asset) {
        setDraftAttachments((prev) => [asset, ...prev].slice(0, 5));
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Attachment upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const renderHero = (
    heading: string,
    sub: string,
    rightAction?: React.ReactNode,
    onBackOverride?: () => void,
  ) => (
    <LinearGradient
      colors={["#080B63", "#1535D9", "#6815F5"]}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={styles.hero}
    >
      <View style={styles.heroRow}>
        <View style={styles.heroIconBox}>
          <CalendarDays size={22} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={styles.heroTitle}>
            {heading}
          </Text>
          <Text numberOfLines={1} style={styles.heroSub}>
            {sub}
          </Text>
        </View>
        {rightAction}
        {onBackOverride ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onBackOverride}
            style={styles.heroBtn}
          >
            <X size={20} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
    </LinearGradient>
  );

  // =========================================================================
  // SCREEN 3: EVENT DETAILS
  // =========================================================================
  if (screen.kind === "details" && activeDetail) {
    const cv = catColor(activeDetail.categoryKey);
    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHero(
          t("calendarEvents.detailsTitle", "Event Details"),
          t("calendarEvents.detailsSub", "Schedule, venue and participant information"),
          canWrite ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit event"
              onPress={() => openEditModal(activeDetail)}
              style={styles.heroBtn}
            >
              <Edit3 size={18} color="#FFFFFF" />
            </Pressable>
          ) : undefined,
          () => setScreen({ kind: "calendar" }),
        )}

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {toast ? (
            <View
              style={[
                styles.banner,
                { backgroundColor: toast.ok ? tokens.successTintBg : tokens.pinkTintBg },
              ]}
            >
              <Text
                style={{
                  color: toast.ok ? tokens.successTintText : tokens.pinkTintText,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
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
              <View style={[styles.pillBadge, { backgroundColor: cv.bg, flexDirection: "row", alignItems: "center", gap: 5 }]}>
                <View style={[styles.dot, { backgroundColor: cv.dot }]} />
                <Text style={{ color: cv.fg, fontSize: 11.5, fontWeight: "700" }}>
                  {activeDetail.categoryLabel}
                </Text>
              </View>
              <View style={[styles.pillBadge, { backgroundColor: tokens.lavenderBg }]}>
                <Text style={{ color: tokens.primary, fontSize: 11.5, fontWeight: "700" }}>
                  {activeDetail.statusLabel}
                </Text>
              </View>
            </View>
            <Text style={[styles.detailTitle, { color: tokens.textPrimary }]}>
              {activeDetail.title}
            </Text>
            <Text style={{ fontSize: 13.5, lineHeight: 20, color: tokens.textSecondary }}>
              {activeDetail.description}
            </Text>
          </View>

          {/* 2x2 Schedule & Venue Grid */}
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.grid2}>
              <View style={styles.metaCell}>
                <View style={[styles.metaIcon, { backgroundColor: tokens.lavenderBg }]}>
                  <Calendar size={17} color={tokens.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Date</Text>
                  <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                    {activeDetail.dateLabel}
                  </Text>
                </View>
              </View>
              <View style={styles.metaCell}>
                <View style={[styles.metaIcon, { backgroundColor: tokens.blueTintBg }]}>
                  <Clock size={17} color={tokens.blueTintText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Time</Text>
                  <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                    {activeDetail.timeLabel}
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.grid2}>
              <View style={styles.metaCell}>
                <View style={[styles.metaIcon, { backgroundColor: tokens.warningTintBg }]}>
                  <MapPin size={17} color={tokens.warningTintText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Venue</Text>
                  <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                    {activeDetail.venueName}
                  </Text>
                </View>
              </View>
              <View style={styles.metaCell}>
                <View style={[styles.metaIcon, { backgroundColor: tokens.successTintBg }]}>
                  <User size={17} color={tokens.successTintText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Organizer</Text>
                  <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                    {activeDetail.organizerName}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Target Audience */}
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Target Audience</Text>
            <View style={styles.grid2}>
              <View
                style={[
                  styles.audienceBox,
                  { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Target Classes</Text>
                <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                  {activeDetail.classScope}
                </Text>
              </View>
              <View
                style={[
                  styles.audienceBox,
                  { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>Sections</Text>
                <Text style={[styles.metaValue, { color: tokens.textPrimary }]}>
                  {activeDetail.sectionsLabel}
                </Text>
              </View>
            </View>
          </View>

          {/* Attachments */}
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Attachments</Text>
            {activeDetail.attachments.length === 0 ? (
              <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                No attachments attached to this event.
              </Text>
            ) : (
              activeDetail.attachments.map((att) => (
                <Pressable
                  key={att.id}
                  onPress={() => props.onOpenAssetUrl(att.previewUrl || att.downloadUrl)}
                  style={[
                    styles.attRow,
                    { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.metaIcon, { backgroundColor: tokens.pinkTintBg }]}>
                    <FileText size={16} color={tokens.pinkTintText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.metaValue, { color: tokens.textPrimary }]}>
                      {att.fileName}
                    </Text>
                    <Text style={[styles.metaLabel, { color: tokens.textSecondary }]}>
                      {att.sizeKb} KB • {att.storageProvider.toUpperCase()}
                    </Text>
                  </View>
                  <Eye size={18} color={tokens.primary} />
                </Pressable>
              ))
            )}
          </View>

          {!canWrite ? (
            <View
              style={[
                styles.infoBox,
                { backgroundColor: tokens.blueTintBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Info size={16} color={tokens.blueTintText} />
              <Text style={{ flex: 1, fontSize: 12, color: tokens.blueTintText }}>
                {t(
                  "calendarEvents.readOnlyHint",
                  "School calendar events are read-only for students, parents, and drivers.",
                )}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        {renderEditorModal()}
      </View>
    );
  }

  // =========================================================================
  // SCREEN 2: ALL EVENTS (Search, Filter Chips, Pagination)
  // =========================================================================
  if (screen.kind === "list") {
    const startIdx = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
    const endIdx = Math.min(pagination.page * pagination.pageSize, pagination.total);

    return (
      <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
        {renderHero(
          t("calendarEvents.allEventsTitle", "All Events"),
          t("calendarEvents.allEventsSub", "Search and filter school calendar events"),
          canWrite ? (
            <Pressable accessibilityLabel="Add event" onPress={openCreateModal} style={styles.heroBtn}>
              <Plus size={20} color="#FFFFFF" />
            </Pressable>
          ) : undefined,
          () => setScreen({ kind: "calendar" }),
        )}

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, padding: 12, gap: 10 },
            ]}
          >
            <View
              style={[
                styles.searchWrap,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Search size={16} color={tokens.textSecondary} />
              <TextInput
                value={listFilters.search}
                onChangeText={(txt) => props.onChangeListFilters({ search: txt, page: 1 })}
                placeholder="Search title, category, or organizer..."
                placeholderTextColor={tokens.textSecondary}
                style={[styles.searchInput, { color: tokens.textPrimary }]}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
              {(["all", "upcoming", "ongoing", "completed"] as const).map((st) => {
                const active = listFilters.status === st;
                return (
                  <Pressable
                    key={st}
                    onPress={() => props.onChangeListFilters({ status: st, page: 1 })}
                  >
                    {active ? (
                      <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.chipActive}>
                        <Text style={styles.chipActiveText}>
                          {st === "all" ? "All Status" : st.charAt(0).toUpperCase() + st.slice(1)}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View
                        style={[
                          styles.chipIdle,
                          { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <Text style={{ color: tokens.textPrimary, fontSize: 11.5, fontWeight: "600" }}>
                          {st === "all" ? "All Status" : st.charAt(0).toUpperCase() + st.slice(1)}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
              {(["all", ...CAT_KEYS] as const).map((cat) => {
                const active = listFilters.category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => props.onChangeListFilters({ category: cat, page: 1 })}
                    style={[
                      styles.chipIdle,
                      active
                        ? { backgroundColor: tokens.lavenderBg, borderColor: tokens.primary }
                        : { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? tokens.primary : tokens.textPrimary,
                        fontSize: 11.5,
                        fontWeight: "600",
                      }}
                    >
                      {cat === "all" ? "All Categories" : CAT_LABELS[cat]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {(workspace?.allFilteredEvents ?? []).length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Calendar size={22} color={tokens.primary} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                No Results Found
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                Try another search term or adjust your filters.
              </Text>
            </View>
          ) : (
            (workspace?.allFilteredEvents ?? []).map((ev) => {
              const cv = catColor(ev.categoryKey);
              const CatIcon = cv.Icon;
              return (
                <Pressable
                  key={ev.id}
                  onPress={() => setScreen({ kind: "details", eventId: ev.id })}
                  style={[
                    styles.eventCard,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.eventIconBox, { backgroundColor: cv.bg }]}>
                    <CatIcon size={18} color={cv.fg} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.rowBetween}>
                      <Text numberOfLines={1} style={[styles.eventTitle, { color: tokens.textPrimary, flex: 1 }]}>
                        {ev.title}
                      </Text>
                      <View style={[styles.pillBadge, { backgroundColor: cv.bg }]}>
                        <Text style={{ color: cv.fg, fontSize: 10.5, fontWeight: "700" }}>
                          {ev.categoryLabel}
                        </Text>
                      </View>
                    </View>
                    <Text numberOfLines={1} style={{ fontSize: 11.5, color: tokens.textSecondary, marginTop: 2 }}>
                      {ev.dateLabel} • {ev.timeLabel}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={tokens.textSecondary} />
                </Pressable>
              );
            })
          )}

          {pagination.total > 0 ? (
            <View style={styles.paginationRow}>
              <Text style={{ color: tokens.textSecondary, fontSize: 11.5 }}>
                Showing {startIdx} – {endIdx} of {pagination.total} events
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Pressable
                  disabled={pagination.page <= 1}
                  onPress={() =>
                    props.onChangeListFilters({ page: Math.max(1, pagination.page - 1) })
                  }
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
                <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.pageBtnActive}>
                  <Text style={{ color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" }}>
                    {pagination.page}
                  </Text>
                </LinearGradient>
                <Pressable
                  disabled={pagination.page >= pagination.totalPages}
                  onPress={() =>
                    props.onChangeListFilters({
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
                  <ChevronRight size={14} color={tokens.textPrimary} />
                </Pressable>
              </View>
            </View>
          ) : null}
        </ScrollView>

        {renderEditorModal()}
      </View>
    );
  }

  // =========================================================================
  // CREATE / EDIT MODAL RENDERER
  // =========================================================================
  function renderEditorModal() {
    if (!canWrite) return null;
    return (
      <Modal visible={editorOpen} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          <View
            style={[
              styles.sheetCard,
              {
                backgroundColor: tokens.surfaceCard,
                borderColor: tokens.surfaceBorder,
                maxHeight: "88%",
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {editingId
                  ? t("calendarEvents.editEvent", "Edit Event")
                  : t("calendarEvents.createEvent", "Add Event")}
              </Text>
              <Pressable onPress={() => setEditorOpen(false)}>
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 10, paddingTop: 6 }}>
              {formError ? (
                <View style={[styles.banner, { backgroundColor: tokens.pinkTintBg }]}>
                  <Text style={{ color: tokens.pinkTintText, fontSize: 12, fontWeight: "600" }}>
                    {formError}
                  </Text>
                </View>
              ) : null}

              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Event title *"
                placeholderTextColor={tokens.textSecondary}
                style={[styles.input, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
              />

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
                {CAT_KEYS.map((ck) => {
                  const lbl = CAT_LABELS[ck];
                  const active = catName === lbl;
                  return (
                    <Pressable
                      key={ck}
                      onPress={() => setCatName(lbl)}
                      style={[
                        styles.chipIdle,
                        active
                          ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
                          : { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <Text style={{ color: active ? "#FFFFFF" : tokens.textPrimary, fontSize: 11.5, fontWeight: "600" }}>
                        {lbl}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.grid2}>
                <TextInput
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="Start YYYY-MM-DD"
                  placeholderTextColor={tokens.textSecondary}
                  style={[styles.input, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                />
                <TextInput
                  value={endDate}
                  onChangeText={setEndDate}
                  placeholder="End YYYY-MM-DD"
                  placeholderTextColor={tokens.textSecondary}
                  style={[styles.input, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                />
              </View>

              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}>
                  All Day Event
                </Text>
                <Switch value={isAllDay} onValueChange={setIsAllDay} />
              </View>

              {!isAllDay ? (
                <View style={styles.grid2}>
                  <TextInput
                    value={startTime}
                    onChangeText={setStartTime}
                    placeholder="Start HH:MM"
                    placeholderTextColor={tokens.textSecondary}
                    style={[styles.input, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                  />
                  <TextInput
                    value={endTime}
                    onChangeText={setEndTime}
                    placeholder="End HH:MM"
                    placeholderTextColor={tokens.textSecondary}
                    style={[styles.input, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                  />
                </View>
              ) : null}

              <View style={styles.grid2}>
                <TextInput
                  value={venueName}
                  onChangeText={setVenueName}
                  placeholder="Venue"
                  placeholderTextColor={tokens.textSecondary}
                  style={[styles.input, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                />
                <TextInput
                  value={organizerName}
                  onChangeText={setOrganizerName}
                  placeholder="Organizer"
                  placeholderTextColor={tokens.textSecondary}
                  style={[styles.input, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                />
              </View>

              <TextInput
                value={classScope}
                onChangeText={setClassScope}
                placeholder="Target Classes (e.g. Class IX – XII)"
                placeholderTextColor={tokens.textSecondary}
                style={[styles.input, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
              />

              <TextInput
                value={desc}
                onChangeText={setDesc}
                placeholder="Event description..."
                placeholderTextColor={tokens.textSecondary}
                multiline
                style={[styles.input, { minHeight: 72, textAlignVertical: "top", backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
              />

              <Pressable
                disabled={uploading}
                onPress={() => void handleUpload()}
                style={[styles.attachBtn, { backgroundColor: tokens.lavenderBg }]}
              >
                {uploading ? (
                  <ActivityIndicator size="small" color={tokens.primary} />
                ) : (
                  <Paperclip size={15} color={tokens.primary} />
                )}
                <Text style={{ color: tokens.primary, fontSize: 12.5, fontWeight: "700" }}>
                  Attach File (PDF / DOC / Image)
                </Text>
              </Pressable>

              {draftAttachments.map((a) => (
                <Text key={a.storageKey} numberOfLines={1} style={{ fontSize: 11.5, color: tokens.textSecondary }}>
                  • {a.fileName} ({a.sizeKb} KB)
                </Text>
              ))}

              <Pressable disabled={saving} onPress={() => void handleSave()}>
                <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtn}>
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {editingId ? "Update Event" : "Publish Event"}
                    </Text>
                  )}
                </LinearGradient>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  // =========================================================================
  // SCREEN 1: CALENDAR & EVENTS MAIN HUB
  // =========================================================================
  return (
    <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
      {renderHero(
        t("calendarEvents.title", "Calendar & Events"),
        t("calendarEvents.subtitle", "View academic calendar, events and important dates"),
        canWrite ? (
          <Pressable accessibilityLabel="Add event" onPress={openCreateModal} style={styles.heroBtn}>
            <Plus size={20} color="#FFFFFF" />
          </Pressable>
        ) : undefined,
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={props.onRefresh}
            tintColor={tokens.primary}
            colors={[tokens.primary]}
          />
        }
      >
        {toast ? (
          <View
            style={[
              styles.banner,
              { backgroundColor: toast.ok ? tokens.successTintBg : tokens.pinkTintBg },
            ]}
          >
            <Text style={{ color: toast.ok ? tokens.successTintText : tokens.pinkTintText, fontSize: 12, fontWeight: "600" }}>
              {toast.text}
            </Text>
          </View>
        ) : null}

        {errorText ? (
          <View style={[styles.banner, { backgroundColor: tokens.pinkTintBg }]}>
            <Text style={{ color: tokens.pinkTintText, fontSize: 12, fontWeight: "600" }}>
              {errorText}
            </Text>
          </View>
        ) : null}

        {/* 4 Summary Stat Cards */}
        <View style={styles.statsGrid}>
          {[
            { label: t("calendarEvents.total", "Total Events"), val: stats.total, status: "all" as const, bg: tokens.lavenderBg, fg: tokens.primary, Icon: Calendar },
            { label: t("calendarEvents.upcoming", "Upcoming"), val: stats.upcoming, status: "upcoming" as const, bg: tokens.successTintBg, fg: tokens.successTintText, Icon: CheckCircle2 },
            { label: t("calendarEvents.ongoing", "Ongoing"), val: stats.ongoing, status: "ongoing" as const, bg: tokens.warningTintBg, fg: tokens.warningTintText, Icon: Clock },
            { label: t("calendarEvents.completed", "Completed"), val: stats.completed, status: "completed" as const, bg: tokens.pinkTintBg, fg: tokens.pinkTintText, Icon: CalendarCheck },
          ].map((s) => {
            const StatIcon = s.Icon;
            return (
              <Pressable
                key={s.label}
                onPress={() => {
                  props.onChangeListFilters({ status: s.status, page: 1 });
                  setScreen({ kind: "list" });
                }}
                style={[
                  styles.statCard,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.statIcon, { backgroundColor: s.bg }]}>
                  <StatIcon size={16} color={s.fg} />
                </View>
                <Text style={[styles.statVal, { color: tokens.textPrimary }]}>{s.val}</Text>
                <Text numberOfLines={1} style={[styles.statLabel, { color: tokens.textSecondary }]}>
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* 4 Horizontal Navigation Pill Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
          {(
            [
              { key: "calendar", label: "Calendar", Icon: Calendar },
              { key: "events", label: "Events", Icon: Trophy },
              { key: "academic", label: "Academic", Icon: Layers },
              { key: "holiday", label: "Holiday", Icon: Sparkles },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            const TabIcon = tab.Icon;
            return (
              <Pressable key={tab.key} onPress={() => setActiveTab(tab.key)}>
                {active ? (
                  <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.tabActive}>
                    <TabIcon size={14} color="#FFFFFF" />
                    <Text style={styles.tabActiveText}>{tab.label}</Text>
                  </LinearGradient>
                ) : (
                  <View
                    style={[
                      styles.tabIdle,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <TabIcon size={14} color={tokens.primary} />
                    <Text style={{ color: tokens.textPrimary, fontSize: 12, fontWeight: "600" }}>
                      {tab.label}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Monthly Calendar + Category Checkbox Filter Panel */}
        <View style={{ flexDirection: "row", gap: 8, alignItems: "stretch" }}>
          <View
            style={[
              styles.calendarCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.rowBetween, { borderBottomWidth: 1, borderBottomColor: tokens.surfaceBorder, paddingBottom: 6 }]}>
              <Pressable
                accessibilityLabel="Previous month"
                onPress={() => {
                  if (month === 0) {
                    setMonth(11);
                    setYear((y) => y - 1);
                  } else setMonth((m) => m - 1);
                }}
                style={[styles.calNavBtn, { backgroundColor: tokens.lavenderBg }]}
              >
                <ChevronLeft size={15} color={tokens.textPrimary} />
              </Pressable>
              <Pressable onPress={() => setMonthPickerOpen(true)}>
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                  {MONTH_NAMES[month]?.slice(0, 3)} {year}
                </Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Next month"
                onPress={() => {
                  if (month === 11) {
                    setMonth(0);
                    setYear((y) => y + 1);
                  } else setMonth((m) => m + 1);
                }}
                style={[styles.calNavBtn, { backgroundColor: tokens.lavenderBg }]}
              >
                <ChevronRight size={15} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.calWeekRow}>
              {WEEKDAY_SHORT.map((w) => (
                <Text key={w} style={[styles.calWeekText, { color: tokens.textSecondary }]}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {calendarCells.map((cell, idx) => {
                if (!cell.inMonth || !cell.iso) {
                  return (
                    <View key={`m-${idx}`} style={styles.calCell}>
                      <Text style={{ fontSize: 10.5, color: tokens.textSecondary, opacity: 0.45 }}>
                        {cell.day}
                      </Text>
                    </View>
                  );
                }
                const selected = cell.iso === selectedDate;
                const dayEvents = allEvents.filter(
                  (e) => e.startDate <= cell.iso! && e.endDate >= cell.iso! && activeCategories.has(e.categoryKey),
                );
                return (
                  <Pressable
                    key={cell.iso}
                    onPress={() => setSelectedDate(cell.iso!)}
                    style={[
                      styles.calCell,
                      selected && { backgroundColor: tokens.primary, borderRadius: 8 },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: selected ? "800" : "600",
                        color: selected ? "#FFFFFF" : tokens.textPrimary,
                      }}
                    >
                      {cell.day}
                    </Text>
                    <View style={styles.calDots}>
                      {dayEvents.slice(0, 3).map((ev) => (
                        <View
                          key={ev.id}
                          style={[
                            styles.calDot,
                            { backgroundColor: selected ? "#FFFFFF" : catColor(ev.categoryKey).dot },
                          ]}
                        />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Category Filter Checkbox Panel */}
          <View
            style={[
              styles.filterPanel,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Pressable
              onPress={() => {
                if (checkedCats.size === CAT_KEYS.length) setCheckedCats(new Set());
                else setCheckedCats(new Set(CAT_KEYS));
              }}
              style={styles.checkRow}
            >
              <View
                style={[
                  styles.checkbox,
                  checkedCats.size === CAT_KEYS.length
                    ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
                    : { borderColor: tokens.surfaceBorder },
                ]}
              >
                {checkedCats.size === CAT_KEYS.length ? <Check size={10} color="#FFFFFF" /> : null}
              </View>
              <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "700", color: tokens.textPrimary }}>
                All Events
              </Text>
            </Pressable>

            {CAT_KEYS.map((ck) => {
              const checked = checkedCats.has(ck);
              const cv = catColor(ck);
              return (
                <Pressable
                  key={ck}
                  onPress={() => {
                    setCheckedCats((prev) => {
                      const next = new Set(prev);
                      if (next.has(ck)) next.delete(ck);
                      else next.add(ck);
                      return next;
                    });
                  }}
                  style={styles.checkRow}
                >
                  <View
                    style={[
                      styles.checkbox,
                      checked
                        ? { backgroundColor: cv.dot, borderColor: cv.dot }
                        : { borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    {checked ? <Check size={10} color="#FFFFFF" /> : null}
                  </View>
                  <View style={[styles.dot, { backgroundColor: cv.dot }]} />
                  <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "600", color: tokens.textPrimary }}>
                    {CAT_LABELS[ck]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Selected Date Events */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary, flex: 1 }]}>
              {selectedDateHeading}
            </Text>
            <View style={[styles.pillBadge, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "700" }}>
                {selectedDateEvents.length} {selectedDateEvents.length === 1 ? "Event" : "Events"}
              </Text>
            </View>
          </View>

          {loading && !workspace ? (
            <ActivityIndicator color={tokens.primary} style={{ marginVertical: 14 }} />
          ) : selectedDateEvents.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Calendar size={20} color={tokens.primary} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                {t("calendarEvents.noEvents", "No Events Scheduled")}
              </Text>
              <Text style={{ fontSize: 11.5, color: tokens.textSecondary }}>
                {t("calendarEvents.noEventsBody", "There are no events scheduled for this date.")}
              </Text>
            </View>
          ) : (
            selectedDateEvents.map((ev) => {
              const cv = catColor(ev.categoryKey);
              const CatIcon = cv.Icon;
              return (
                <Pressable
                  key={ev.id}
                  onPress={() => setScreen({ kind: "details", eventId: ev.id })}
                  style={[
                    styles.eventCard,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.eventIconBox, { backgroundColor: cv.bg }]}>
                    <CatIcon size={18} color={cv.fg} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.rowBetween}>
                      <Text numberOfLines={1} style={[styles.eventTitle, { color: tokens.textPrimary, flex: 1 }]}>
                        {ev.title}
                      </Text>
                      <View style={[styles.pillBadge, { backgroundColor: cv.bg }]}>
                        <Text style={{ color: cv.fg, fontSize: 10, fontWeight: "700" }}>
                          {ev.categoryLabel}
                        </Text>
                      </View>
                    </View>
                    <Text numberOfLines={1} style={{ fontSize: 11.5, color: tokens.textSecondary, marginTop: 2 }}>
                      {ev.dateLabel} | {ev.timeLabel}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={tokens.textSecondary} />
                </Pressable>
              );
            })
          )}
        </View>

        {/* Upcoming Events Horizontal Carousel */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Upcoming Events</Text>
            <Pressable onPress={() => setScreen({ kind: "list" })}>
              <Text style={{ color: tokens.primary, fontSize: 12.5, fontWeight: "700" }}>
                {t("calendarEvents.viewAll", "View All")}
              </Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
            {upcomingEvents.map((ev) => {
              const cv = catColor(ev.categoryKey);
              return (
                <Pressable
                  key={ev.id}
                  onPress={() => setScreen({ kind: "details", eventId: ev.id })}
                  style={[
                    styles.upcomingCard,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.eventIconBox, { backgroundColor: cv.bg }]}>
                    <Flag size={16} color={cv.fg} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.eventTitle, { color: tokens.textPrimary }]}>
                      {ev.title}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 11, color: tokens.textSecondary }}>
                      {ev.dateLabel}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </ScrollView>

      {/* Month Quick Jump Modal */}
      <Modal visible={monthPickerOpen} transparent animationType="fade">
        <Pressable style={styles.backdrop} onPress={() => setMonthPickerOpen(false)}>
          <View
            style={[
              styles.monthModalCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary, marginBottom: 6 }]}>
              Select Month ({year})
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {MONTH_NAMES.map((mn, idx) => (
                <Pressable
                  key={mn}
                  onPress={() => {
                    setMonth(idx);
                    setMonthPickerOpen(false);
                  }}
                  style={[
                    styles.chipIdle,
                    idx === month
                      ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
                      : { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ color: idx === month ? "#FFFFFF" : tokens.textPrimary, fontSize: 11.5, fontWeight: "600" }}>
                    {mn.slice(0, 3)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>

      {renderEditorModal()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: {
    paddingTop: Platform.OS === "ios" ? 54 : 18,
    paddingBottom: 20,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    zIndex: 1,
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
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
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.92)", fontSize: 12, marginTop: 2 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 112,
    gap: 12,
  },
  banner: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statsGrid: { flexDirection: "row", gap: 6 },
  statCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 3,
  },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  statVal: { fontSize: 15, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "600", textAlign: "center" },
  tabActive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabActiveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabIdle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  calendarCard: {
    flex: 1.45,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  calNavBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  calWeekRow: { flexDirection: "row" },
  calWeekText: { flex: 1, textAlign: "center", fontSize: 10.5, fontWeight: "700" },
  calGrid: { flexDirection: "row", flexWrap: "wrap" },
  calCell: {
    width: "14.2857%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  calDots: { flexDirection: "row", gap: 2, height: 5, marginTop: 1 },
  calDot: { width: 4, height: 4, borderRadius: 2 },
  filterPanel: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    justifyContent: "space-between",
    gap: 6,
  },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  checkbox: {
    width: 15,
    height: 15,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  detailTitle: { fontSize: 18, fontWeight: "800" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  grid2: { flexDirection: "row", gap: 10 },
  metaCell: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  metaIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  metaLabel: { fontSize: 11, fontWeight: "500" },
  metaValue: { fontSize: 12.5, fontWeight: "700" },
  audienceBox: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  pillBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  eventCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  eventIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  eventTitle: { fontSize: 13.5, fontWeight: "700" },
  upcomingCard: {
    width: 172,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 5,
  },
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
  chipActive: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipActiveText: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" },
  chipIdle: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  pageBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageBtnActive: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  attRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(23,23,46,0.45)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  attachBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "700" },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(23,23,46,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  monthModalCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
});
