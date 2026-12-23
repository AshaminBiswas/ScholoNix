import React, { useMemo, useState } from "react";
import {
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
import {
  Archive,
  BookOpen,
  Calendar,
  Check,
  Download,
  Edit3,
  Eye,
  FileText,
  Filter,
  MoreHorizontal,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type StudentNoteDTO,
  type StudentNoteFormat,
  type StudentNoteShareScope,
  type StudentNoteStatus,
  type StudentNotesWorkspaceResponse,
} from "@scholonix/mobile-shared";

export type StudentNotesTab = "my" | "shared" | "assigned" | "archived";

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

const FORMAT_OPTIONS: StudentNoteFormat[] = ["PDF", "DOC", "PPT", "TXT"];
const STATUS_OPTIONS: Array<Exclude<StudentNoteStatus, "ARCHIVED">> = [
  "PUBLISHED",
  "ASSIGNED",
  "DRAFT",
];

function statusLabel(s: StudentNoteStatus): string {
  if (s === "PUBLISHED") return "Published";
  if (s === "ASSIGNED") return "Assigned";
  if (s === "ARCHIVED") return "Archived";
  return "Draft";
}

export interface SaveStudentNotePayload {
  id?: string | null;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  title: string;
  chapter: string;
  format: StudentNoteFormat;
  status: Exclude<StudentNoteStatus, "ARCHIVED">;
  pageCount: number;
  dueDate?: string | null;
  parentsEnabled: boolean;
  asset?: {
    storageProvider: "imagekit" | "r2" | "local" | "memory";
    storageKey: string;
    fileId: string | null;
    fileUrl: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  } | null;
}

export interface TeacherStudentNotesViewProps {
  mode: "light" | "dark";
  workspace: StudentNotesWorkspaceResponse | undefined;
  activeTab: StudentNotesTab;
  onChangeTab: (tab: StudentNotesTab) => void;
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    format: "ALL" | StudentNoteFormat;
    status: "ALL" | Exclude<StudentNoteStatus, "ARCHIVED">;
    search: string;
  };
  onChangeFilters: (patch: Partial<TeacherStudentNotesViewProps["filters"]>) => void;
  saving?: boolean;
  uploading?: boolean;
  onSaveNote: (payload: SaveStudentNotePayload) => Promise<void>;
  onShareNote: (payload: {
    noteId: string;
    shareScope: StudentNoteShareScope;
    parentsEnabled: boolean;
  }) => Promise<void>;
  onArchiveNote: (noteId: string) => Promise<void>;
  onRestoreNote: (noteId: string) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onUploadFile?: () => Promise<SaveStudentNotePayload["asset"]>;
  onOpenAsset: (url: string) => void;
}

export function TeacherStudentNotesView({
  mode,
  workspace,
  activeTab,
  onChangeTab,
  filters,
  onChangeFilters,
  saving = false,
  uploading = false,
  onSaveNote,
  onShareNote,
  onArchiveNote,
  onRestoreNote,
  onDeleteNote,
  onUploadFile,
  onOpenAsset,
}: TeacherStudentNotesViewProps) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<StudentNoteDTO | null>(null);
  const [title, setTitle] = useState("");
  const [chapter, setChapter] = useState("Chapter 1");
  const [format, setFormat] = useState<StudentNoteFormat>("PDF");
  const [status, setStatus] = useState<Exclude<StudentNoteStatus, "ARCHIVED">>("PUBLISHED");
  const [pageCount, setPageCount] = useState("8");
  const [dueDate, setDueDate] = useState("");
  const [parentsEnabled, setParentsEnabled] = useState(true);
  const [uploadedAsset, setUploadedAsset] = useState<SaveStudentNotePayload["asset"]>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [actionNote, setActionNote] = useState<StudentNoteDTO | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const stats = workspace?.stats ?? {
    totalNotes: 0,
    publishedCount: 0,
    assignedCount: 0,
    totalDownloads: 0,
  };
  const myNotes = workspace?.myNotes ?? [];
  const sharedNotes = workspace?.sharedNotes ?? [];
  const assignedNotes = workspace?.assignedNotes ?? [];
  const archivedNotes = workspace?.archivedNotes ?? [];
  const filterOptions = workspace?.filterOptions ?? {
    academicYears: ["2026-2027", "2025-2026"],
    classes: [],
    subjects: [],
  };

  const cardBg = { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder };

  const formatStyle = (f: StudentNoteFormat) => {
    if (f === "PDF") return { bg: tokens.pinkTintBg, text: tokens.pinkTintText };
    if (f === "DOC") return { bg: tokens.blueTintBg, text: tokens.blueTintText };
    if (f === "PPT") return { bg: tokens.warningTintBg, text: tokens.warningTintText };
    return { bg: tokens.lavenderBg, text: tokens.primary };
  };

  const statusBadgeStyle = (s: StudentNoteStatus) => {
    if (s === "PUBLISHED") return { bg: tokens.successTintBg, text: tokens.successTintText };
    if (s === "ASSIGNED") return { bg: tokens.warningTintBg, text: tokens.warningTintText };
    return { bg: tokens.blueTintBg, text: tokens.blueTintText };
  };

  const currentClassLabel = useMemo(() => {
    if (filters.className === "ALL") return "All Classes";
    const found = filterOptions.classes.find(
      (c) => c.className === filters.className && c.sectionName === filters.sectionName,
    );
    return found?.label ?? `${filters.className} – ${filters.sectionName}`;
  }, [filterOptions.classes, filters.className, filters.sectionName]);

  const handleCycleFilter = (kind: "year" | "class" | "subject") => {
    if (kind === "year") {
      const list = filterOptions.academicYears;
      if (list.length <= 1) return;
      const idx = list.indexOf(filters.academicYear);
      onChangeFilters({ academicYear: list[(idx + 1) % list.length] ?? list[0]! });
      return;
    }
    if (kind === "class") {
      const list = [
        { className: "ALL", sectionName: "ALL", label: "All Classes" },
        ...filterOptions.classes,
      ];
      if (list.length <= 1) return;
      const idx = list.findIndex(
        (c) => c.className === filters.className && c.sectionName === filters.sectionName,
      );
      const next = list[(idx + 1) % list.length] ?? list[0]!;
      onChangeFilters({ className: next.className, sectionName: next.sectionName });
      return;
    }
    const list = ["ALL", ...filterOptions.subjects];
    if (list.length <= 1) return;
    const idx = list.indexOf(filters.subjectName);
    onChangeFilters({ subjectName: list[(idx + 1) % list.length] ?? "ALL" });
  };

  const openAddModal = () => {
    setEditingNote(null);
    setTitle("");
    setChapter("Chapter 1");
    setFormat("PDF");
    setStatus("PUBLISHED");
    setPageCount("8");
    setDueDate("");
    setParentsEnabled(true);
    setUploadedAsset(null);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (note: StudentNoteDTO) => {
    setEditingNote(note);
    setTitle(note.title);
    setChapter(note.chapter);
    setFormat(note.format);
    setStatus(note.status === "ARCHIVED" ? "PUBLISHED" : note.status);
    setPageCount(String(note.pageCount));
    setDueDate(note.dueDate ?? "");
    setParentsEnabled(note.parentsEnabled);
    setUploadedAsset(null);
    setFormError(null);
    setActionNote(null);
    setFormOpen(true);
  };

  const handleSubmitForm = async () => {
    if (title.trim().length < 2) {
      setFormError("Enter a note title.");
      return;
    }
    const firstClass = filterOptions.classes[0];
    const targetClass =
      editingNote?.className ??
      (filters.className !== "ALL" ? filters.className : firstClass?.className || "Class 10");
    const targetSection =
      editingNote?.sectionName ??
      (filters.sectionName !== "ALL" ? filters.sectionName : firstClass?.sectionName || "A");
    const targetSubject =
      editingNote?.subjectName ??
      (filters.subjectName !== "ALL"
        ? filters.subjectName
        : filterOptions.subjects[0] || "Mathematics");

    setFormError(null);
    await onSaveNote({
      id: editingNote?.id ?? null,
      academicYear: editingNote?.academicYear ?? (filters.academicYear || "2026-2027"),
      className: targetClass,
      sectionName: targetSection,
      subjectName: targetSubject,
      title: title.trim(),
      chapter: chapter.trim() || "General",
      format,
      status,
      pageCount: Math.max(1, Number(pageCount) || 1),
      dueDate: dueDate.trim() || null,
      parentsEnabled,
      asset: uploadedAsset,
    });
    setFormOpen(false);
  };

  const tabs: Array<{ key: StudentNotesTab; label: string }> = [
    { key: "my", label: "My Notes" },
    { key: "shared", label: "Shared" },
    { key: "assigned", label: "Assigned" },
    { key: "archived", label: "Archived" },
  ];

  return (
    <View style={{ gap: 12 }}>
      {/* Filters */}
      <View style={[styles.filterCard, cardBg]}>
        <Pressable
          onPress={() => handleCycleFilter("year")}
          style={[styles.filterChip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
        >
          <Text numberOfLines={1} style={[styles.filterText, { color: tokens.textPrimary }]}>
            {filters.academicYear || "2026-2027"}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => handleCycleFilter("class")}
          style={[styles.filterChip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
        >
          <Text numberOfLines={1} style={[styles.filterText, { color: tokens.textPrimary }]}>
            {currentClassLabel}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => handleCycleFilter("subject")}
          style={[styles.filterChip, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
        >
          <Text numberOfLines={1} style={[styles.filterText, { color: tokens.textPrimary }]}>
            {filters.subjectName === "ALL" ? "All Subjects" : filters.subjectName}
          </Text>
        </Pressable>
      </View>

      {/* 4 Pill Tabs */}
      <View style={[styles.tabBar, cardBg]}>
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChangeTab(tab.key)}
              style={{ flex: 1 }}
            >
              {active ? (
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.tabPill}
                >
                  <Text numberOfLines={1} style={[styles.tabText, { color: "#FFFFFF" }]}>
                    {tab.label}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={styles.tabPill}>
                  <Text numberOfLines={1} style={[styles.tabText, { color: tokens.textSecondary }]}>
                    {tab.label}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* TAB 1: MY NOTES */}
      {activeTab === "my" ? (
        <View style={{ gap: 10 }}>
          <View style={styles.statsRow}>
            {[
              { label: "Total\nNotes", val: stats.totalNotes, bg: tokens.lavenderBg, icon: <FileText size={16} color={tokens.primary} /> },
              { label: "Published", val: stats.publishedCount, bg: tokens.successTintBg, icon: <BookOpen size={16} color={tokens.successTintText} /> },
              { label: "Assigned", val: stats.assignedCount, bg: tokens.warningTintBg, icon: <Users size={16} color={tokens.warningTintText} /> },
              { label: "Total\nDownloads", val: stats.totalDownloads, bg: tokens.blueTintBg, icon: <Download size={16} color={tokens.blueTintText} /> },
            ].map((item) => (
              <View key={item.label} style={[styles.statCard, cardBg]}>
                <View style={[styles.statIconWrap, { backgroundColor: item.bg }]}>{item.icon}</View>
                <Text style={[styles.statVal, { color: tokens.textPrimary }]}>{item.val}</Text>
                <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>{item.label}</Text>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={[styles.searchBox, cardBg, { flex: 1 }]}>
              <Search size={15} color={tokens.textSecondary} />
              <TextInput
                value={filters.search}
                onChangeText={(text) => onChangeFilters({ search: text })}
                placeholder="Search notes by title or topic..."
                placeholderTextColor={tokens.textSecondary}
                style={[styles.searchInput, { color: tokens.textPrimary }, webNoOutline]}
              />
            </View>
            <Pressable
              accessibilityLabel="Toggle filters"
              onPress={() => setFilterDrawerOpen((v) => !v)}
              style={[
                styles.iconPill,
                cardBg,
                filterDrawerOpen ? { borderColor: tokens.primary } : null,
              ]}
            >
              <Filter size={16} color={tokens.primary} />
            </Pressable>
            <Pressable onPress={openAddModal}>
              <LinearGradient
                colors={ACTIVE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.addBtn}
              >
                <Plus size={15} color="#FFFFFF" />
                <Text style={styles.addBtnText}>Add Notes</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {filterDrawerOpen ? (
            <View style={[styles.drawerCard, cardBg]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: "center" }}>
                <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Type:</Text>
                {(["ALL", ...FORMAT_OPTIONS] as const).map((fmt) => {
                  const active = filters.format === fmt;
                  return (
                    <Pressable
                      key={fmt}
                      onPress={() => onChangeFilters({ format: fmt })}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.surfaceCard,
                          borderColor: active ? tokens.primary : tokens.surfaceBorder,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {fmt === "ALL" ? "All" : fmt}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: "center" }}>
                <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>Status:</Text>
                {(["ALL", ...STATUS_OPTIONS] as const).map((st) => {
                  const active = filters.status === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => onChangeFilters({ status: st })}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.surfaceCard,
                          borderColor: active ? tokens.primary : tokens.surfaceBorder,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {st === "ALL" ? "All" : statusLabel(st)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {myNotes.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                No notes match the current search or filters. Tap Add Notes to upload study notes.
              </Text>
            </View>
          ) : (
            myNotes.map((n) => {
              const fmt = formatStyle(n.format);
              const badge = statusBadgeStyle(n.status);
              return (
                <View key={n.id} style={[styles.noteCard, cardBg]}>
                  <View style={[styles.fmtTile, { backgroundColor: fmt.bg }]}>
                    <Text style={{ fontSize: 11, fontWeight: "800", color: fmt.text }}>{n.format}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <View style={styles.rowBetween}>
                      <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary, flex: 1 }]}>
                        {n.title}
                      </Text>
                      <View style={[styles.badgePill, { backgroundColor: badge.bg }]}>
                        <Text style={{ fontSize: 10, fontWeight: "700", color: badge.text }}>
                          {statusLabel(n.status)}
                        </Text>
                      </View>
                    </View>
                    <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                      {n.chapter} • {n.subjectName}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                      <Calendar size={11} color={tokens.textSecondary} />
                      <Text style={{ fontSize: 10.5, color: tokens.textSecondary }}>
                        {n.createdAt.slice(0, 10)} • {n.sizeLabel} • {n.downloadCount} Downloads
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    accessibilityLabel={`More options for ${n.title}`}
                    onPress={() => {
                      setActionFeedback(null);
                      setActionNote(n);
                    }}
                    style={[styles.circleBtn, { backgroundColor: tokens.surfaceCard }]}
                  >
                    <MoreHorizontal size={17} color={tokens.textSecondary} />
                  </Pressable>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 2: SHARED */}
      {activeTab === "shared" ? (
        <View style={{ gap: 8 }}>
          {sharedNotes.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                No shared notes yet. Publish or share a note from My Notes.
              </Text>
            </View>
          ) : (
            sharedNotes.map((n) => {
              const fmt = formatStyle(n.format);
              const badgeBg =
                n.shareScope === "CLASSES"
                  ? tokens.blueTintBg
                  : n.shareScope === "SELECTED"
                    ? tokens.lavenderBg
                    : tokens.successTintBg;
              const badgeText =
                n.shareScope === "CLASSES"
                  ? tokens.blueTintText
                  : n.shareScope === "SELECTED"
                    ? tokens.primary
                    : tokens.successTintText;
              return (
                <View key={n.id} style={[styles.noteCard, cardBg]}>
                  <View style={[styles.fmtTile, { backgroundColor: fmt.bg }]}>
                    <Text style={{ fontSize: 11, fontWeight: "800", color: fmt.text }}>{n.format}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      {n.title}
                    </Text>
                    <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                      {n.className} – {n.sectionName} • {n.parentsEnabled ? "Parents Enabled" : "Students Only"} • {n.viewCount} Views
                    </Text>
                  </View>
                  <View style={[styles.badgePill, { backgroundColor: badgeBg }]}>
                    <Text style={{ fontSize: 10.5, fontWeight: "700", color: badgeText }}>
                      {n.shareLabel}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 3: ASSIGNED */}
      {activeTab === "assigned" ? (
        <View style={{ gap: 8 }}>
          {assignedNotes.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                No assigned notes yet. Set status to Assigned when creating a note to track read progress.
              </Text>
            </View>
          ) : (
            assignedNotes.map((n) => {
              const fmt = formatStyle(n.format);
              const readPct =
                n.totalStudents > 0
                  ? Math.min(100, Math.round((n.readCount / n.totalStudents) * 100))
                  : 0;
              return (
                <View key={n.id} style={[styles.assignedCard, cardBg]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                      <View style={[styles.fmtTile, { backgroundColor: fmt.bg }]}>
                        <Text style={{ fontSize: 11, fontWeight: "800", color: fmt.text }}>{n.format}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          {n.title}
                        </Text>
                        <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                          {n.dueDate ? `Due: ${n.dueDate} • ` : ""}{n.readCount}/{n.totalStudents} Read
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.badgePill, { backgroundColor: tokens.warningTintBg }]}>
                      <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.warningTintText }}>
                        Assigned
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: tokens.lavenderBg }]}>
                    <LinearGradient
                      colors={["#6815F5", "#1535D9"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{ height: "100%", borderRadius: 999, width: `${readPct}%` }}
                    />
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 4: ARCHIVED */}
      {activeTab === "archived" ? (
        <View style={{ gap: 8 }}>
          {archivedNotes.length === 0 ? (
            <View style={[styles.emptyCard, cardBg]}>
              <Text style={[styles.emptySub, { color: tokens.textSecondary }]}>
                No archived notes.
              </Text>
            </View>
          ) : (
            archivedNotes.map((n) => {
              const fmt = formatStyle(n.format);
              return (
                <View key={n.id} style={[styles.noteCard, cardBg]}>
                  <View style={[styles.fmtTile, { backgroundColor: fmt.bg }]}>
                    <Text style={{ fontSize: 11, fontWeight: "800", color: fmt.text }}>{n.format}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      {n.title}
                    </Text>
                    <Text numberOfLines={1} style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                      Archived on {(n.archivedAt || n.updatedAt).slice(0, 10)} • {n.sizeLabel}
                    </Text>
                  </View>
                  <Pressable
                    disabled={saving}
                    onPress={() => void onRestoreNote(n.id)}
                    style={[
                      styles.restoreBtn,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.primary },
                    ]}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                      Restore
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {/* ADD / EDIT NOTE MODAL */}
      <Modal
        visible={formOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFormOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, cardBg]}>
            <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {editingNote ? "Edit Student Note" : "Add Student Notes"}
              </Text>
              <Pressable
                accessibilityLabel="Close modal"
                onPress={() => setFormOpen(false)}
                style={[styles.circleBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <X size={16} color={tokens.textSecondary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 430 }} contentContainerStyle={{ gap: 10, paddingTop: 10 }}>
              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>Note Title</Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g., Linear Equations – Summary"
                  placeholderTextColor={tokens.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                    webNoOutline,
                  ]}
                />
              </View>

              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>Chapter / Topic</Text>
                  <TextInput
                    value={chapter}
                    onChangeText={setChapter}
                    style={[
                      styles.input,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                      webNoOutline,
                    ]}
                  />
                </View>
                <View style={{ width: 90 }}>
                  <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>
                    {format === "PPT" ? "Slides" : "Pages"}
                  </Text>
                  <TextInput
                    value={pageCount}
                    onChangeText={(t) => setPageCount(t.replace(/[^0-9]/g, ""))}
                    keyboardType="numeric"
                    style={[
                      styles.input,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                      webNoOutline,
                    ]}
                  />
                </View>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>File Format</Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {FORMAT_OPTIONS.map((f) => {
                    const active = format === f;
                    return (
                      <Pressable
                        key={f}
                        onPress={() => setFormat(f)}
                        style={[
                          styles.chip,
                          {
                            flex: 1,
                            alignItems: "center",
                            backgroundColor: active ? tokens.lavenderBg : tokens.surfaceCard,
                            borderColor: active ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "700", color: active ? tokens.primary : tokens.textPrimary }}>
                          {f}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>Publish Status</Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {STATUS_OPTIONS.map((s) => {
                    const active = status === s;
                    return (
                      <Pressable
                        key={s}
                        onPress={() => setStatus(s)}
                        style={[
                          styles.chip,
                          {
                            flex: 1,
                            alignItems: "center",
                            backgroundColor: active ? tokens.lavenderBg : tokens.surfaceCard,
                            borderColor: active ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: "700", color: active ? tokens.primary : tokens.textPrimary }}>
                          {statusLabel(s)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {status === "ASSIGNED" ? (
                <View>
                  <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>
                    Due Date (YYYY-MM-DD)
                  </Text>
                  <TextInput
                    value={dueDate}
                    onChangeText={setDueDate}
                    placeholder="2027-03-20"
                    placeholderTextColor={tokens.textSecondary}
                    style={[
                      styles.input,
                      { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, color: tokens.textPrimary },
                      webNoOutline,
                    ]}
                  />
                </View>
              ) : null}

              {onUploadFile ? (
                <Pressable
                  disabled={uploading}
                  onPress={async () => {
                    const res = await onUploadFile();
                    if (res) setUploadedAsset(res);
                  }}
                  style={[
                    styles.uploadBtn,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Upload size={15} color={tokens.primary} />
                  <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.textPrimary, flex: 1 }}>
                    {uploading
                      ? "Uploading..."
                      : uploadedAsset
                        ? uploadedAsset.fileName
                        : "Attach PDF, DOC, PPT, TXT (ImageKit / R2)"}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => setParentsEnabled((v) => !v)}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 }}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      backgroundColor: parentsEnabled ? tokens.primary : "transparent",
                      borderColor: parentsEnabled ? tokens.primary : tokens.surfaceBorder,
                    },
                  ]}
                >
                  {parentsEnabled ? <Check size={12} color="#FFFFFF" /> : null}
                </View>
                <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}>
                  Visible to Parents on Campus App
                </Text>
              </Pressable>

              {formError ? (
                <Text style={{ fontSize: 12, color: tokens.pinkTintText, fontWeight: "600" }}>
                  {formError}
                </Text>
              ) : null}
            </ScrollView>

            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <Pressable
                onPress={() => setFormOpen(false)}
                style={[styles.cancelBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textSecondary }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable disabled={saving} onPress={() => void handleSubmitForm()}>
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.submitBtn}
                >
                  <Text style={styles.addBtnText}>{saving ? "Saving..." : "Save Note"}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* THREE-DOT ACTION SHEET MODAL */}
      <Modal
        visible={Boolean(actionNote)}
        transparent
        animationType="slide"
        onRequestClose={() => setActionNote(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, cardBg]}>
            <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
              <Text numberOfLines={1} style={[styles.sectionTitle, { color: tokens.textPrimary, flex: 1 }]}>
                {actionNote?.title}
              </Text>
              <Pressable
                accessibilityLabel="Close actions"
                onPress={() => setActionNote(null)}
                style={[styles.circleBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <X size={16} color={tokens.textSecondary} />
              </Pressable>
            </View>
            {actionNote ? (
              <View style={styles.actionGrid}>
                <Pressable
                  onPress={() => {
                    if (actionNote.fileUrl) {
                      onOpenAsset(actionNote.fileUrl);
                    }
                    setActionFeedback(`Previewing "${actionNote.title}" (${actionNote.sizeLabel}).`);
                  }}
                  style={[styles.actBtn, { backgroundColor: tokens.surfaceCard }]}
                >
                  <Eye size={16} color={tokens.primary} />
                  <Text style={[styles.actText, { color: tokens.textPrimary }]}>View</Text>
                </Pressable>
                <Pressable
                  onPress={() => openEditModal(actionNote)}
                  style={[styles.actBtn, { backgroundColor: tokens.surfaceCard }]}
                >
                  <Edit3 size={16} color={tokens.primary} />
                  <Text style={[styles.actText, { color: tokens.textPrimary }]}>Edit</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await onShareNote({
                      noteId: actionNote.id,
                      shareScope: "CLASSES",
                      parentsEnabled: true,
                    });
                    setActionFeedback(`Shared "${actionNote.title}" with classes & parents.`);
                  }}
                  style={[styles.actBtn, { backgroundColor: tokens.surfaceCard }]}
                >
                  <Share2 size={16} color={tokens.blueTintText} />
                  <Text style={[styles.actText, { color: tokens.textPrimary }]}>Share</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (actionNote.downloadUrl) {
                      onOpenAsset(actionNote.downloadUrl);
                    }
                    setActionFeedback(`Download started for "${actionNote.title}".`);
                  }}
                  style={[styles.actBtn, { backgroundColor: tokens.surfaceCard }]}
                >
                  <Download size={16} color={tokens.successTintText} />
                  <Text style={[styles.actText, { color: tokens.textPrimary }]}>Download</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await onArchiveNote(actionNote.id);
                    setActionNote(null);
                  }}
                  style={[styles.actBtn, { backgroundColor: tokens.surfaceCard }]}
                >
                  <Archive size={16} color={tokens.warningTintText} />
                  <Text style={[styles.actText, { color: tokens.textPrimary }]}>Archive</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await onDeleteNote(actionNote.id);
                    setActionNote(null);
                  }}
                  style={[styles.actBtn, { backgroundColor: tokens.pinkTintBg }]}
                >
                  <Trash2 size={16} color={tokens.pinkTintText} />
                  <Text style={[styles.actText, { color: tokens.pinkTintText }]}>Delete</Text>
                </Pressable>
              </View>
            ) : null}
            {actionFeedback ? (
              <View style={[styles.banner, { backgroundColor: tokens.successTintBg, marginTop: 10 }]}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.successTintText }}>
                  {actionFeedback}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  filterCard: { flexDirection: "row", gap: 6, borderRadius: 16, borderWidth: 1, padding: 6 },
  filterChip: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  filterText: { fontSize: 12, fontWeight: "700" },
  tabBar: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, borderWidth: 1, padding: 4 },
  tabPill: { borderRadius: 999, paddingVertical: 7, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  tabText: { fontSize: 11, fontWeight: "700" },
  statsRow: { flexDirection: "row", gap: 6 },
  statCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 4,
  },
  statIconWrap: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  statVal: { fontSize: 16, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "600", textAlign: "center", lineHeight: 13 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, fontSize: 12.5, fontWeight: "500", paddingVertical: 0 },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  addBtnText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  drawerCard: { borderRadius: 14, borderWidth: 1, padding: 10, gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 5 },
  noteCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  assignedCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 9,
  },
  fmtTile: { width: 40, height: 44, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  cardTitle: { fontSize: 13, fontWeight: "700" },
  cardMeta: { fontSize: 11.5, fontWeight: "500" },
  badgePill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2.5 },
  circleBtn: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  barTrack: { height: 6, borderRadius: 999, overflow: "hidden" },
  restoreBtn: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 18, alignItems: "center" },
  emptySub: { fontSize: 12, textAlign: "center" },
  sectionTitle: { fontSize: 14.5, fontWeight: "800" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "flex-end",
    padding: 16,
  },
  modalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    maxWidth: 460,
    width: "100%",
    alignSelf: "center",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fieldLabel: { fontSize: 11.5, fontWeight: "600", marginBottom: 4 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, fontWeight: "500" },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  checkbox: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  cancelBtn: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  submitBtn: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 9 },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  actBtn: {
    width: "48.5%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  actText: { fontSize: 12.5, fontWeight: "700" },
  banner: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
});
