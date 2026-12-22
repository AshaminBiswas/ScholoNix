import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, Rect } from "react-native-svg";
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Folder,
  FolderOpen,
  Grid,
  List,
  Maximize2,
  School,
  Search,
  Share2,
  Trash2,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type PortalStudyResourceItem,
  type ResolvedThemeMode,
  type StudyResourceAttachmentItem,
  type StudyResourceShareMode,
  type StudyResourceStorageInfo,
  type StudyResourceVisibility,
} from "@scholonix/mobile-shared";

export type StudyMaterialTab = "my" | "shared" | "classwise";
export type StudyMaterialFileBadge = "PDF" | "PPT" | "DOC" | "MP4" | "ZIP" | "NOTE";
export type StudyMaterialSortKey = "date-desc" | "title-asc";
export type StudyMaterialStatusFilter = "all" | StudyResourceVisibility;

export interface StudyMaterialClassOption {
  name: string;
  sections: string[];
}

export interface StudyMaterialDraftPayload {
  resourceId?: string;
  title: string;
  topic: string;
  description: string;
  resourceType: "PDF" | "NOTES" | "WORKSHEET" | "PRESENTATION" | "VIDEO" | "ARCHIVE";
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  noteContent: string;
  externalUrl: string;
  visibility: StudyResourceVisibility;
  shareMode: StudyResourceShareMode;
  availableFrom: string;
  expiresAt: string;
  allowDownload: boolean;
  allowView: boolean;
  attachments: StudyResourceAttachmentItem[];
}

export interface TeacherStudyMaterialViewProps {
  mode: ResolvedThemeMode;
  schoolName: string;
  viewerUserId?: string;
  canUpload?: boolean;
  canManageAll?: boolean;
  resources: PortalStudyResourceItem[];
  availableClasses: StudyMaterialClassOption[];
  availableSubjects: string[];
  storageInfo?: StudyResourceStorageInfo;
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onBack: () => void;
  onRefresh: () => void;
  onUploadFiles: (
    files: Array<{ name: string; type: string; size: number; webFile?: File; uri?: string }>,
    onProgress: (pct: number) => void,
  ) => Promise<StudyResourceAttachmentItem[]>;
  onSaveMaterial: (payload: StudyMaterialDraftPayload) => Promise<void>;
  onDeleteMaterial: (resourceId: string) => Promise<void>;
  onOpenSignedResource: (
    resource: PortalStudyResourceItem,
    opts?: { attachmentId?: string; disposition?: "inline" | "attachment" },
  ) => Promise<void>;
  onPickNativeFile?: () => Promise<{
    name: string;
    type: string;
    size: number;
    uri: string;
  } | null>;
}

const PAGE_SIZE = 5;

const RESOURCE_TYPE_OPTIONS: Array<{
  key: "PDF" | "PRESENTATION" | "NOTES" | "WORKSHEET" | "VIDEO" | "ARCHIVE";
  label: string;
}> = [
  { key: "PDF", label: "PDF" },
  { key: "PRESENTATION", label: "PPT" },
  { key: "NOTES", label: "DOC / Notes" },
  { key: "WORKSHEET", label: "Worksheet" },
  { key: "VIDEO", label: "MP4 Video" },
  { key: "ARCHIVE", label: "ZIP Pack" },
];

const ACADEMIC_YEARS = ["2026 – 2027", "2025 – 2026", "2027 – 2028"];

function resolveBadgeType(item: PortalStudyResourceItem): StudyMaterialFileBadge {
  const ext = (item.fileExtension || "").toLowerCase();
  if (ext === "pdf") return "PDF";
  if (ext === "ppt" || ext === "pptx") return "PPT";
  if (ext === "doc" || ext === "docx") return "DOC";
  if (ext === "mp4") return "MP4";
  if (ext === "zip") return "ZIP";

  const rt = (item.resourceType || "").toUpperCase();
  if (rt === "PDF") return "PDF";
  if (rt === "PRESENTATION") return "PPT";
  if (rt === "WORKSHEET") return "DOC";
  if (rt === "VIDEO") return "MP4";
  if (rt === "ARCHIVE") return "ZIP";
  return "NOTE";
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "Note / Link";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function getBadgePalette(badge: StudyMaterialFileBadge, isDark: boolean) {
  switch (badge) {
    case "PDF":
      return {
        bg: isDark ? "#4A1230" : "#FCE7F3",
        fg: isDark ? "#F9A8D4" : "#9D174D",
      };
    case "PPT":
      return {
        bg: isDark ? "#452A06" : "#FFF4E5",
        fg: isDark ? "#FCD34D" : "#92400E",
      };
    case "DOC":
    case "NOTE":
      return {
        bg: isDark ? "#13294B" : "#EBF3FF",
        fg: isDark ? "#93C5FD" : "#1E40AF",
      };
    case "MP4":
      return {
        bg: isDark ? "#2D1E52" : "#F1ECFF",
        fg: isDark ? "#C4B5FD" : "#7028E4",
      };
    case "ZIP":
      return {
        bg: isDark ? "#0A3A2B" : "#E6F9F2",
        fg: isDark ? "#6EE7B7" : "#065F46",
      };
  }
}

function getStatusPalette(status: StudyResourceVisibility, isDark: boolean) {
  if (status === "DRAFT") {
    return {
      label: "Draft",
      bg: isDark ? "#452A06" : "#FFF4E5",
      fg: isDark ? "#FCD34D" : "#92400E",
    };
  }
  if (status === "SCHEDULED") {
    return {
      label: "Scheduled",
      bg: isDark ? "#13294B" : "#EBF3FF",
      fg: isDark ? "#93C5FD" : "#1E40AF",
    };
  }
  return {
    label: "Published",
    bg: isDark ? "#0A3A2B" : "#E6F9F2",
    fg: isDark ? "#6EE7B7" : "#065F46",
  };
}

function CloudBooksIllustration() {
  return (
    <Svg width={86} height={70} viewBox="0 0 92 76" fill="none">
      <Path
        d="M26 48H68C74.6 48 80 42.6 80 36C80 30.1 75.7 25.2 70 24.2C67.9 15.5 60.1 9 50.8 9C40.1 9 31.3 17.5 31 28.1C24.8 29.1 20 34.5 20 41C20 44.9 22.7 48 26 48Z"
        fill="#EDE9FE"
      />
      <Path
        d="M50 37V22M50 22L44 28M50 22L56 28"
        stroke="#7028E4"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x={14} y={54} width={38} height={9} rx={4} fill="#EC4899" fillOpacity={0.9} />
      <Rect x={12} y={45} width={40} height={9} rx={4} fill="#2878F0" />
      <Rect x={57} y={37} width={24} height={30} rx={5} fill="#FFFFFF" />
      <Rect x={61} y={44} width={16} height={3} rx={1.5} fill="#A78BFA" />
      <Rect x={61} y={50} width={12} height={3} rx={1.5} fill="#CBD5E1" />
      <Rect x={61} y={56} width={14} height={3} rx={1.5} fill="#CBD5E1" />
    </Svg>
  );
}

type PendingUploadFile = {
  id: string;
  name: string;
  type: string;
  size: number;
  webFile?: File;
  uri?: string;
  uploaded?: StudyResourceAttachmentItem;
};

export function TeacherStudyMaterialView({
  mode,
  schoolName,
  viewerUserId,
  canUpload = true,
  canManageAll = false,
  resources,
  availableClasses,
  availableSubjects,
  storageInfo,
  loading = false,
  refreshing = false,
  errorMessage = null,
  onBack,
  onRefresh,
  onUploadFiles,
  onSaveMaterial,
  onDeleteMaterial,
  onOpenSignedResource,
  onPickNativeFile,
}: TeacherStudyMaterialViewProps) {
  const isDark = mode === "dark";
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const palette = useMemo(
    () => ({
      bg: isDark ? "#0D0F21" : "#F3F0FF",
      card: isDark ? "#171A33" : "#FFFFFF",
      surface: isDark ? "#1E2240" : "#F7F8FF",
      lavender: isDark ? "#281D4D" : "#F1ECFF",
      border: isDark ? "#2E335C" : "#E5E7F5",
      text: isDark ? "#F5F7FF" : "#17172E",
      muted: isDark ? "#A1A7C8" : "#686B85",
      primary: "#7028E4",
      electricBlue: "#2878F0",
      pinkBg: isDark ? "#4A1230" : "#FCE7F3",
      pinkFg: isDark ? "#F9A8D4" : "#EC4899",
      blueBg: isDark ? "#13294B" : "#EBF3FF",
      blueFg: isDark ? "#93C5FD" : "#1E40AF",
      successBg: isDark ? "#0A3A2B" : "#E6F9F2",
      successFg: isDark ? "#6EE7B7" : "#065F46",
    }),
    [isDark],
  );

  // Core navigation state
  const [activeTab, setActiveTab] = useState<StudyMaterialTab>("my");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sharedSearch, setSharedSearch] = useState<string>("");
  const [fileTypeFilter, setFileTypeFilter] = useState<"all" | StudyMaterialFileBadge>("all");
  const [statusFilter, setStatusFilter] = useState<StudyMaterialStatusFilter>("all");
  const [sortBy, setSortBy] = useState<StudyMaterialSortKey>("date-desc");
  const [page, setPage] = useState<number>(1);
  const [expandedClasses, setExpandedClasses] = useState<Record<string, boolean>>({});

  // Sheets & modals
  const [filterOpen, setFilterOpen] = useState(false);
  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [subjectPickerOpen, setSubjectPickerOpen] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<PortalStudyResourceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PortalStudyResourceItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [fullscreenPreview, setFullscreenPreview] = useState<PortalStudyResourceItem | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Upload / Edit Form State
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formTitle, setFormTitle] = useState("");
  const [formTopic, setFormTopic] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formAcademicYear, setFormAcademicYear] = useState("2026 – 2027");
  const [formResourceType, setFormResourceType] = useState<
    "PDF" | "NOTES" | "WORKSHEET" | "PRESENTATION" | "VIDEO" | "ARCHIVE"
  >("PDF");
  const [formClass, setFormClass] = useState(availableClasses[0]?.name || "Class IX");
  const [formSection, setFormSection] = useState(availableClasses[0]?.sections[0] || "A");
  const [formSubject, setFormSubject] = useState(availableSubjects[0] || "Mathematics");
  const [formNoteContent, setFormNoteContent] = useState("");
  const [formExternalUrl, setFormExternalUrl] = useState("");
  const [formShareMode, setFormShareMode] = useState<StudyResourceShareMode>("SPECIFIC_CLASS");
  const [formVisibility, setFormVisibility] = useState<StudyResourceVisibility>("PUBLISHED");
  const [formAvailableFrom, setFormAvailableFrom] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [formExpiresAt, setFormExpiresAt] = useState("");
  const [formAllowDownload, setFormAllowDownload] = useState(true);
  const [formAllowView, setFormAllowView] = useState(true);
  const [pendingFiles, setPendingFiles] = useState<PendingUploadFile[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2600);
  };

  const activeStorageLabel =
    storageInfo?.activeProvider === "r2"
      ? "Cloudflare R2"
      : storageInfo?.activeProvider === "imagekit"
        ? "ImageKit • R2 Ready"
        : "ImageKit / R2 Ready";

  const activeClassesList = useMemo(() => {
    const names = new Set<string>();
    for (const c of availableClasses) names.add(c.name);
    for (const r of resources) {
      if (r.className) names.add(r.className);
    }
    return Array.from(names).sort();
  }, [availableClasses, resources]);

  const activeSubjectsList = useMemo(() => {
    const names = new Set<string>();
    for (const s of availableSubjects) names.add(s);
    for (const r of resources) {
      if (r.subjectName) names.add(r.subjectName);
    }
    return Array.from(names).sort();
  }, [availableSubjects, resources]);

  const sectionOptionsForFormClass = useMemo(() => {
    const found = availableClasses.find((c) => c.name === formClass);
    const secs = found?.sections?.length ? found.sections : ["A", "B"];
    return [...secs, "ALL"];
  }, [availableClasses, formClass]);

  const isOwnerOrAdmin = (item: PortalStudyResourceItem) =>
    canManageAll || !viewerUserId || !item.uploadedByUserId || item.uploadedByUserId === viewerUserId;

  // Separate My Materials vs Shared with Me
  const myMaterials = useMemo(() => {
    return resources.filter((r) => {
      if (r.status === "ARCHIVED") return false;
      if (!viewerUserId) return true;
      return !r.uploadedByUserId || r.uploadedByUserId === viewerUserId;
    });
  }, [resources, viewerUserId]);

  const sharedMaterials = useMemo(() => {
    const q = sharedSearch.trim().toLowerCase();
    return resources.filter((r) => {
      if (r.status === "ARCHIVED") return false;
      const isShared = viewerUserId && r.uploadedByUserId && r.uploadedByUserId !== viewerUserId;
      if (!isShared) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.uploadedByName || "").toLowerCase().includes(q) ||
        (r.subjectName || "").toLowerCase().includes(q)
      );
    });
  }, [resources, sharedSearch, viewerUserId]);

  const filteredMyMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = myMaterials.filter((m) => {
      if (classFilter !== "all" && m.className !== classFilter) return false;
      if (subjectFilter !== "all" && m.subjectName !== subjectFilter) return false;
      if (fileTypeFilter !== "all" && resolveBadgeType(m) !== fileTypeFilter) return false;
      const vis: StudyResourceVisibility = m.visibility ?? "PUBLISHED";
      if (statusFilter !== "all" && vis !== statusFilter) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        (m.topic || "").toLowerCase().includes(q) ||
        (m.subjectName || "").toLowerCase().includes(q) ||
        (m.className || "").toLowerCase().includes(q)
      );
    });
    if (sortBy === "title-asc") {
      list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    } else {
      list = [...list].sort((a, b) => (b.uploadedAt || "").localeCompare(a.uploadedAt || ""));
    }
    return list;
  }, [myMaterials, classFilter, subjectFilter, fileTypeFilter, statusFilter, searchQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredMyMaterials.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedMyMaterials = filteredMyMaterials.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  // Class-Wise grouped accordions
  const classWiseGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        className: string;
        sectionName: string;
        subjectName: string;
        total: number;
        chapters: Array<{ title: string; count: number; latest: string }>;
      }
    >();

    for (const r of resources) {
      if (r.status === "ARCHIVED") continue;
      const sec = r.sectionName || "ALL";
      const cls = r.className || "General";
      const sub = r.subjectName || "General";
      const key = `${cls}::${sec}::${sub}`;
      const existing = map.get(key) ?? {
        key,
        className: cls,
        sectionName: sec,
        subjectName: sub,
        total: 0,
        chapters: [],
      };
      existing.total += 1;
      const topicTitle = r.topic?.trim() || r.folderName?.trim() || `${sub} Materials`;
      const ch = existing.chapters.find((c) => c.title === topicTitle);
      const badge = resolveBadgeType(r);
      if (ch) {
        ch.count += 1;
      } else {
        existing.chapters.push({
          title: topicTitle,
          count: 1,
          latest: `${r.title} (${badge})`,
        });
      }
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => a.className.localeCompare(b.className));
  }, [resources]);

  const openCreateForm = () => {
    setEditingId(undefined);
    setFormTitle("");
    setFormTopic("");
    setFormDesc("");
    setFormAcademicYear("2026 – 2027");
    setFormResourceType("PDF");
    setFormClass(classFilter !== "all" ? classFilter : availableClasses[0]?.name || "Class IX");
    setFormSection(availableClasses[0]?.sections[0] || "A");
    setFormSubject(subjectFilter !== "all" ? subjectFilter : availableSubjects[0] || "Mathematics");
    setFormNoteContent("");
    setFormExternalUrl("");
    setFormShareMode("SPECIFIC_CLASS");
    setFormVisibility("PUBLISHED");
    setFormAvailableFrom(new Date().toISOString().slice(0, 10));
    setFormExpiresAt("");
    setFormAllowDownload(true);
    setFormAllowView(true);
    setPendingFiles([]);
    setFormError(null);
    setUploadProgress(null);
    setFormOpen(true);
  };

  const openEditForm = (item: PortalStudyResourceItem) => {
    setEditingId(item.id);
    setFormTitle(item.title);
    setFormTopic(item.topic || "");
    setFormDesc(item.description || "");
    setFormAcademicYear(item.academicYear || "2026 – 2027");
    const rt = (item.resourceType || "PDF").toUpperCase();
    setFormResourceType(
      (["PDF", "NOTES", "WORKSHEET", "PRESENTATION", "VIDEO", "ARCHIVE"].includes(rt)
        ? rt
        : "PDF") as StudyMaterialDraftPayload["resourceType"],
    );
    setFormClass(item.className || availableClasses[0]?.name || "Class IX");
    setFormSection(item.sectionName || "A");
    setFormSubject(item.subjectName || availableSubjects[0] || "Mathematics");
    setFormNoteContent(item.noteContent || "");
    setFormExternalUrl(item.externalUrl || "");
    setFormShareMode(item.shareMode ?? "SPECIFIC_CLASS");
    setFormVisibility(item.visibility ?? "PUBLISHED");
    setFormAvailableFrom((item.availableFrom || new Date().toISOString()).slice(0, 10));
    setFormExpiresAt(item.expiresAt ? item.expiresAt.slice(0, 10) : "");
    setFormAllowDownload(item.allowDownload ?? true);
    setFormAllowView(item.allowView ?? true);

    const existingAtts: PendingUploadFile[] =
      item.attachments && item.attachments.length > 0
        ? item.attachments.map((att) => ({
            id: att.id,
            name: att.fileName,
            type: att.mimeType || "application/octet-stream",
            size: att.fileSizeBytes,
            uploaded: att,
          }))
        : item.fileName
          ? [
              {
                id: `${item.id}-primary`,
                name: item.fileName,
                type: item.mimeType || "application/octet-stream",
                size: item.fileSizeBytes || 0,
                uploaded: {
                  id: `${item.id}-primary`,
                  storageKey: item.storageKey ?? null,
                  storageProvider: item.storageProvider ?? null,
                  fileId: item.fileId ?? null,
                  fileName: item.fileName,
                  fileExtension: item.fileExtension ?? null,
                  mimeType: item.mimeType ?? null,
                  fileSizeBytes: item.fileSizeBytes || 0,
                  externalUrl: item.externalUrl ?? null,
                },
              },
            ]
          : [];
    setPendingFiles(existingAtts);
    setFormError(null);
    setUploadProgress(null);
    setSelectedDetail(null);
    setFormOpen(true);
  };

  const handlePickFiles = async () => {
    setFormError(null);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.accept = ".pdf,.ppt,.pptx,.doc,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,.mp4,.zip";
      input.onchange = () => {
        const picked = Array.from(input.files ?? []);
        if (picked.length === 0) return;
        const maxBytes = storageInfo?.maxFileSizeBytes ?? 100 * 1024 * 1024;
        for (const f of picked) {
          if (f.size > maxBytes) {
            setFormError(
              `${f.name} exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`,
            );
            return;
          }
        }
        setPendingFiles((prev) => [
          ...prev,
          ...picked.map((f) => ({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: f.name,
            type: f.type || "application/octet-stream",
            size: f.size,
            webFile: f,
          })),
        ]);
        showToast(`${picked.length} file(s) attached`);
      };
      input.click();
      return;
    }

    if (onPickNativeFile) {
      const nativeFile = await onPickNativeFile();
      if (nativeFile) {
        setPendingFiles((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            ...nativeFile,
          },
        ]);
        showToast("File attached");
      }
      return;
    }

    Alert.alert(
      "Attach Study Material",
      "Use the Notes field or paste a secure Drive/YouTube link below, or upload documents from ScholoNix Web.",
    );
  };

  const handleSubmitForm = async (targetVisibility: StudyResourceVisibility) => {
    setFormError(null);
    const cleanTitle = formTitle.trim();
    if (cleanTitle.length < 2) {
      setFormError("Material title must be at least 2 characters.");
      return;
    }
    if (!formSubject.trim()) {
      setFormError("Subject is required.");
      return;
    }
    if (formExpiresAt && formAvailableFrom && formExpiresAt < formAvailableFrom) {
      setFormError("Expiry date must be on or after the available-from date.");
      return;
    }
    if (
      pendingFiles.length === 0 &&
      !formNoteContent.trim() &&
      !formExternalUrl.trim()
    ) {
      setFormError("Attach at least one file, enter study notes, or add a document/video link.");
      return;
    }

    setSavingForm(true);
    try {
      const alreadyUploaded: StudyResourceAttachmentItem[] = pendingFiles
        .filter((f) => f.uploaded)
        .map((f) => f.uploaded!);
      const toUpload = pendingFiles.filter((f) => !f.uploaded);

      let newlyUploaded: StudyResourceAttachmentItem[] = [];
      if (toUpload.length > 0) {
        setUploadProgress(15);
        newlyUploaded = await onUploadFiles(toUpload, (pct) => setUploadProgress(pct));
        setUploadProgress(100);
      }

      const finalAttachments = [...alreadyUploaded, ...newlyUploaded];
      await onSaveMaterial({
        resourceId: editingId,
        title: cleanTitle,
        topic: formTopic.trim(),
        description: formDesc.trim(),
        resourceType: formResourceType,
        academicYear: formAcademicYear,
        className: formClass,
        sectionName: formSection,
        subjectName: formSubject.trim(),
        noteContent: formNoteContent.trim(),
        externalUrl: formExternalUrl.trim(),
        visibility: targetVisibility,
        shareMode: formShareMode,
        availableFrom: formAvailableFrom,
        expiresAt: formExpiresAt,
        allowDownload: formAllowDownload,
        allowView: formAllowView,
        attachments: finalAttachments,
      });

      setFormOpen(false);
      setUploadProgress(null);
      showToast(
        editingId
          ? "Study material updated"
          : targetVisibility === "DRAFT"
            ? "Saved as draft"
            : targetVisibility === "SCHEDULED"
              ? `Scheduled for ${formAvailableFrom}`
              : `Published to ${formClass} – ${formSection}`,
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save study material.");
      setUploadProgress(null);
    } finally {
      setSavingForm(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteMaterial(deleteTarget.id);
      if (selectedDetail?.id === deleteTarget.id) setSelectedDetail(null);
      setDeleteTarget(null);
      showToast("Study material deleted");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const headerTitle =
    activeTab === "shared"
      ? "Shared with Me"
      : activeTab === "classwise"
        ? "Class Wise Materials"
        : "Study Material";

  return (
    <SafeAreaView edges={["top"]} style={[styles.root, { backgroundColor: palette.bg }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 112 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.primary}
            colors={[palette.primary]}
          />
        }
      >
        {/* Gradient Header */}
        <LinearGradient
          colors={["#4920B8", "#7028E4", "#2878F0"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroBlob1} />
          <View style={styles.heroBlob2} />
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.heroTitleRow}>
                <Pressable
                  onPress={onBack}
                  accessibilityRole="button"
                  accessibilityLabel="Back to Teacher Tools"
                  style={styles.backBtn}
                >
                  <ArrowLeft size={18} color="#FFFFFF" />
                </Pressable>
                <Text style={styles.heroTitle} numberOfLines={1}>
                  {headerTitle}
                </Text>
              </View>
              <View style={styles.heroSubRow}>
                <Text style={styles.heroSub} numberOfLines={1}>
                  {schoolName}
                </Text>
                <View style={styles.storagePill}>
                  <Text style={styles.storagePillText}>{activeStorageLabel}</Text>
                </View>
              </View>
            </View>
            {activeTab === "shared" ? (
              <View style={styles.heroIconBox}>
                <Share2 size={28} color="#FFFFFF" />
              </View>
            ) : activeTab === "classwise" ? (
              <View style={styles.heroIconBox}>
                <School size={28} color="#FFFFFF" />
              </View>
            ) : (
              <CloudBooksIllustration />
            )}
          </View>
        </LinearGradient>

        <View style={styles.main}>
          {/* 3 Navigation Pill Tabs */}
          <View
            style={[
              styles.tabShell,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            {(
              [
                { key: "my", label: "My Materials" },
                { key: "shared", label: "Shared with Me" },
                { key: "classwise", label: "Class Wise" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => {
                    setActiveTab(tab.key);
                    setPage(1);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={styles.tabTouch}
                >
                  {active ? (
                    <LinearGradient
                      colors={["#7028E4", "#4920B8"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.tabActive}
                    >
                      <Text style={styles.tabTextActive} numberOfLines={1}>
                        {tab.label}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.tabInactive}>
                      <Text
                        style={[styles.tabTextInactive, { color: palette.text }]}
                        numberOfLines={1}
                      >
                        {tab.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          {errorMessage ? (
            <View
              style={[
                styles.errorBox,
                { backgroundColor: palette.pinkBg, borderColor: palette.pinkFg },
              ]}
            >
              <Text style={{ color: palette.pinkFg, fontSize: 12, fontWeight: "700" }}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {loading && resources.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <ActivityIndicator color={palette.primary} size="small" />
              <Text style={{ color: palette.muted, fontSize: 13 }}>Loading study materials...</Text>
            </View>
          ) : null}

          {/* TAB 1: MY MATERIALS */}
          {activeTab === "my" ? (
            <>
              {/* Class & Subject Selectors */}
              <View style={styles.filterGrid}>
                <Pressable
                  onPress={() => setClassPickerOpen(true)}
                  style={[
                    styles.selectCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <School size={18} color={palette.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.selectLabel, { color: palette.muted }]}>Class</Text>
                    <Text
                      style={[styles.selectValue, { color: palette.text }]}
                      numberOfLines={1}
                    >
                      {classFilter === "all" ? "All Classes" : classFilter}
                    </Text>
                  </View>
                  <ChevronDown size={16} color={palette.muted} />
                </Pressable>

                <Pressable
                  onPress={() => setSubjectPickerOpen(true)}
                  style={[
                    styles.selectCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <BookOpen size={18} color={palette.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.selectLabel, { color: palette.muted }]}>Subject</Text>
                    <Text
                      style={[styles.selectValue, { color: palette.text }]}
                      numberOfLines={1}
                    >
                      {subjectFilter === "all" ? "All Subjects" : subjectFilter}
                    </Text>
                  </View>
                  <ChevronDown size={16} color={palette.muted} />
                </Pressable>
              </View>

              {/* Search + Grid/List Toggle + Filter Button */}
              <View style={styles.searchRow}>
                <View
                  style={[
                    styles.searchBox,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Search size={16} color={palette.muted} />
                  <TextInput
                    value={searchQuery}
                    onChangeText={(txt) => {
                      setSearchQuery(txt);
                      setPage(1);
                    }}
                    placeholder="Search study material..."
                    placeholderTextColor={palette.muted}
                    style={[
                      styles.searchInput,
                      { color: palette.text },
                      Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                    ]}
                  />
                </View>

                <View
                  style={[
                    styles.viewToggleBox,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Pressable
                    onPress={() => setViewMode("grid")}
                    accessibilityLabel="Grid view"
                    style={[
                      styles.viewToggleBtn,
                      viewMode === "grid" ? { backgroundColor: palette.primary } : null,
                    ]}
                  >
                    <Grid size={16} color={viewMode === "grid" ? "#FFFFFF" : palette.muted} />
                  </Pressable>
                  <Pressable
                    onPress={() => setViewMode("list")}
                    accessibilityLabel="List view"
                    style={[
                      styles.viewToggleBtn,
                      viewMode === "list" ? { backgroundColor: palette.primary } : null,
                    ]}
                  >
                    <List size={16} color={viewMode === "list" ? "#FFFFFF" : palette.muted} />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => setFilterOpen(true)}
                  accessibilityLabel="Filter and sort"
                  style={[
                    styles.filterBtn,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Filter size={17} color={palette.primary} />
                </Pressable>
              </View>

              {/* Cards */}
              {pagedMyMaterials.length === 0 && !loading ? (
                <View
                  style={[
                    styles.emptyCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <View style={[styles.emptyIcon, { backgroundColor: palette.lavender }]}>
                    <FolderOpen size={24} color={palette.primary} />
                  </View>
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    No study materials found
                  </Text>
                  <Text style={[styles.emptyBody, { color: palette.muted }]}>
                    Adjust your filters or upload a new material for this class.
                  </Text>
                </View>
              ) : viewMode === "grid" ? (
                <View style={styles.gridWrap}>
                  {pagedMyMaterials.map((item) => {
                    const badge = resolveBadgeType(item);
                    const bp = getBadgePalette(badge, isDark);
                    const sp = getStatusPalette(item.visibility ?? "PUBLISHED", isDark);
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.gridCard,
                          { backgroundColor: palette.card, borderColor: palette.border },
                        ]}
                      >
                        <View style={styles.between}>
                          <View style={[styles.badgeSquare, { backgroundColor: bp.bg }]}>
                            <Text style={[styles.badgeText, { color: bp.fg }]}>{badge}</Text>
                          </View>
                          <View style={[styles.statusChip, { backgroundColor: sp.bg }]}>
                            <Text style={[styles.statusText, { color: sp.fg }]}>{sp.label}</Text>
                          </View>
                        </View>
                        <View style={{ gap: 2 }}>
                          <Text
                            style={[styles.cardTitle, { color: palette.text }]}
                            numberOfLines={2}
                          >
                            {item.title}
                          </Text>
                          <Text
                            style={[styles.cardMeta, { color: palette.muted }]}
                            numberOfLines={1}
                          >
                            {formatBytes(item.fileSizeBytes)} • {formatShortDate(item.uploadedAt)}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.gridActions,
                            { borderTopColor: palette.border },
                          ]}
                        >
                          <Pressable
                            onPress={() => setSelectedDetail(item)}
                            style={[styles.iconCircleSm, { backgroundColor: palette.blueBg }]}
                          >
                            <Eye size={14} color={palette.electricBlue} />
                          </Pressable>
                          {canUpload && isOwnerOrAdmin(item) ? (
                            <>
                              <Pressable
                                onPress={() => openEditForm(item)}
                                style={[styles.iconCircleSm, { backgroundColor: palette.lavender }]}
                              >
                                <Edit3 size={14} color={palette.primary} />
                              </Pressable>
                              <Pressable
                                onPress={() => setDeleteTarget(item)}
                                style={[styles.iconCircleSm, { backgroundColor: palette.pinkBg }]}
                              >
                                <Trash2 size={14} color={palette.pinkFg} />
                              </Pressable>
                            </>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {pagedMyMaterials.map((item) => {
                    const badge = resolveBadgeType(item);
                    const bp = getBadgePalette(badge, isDark);
                    const sp = getStatusPalette(item.visibility ?? "PUBLISHED", isDark);
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.listCard,
                          { backgroundColor: palette.card, borderColor: palette.border },
                        ]}
                      >
                        <Pressable
                          onPress={() => setSelectedDetail(item)}
                          style={styles.listMain}
                        >
                          <View style={[styles.badgeTall, { backgroundColor: bp.bg }]}>
                            <Text style={[styles.badgeText, { color: bp.fg }]}>{badge}</Text>
                          </View>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text
                              style={[styles.cardTitle, { color: palette.text }]}
                              numberOfLines={1}
                            >
                              {item.title}
                            </Text>
                            <Text
                              style={[styles.cardMeta, { color: palette.muted }]}
                              numberOfLines={1}
                            >
                              {item.subjectName} • {item.className}
                              {item.sectionName && item.sectionName !== "ALL"
                                ? ` – ${item.sectionName}`
                                : ""}
                            </Text>
                            <View style={styles.metaChipRow}>
                              <Text style={[styles.cardMeta, { color: palette.muted }]}>
                                {formatBytes(item.fileSizeBytes)} • {formatShortDate(item.uploadedAt)}
                              </Text>
                              <View style={[styles.statusChip, { backgroundColor: sp.bg }]}>
                                <Text style={[styles.statusText, { color: sp.fg }]}>{sp.label}</Text>
                              </View>
                            </View>
                          </View>
                        </Pressable>
                        <View style={styles.actionIcons}>
                          <Pressable
                            onPress={() => setSelectedDetail(item)}
                            accessibilityLabel={`View ${item.title}`}
                            style={[styles.iconCircle, { backgroundColor: palette.blueBg }]}
                          >
                            <Eye size={16} color={palette.electricBlue} />
                          </Pressable>
                          {canUpload && isOwnerOrAdmin(item) ? (
                            <>
                              <Pressable
                                onPress={() => openEditForm(item)}
                                accessibilityLabel={`Edit ${item.title}`}
                                style={[styles.iconCircle, { backgroundColor: palette.lavender }]}
                              >
                                <Edit3 size={15} color={palette.primary} />
                              </Pressable>
                              <Pressable
                                onPress={() => setDeleteTarget(item)}
                                accessibilityLabel={`Delete ${item.title}`}
                                style={[styles.iconCircle, { backgroundColor: palette.pinkBg }]}
                              >
                                <Trash2 size={15} color={palette.pinkFg} />
                              </Pressable>
                            </>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Pagination */}
              {filteredMyMaterials.length > 0 ? (
                <View style={styles.paginationRow}>
                  <Text style={[styles.cardMeta, { color: palette.muted }]}>
                    Showing {(safePage - 1) * PAGE_SIZE + 1} –{" "}
                    {Math.min(safePage * PAGE_SIZE, filteredMyMaterials.length)} of{" "}
                    {filteredMyMaterials.length} materials
                  </Text>
                  <View style={{ flexDirection: "row", gap: 4 }}>
                    <Pressable
                      disabled={safePage <= 1}
                      onPress={() => setPage((p) => Math.max(1, p - 1))}
                      style={[
                        styles.pageBtn,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <ChevronLeft size={15} color={palette.muted} />
                    </Pressable>
                    {Array.from({ length: Math.min(totalPages, 3) }, (_, idx) => idx + 1).map(
                      (num) => (
                        <Pressable
                          key={num}
                          onPress={() => setPage(num)}
                          style={[
                            styles.pageBtn,
                            {
                              backgroundColor: num === safePage ? palette.primary : palette.card,
                              borderColor: num === safePage ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "700",
                              color: num === safePage ? "#FFFFFF" : palette.text,
                            }}
                          >
                            {num}
                          </Text>
                        </Pressable>
                      ),
                    )}
                    <Pressable
                      disabled={safePage >= totalPages}
                      onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                      style={[
                        styles.pageBtn,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <ChevronRight size={15} color={palette.muted} />
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {/* Bottom Upload CTA */}
              {canUpload ? (
                <View
                  style={[
                    styles.ctaShell,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Pressable onPress={openCreateForm} accessibilityRole="button">
                    <LinearGradient
                      colors={["#7028E4", "#2878F0"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.uploadCta}
                    >
                      <CloudUpload size={20} color="#FFFFFF" />
                      <Text style={styles.uploadCtaText}>Upload Study Material</Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : null}

          {/* TAB 2: SHARED WITH ME */}
          {activeTab === "shared" ? (
            <>
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Search size={16} color={palette.muted} />
                <TextInput
                  value={sharedSearch}
                  onChangeText={setSharedSearch}
                  placeholder="Search shared materials or sender..."
                  placeholderTextColor={palette.muted}
                  style={[
                    styles.searchInput,
                    { color: palette.text },
                    Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                  ]}
                />
              </View>

              {sharedMaterials.length === 0 ? (
                <View
                  style={[
                    styles.emptyCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <View style={[styles.emptyIcon, { backgroundColor: palette.lavender }]}>
                    <Share2 size={24} color={palette.primary} />
                  </View>
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    No shared materials yet
                  </Text>
                  <Text style={[styles.emptyBody, { color: palette.muted }]}>
                    Resources shared by HODs, coordinators, or colleagues appear here.
                  </Text>
                </View>
              ) : (
                sharedMaterials.map((m) => {
                  const badge = resolveBadgeType(m);
                  const bp = getBadgePalette(badge, isDark);
                  const canDl = m.allowDownload !== false;
                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.sharedCard,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <View style={[styles.badgeTall, { backgroundColor: bp.bg }]}>
                          <Text style={[styles.badgeText, { color: bp.fg }]}>{badge}</Text>
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.cardTitle, { color: palette.text }]}>
                            {m.title}
                          </Text>
                          <Text style={[styles.cardMeta, { color: palette.muted }]}>
                            {m.subjectName} • {m.className}
                            {m.sectionName && m.sectionName !== "ALL"
                              ? ` – ${m.sectionName}`
                              : ""}
                          </Text>
                          <Text style={[styles.sharedBy, { color: palette.primary }]}>
                            Shared by {m.uploadedByName || "School Faculty"} •{" "}
                            {formatShortDate(m.uploadedAt)}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.sharedFooter,
                          { borderTopColor: palette.border },
                        ]}
                      >
                        <View
                          style={[
                            styles.statusChip,
                            {
                              backgroundColor: canDl ? palette.successBg : palette.lavender,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusText,
                              { color: canDl ? palette.successFg : palette.primary },
                            ]}
                          >
                            {canDl ? "View & Download" : "View Only"}
                          </Text>
                        </View>
                        <View style={{ flexDirection: "row", gap: 6 }}>
                          <Pressable
                            onPress={() => setSelectedDetail(m)}
                            style={[styles.pillAction, { backgroundColor: palette.blueBg }]}
                          >
                            <Eye size={14} color={palette.blueFg} />
                            <Text style={[styles.pillActionText, { color: palette.blueFg }]}>
                              View
                            </Text>
                          </Pressable>
                          {canDl ? (
                            <Pressable
                              onPress={() => {
                                showToast("Downloading via secure signed URL...");
                                void onOpenSignedResource(m, { disposition: "attachment" });
                              }}
                              style={[styles.pillAction, { backgroundColor: palette.lavender }]}
                            >
                              <Download size={14} color={palette.primary} />
                              <Text style={[styles.pillActionText, { color: palette.primary }]}>
                                Download
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </>
          ) : null}

          {/* TAB 3: CLASS WISE */}
          {activeTab === "classwise" ? (
            classWiseGroups.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <View style={[styles.emptyIcon, { backgroundColor: palette.lavender }]}>
                  <Folder size={24} color={palette.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: palette.text }]}>
                  No class folders yet
                </Text>
                <Text style={[styles.emptyBody, { color: palette.muted }]}>
                  Upload study materials to organize them automatically by class and chapter.
                </Text>
              </View>
            ) : (
              classWiseGroups.map((grp, idx) => {
                const expanded = expandedClasses[grp.key] ?? idx === 0;
                return (
                  <View
                    key={grp.key}
                    style={[
                      styles.accordionCard,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <Pressable
                      onPress={() =>
                        setExpandedClasses((prev) => ({
                          ...prev,
                          [grp.key]: !expanded,
                        }))
                      }
                      style={styles.between}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                        <View style={[styles.folderIconBox, { backgroundColor: palette.lavender }]}>
                          <Folder size={19} color={palette.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.cardTitle, { color: palette.text }]}>
                            {grp.className}
                            {grp.sectionName !== "ALL"
                              ? ` – Section ${grp.sectionName}`
                              : " – All Sections"}
                          </Text>
                          <Text style={[styles.cardMeta, { color: palette.muted }]}>
                            {grp.subjectName} • {grp.total} materials
                          </Text>
                        </View>
                      </View>
                      <ChevronDown
                        size={19}
                        color={palette.primary}
                        style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
                      />
                    </Pressable>

                    {expanded ? (
                      <View style={[styles.chapterWrap, { borderTopColor: palette.border }]}>
                        {grp.chapters.map((ch) => (
                          <Pressable
                            key={ch.title}
                            onPress={() => {
                              setClassFilter(grp.className);
                              setSubjectFilter(grp.subjectName);
                              setSearchQuery(ch.title);
                              setActiveTab("my");
                              setPage(1);
                              showToast(`Opened ${ch.title}`);
                            }}
                            style={[styles.chapterRow, { backgroundColor: palette.surface }]}
                          >
                            <View style={{ flex: 1 }}>
                              <Text
                                style={[styles.cardTitle, { color: palette.text, fontSize: 13 }]}
                                numberOfLines={1}
                              >
                                {ch.title}
                              </Text>
                              <Text
                                style={[styles.cardMeta, { color: palette.muted }]}
                                numberOfLines={1}
                              >
                                {ch.latest}
                              </Text>
                            </View>
                            <View style={[styles.countPill, { backgroundColor: palette.lavender }]}>
                              <Text style={[styles.countPillText, { color: palette.primary }]}>
                                {ch.count}
                              </Text>
                            </View>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )
          ) : null}
        </View>
      </ScrollView>

      {/* CLASS PICKER MODAL */}
      <Modal
        visible={classPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setClassPickerOpen(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setClassPickerOpen(false)}>
          <View
            style={[
              styles.pickerSheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.sheetTitle, { color: palette.text }]}>Select Class</Text>
            {["all", ...activeClassesList].map((c) => {
              const active = classFilter === c;
              return (
                <Pressable
                  key={c}
                  onPress={() => {
                    setClassFilter(c);
                    setPage(1);
                    setClassPickerOpen(false);
                  }}
                  style={[
                    styles.pickerRow,
                    { backgroundColor: active ? palette.lavender : "transparent" },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: active ? "700" : "500",
                      color: active ? palette.primary : palette.text,
                    }}
                  >
                    {c === "all" ? "All Classes" : c}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* SUBJECT PICKER MODAL */}
      <Modal
        visible={subjectPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSubjectPickerOpen(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setSubjectPickerOpen(false)}>
          <View
            style={[
              styles.pickerSheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.sheetTitle, { color: palette.text }]}>Select Subject</Text>
            {["all", ...activeSubjectsList].map((s) => {
              const active = subjectFilter === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => {
                    setSubjectFilter(s);
                    setPage(1);
                    setSubjectPickerOpen(false);
                  }}
                  style={[
                    styles.pickerRow,
                    { backgroundColor: active ? palette.lavender : "transparent" },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: active ? "700" : "500",
                      color: active ? palette.primary : palette.text,
                    }}
                  >
                    {s === "all" ? "All Subjects" : s}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* FILTER & SORT SHEET */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <View style={styles.sheetOverlayBottom}>
          <View
            style={[
              styles.filterSheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={[styles.between, { paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: palette.border }]}>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>Filter & Sort</Text>
              <Pressable
                onPress={() => setFilterOpen(false)}
                style={[styles.iconCircle, { backgroundColor: palette.lavender }]}
              >
                <X size={17} color={palette.primary} />
              </Pressable>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.inputLabel, { color: palette.text }]}>File Type</Text>
              <View style={styles.chipWrap}>
                {(["all", "PDF", "PPT", "DOC", "MP4", "ZIP"] as const).map((tp) => {
                  const active = fileTypeFilter === tp;
                  return (
                    <Pressable
                      key={tp}
                      onPress={() => setFileTypeFilter(tp)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surface,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: active ? "#FFFFFF" : palette.text,
                        }}
                      >
                        {tp === "all" ? "All" : tp}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.inputLabel, { color: palette.text }]}>Status</Text>
              <View style={styles.chipWrap}>
                {(["all", "PUBLISHED", "DRAFT", "SCHEDULED"] as const).map((st) => {
                  const active = statusFilter === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setStatusFilter(st)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surface,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: active ? "#FFFFFF" : palette.text,
                        }}
                      >
                        {st === "all" ? "All" : st.charAt(0) + st.slice(1).toLowerCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.inputLabel, { color: palette.text }]}>Sort By</Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    { key: "date-desc", label: "Upload Date (Newest First)" },
                    { key: "title-asc", label: "Title (A – Z)" },
                  ] as const
                ).map((s) => {
                  const active = sortBy === s.key;
                  return (
                    <Pressable
                      key={s.key}
                      onPress={() => setSortBy(s.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surface,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: active ? "#FFFFFF" : palette.text,
                        }}
                      >
                        {s.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              onPress={() => {
                setPage(1);
                setFilterOpen(false);
              }}
            >
              <LinearGradient
                colors={["#7028E4", "#2878F0"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.uploadCta}
              >
                <Text style={styles.uploadCtaText}>Apply Filters</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* SCREEN 4: UPLOAD / EDIT MATERIAL FULL-SCREEN MODAL */}
      {formOpen ? (
        <Modal
          visible={formOpen}
          animationType="slide"
          onRequestClose={() => setFormOpen(false)}
        >
          <SafeAreaView edges={["top"]} style={[styles.root, { backgroundColor: palette.bg }]}>
            <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
              <LinearGradient
                colors={["#4920B8", "#7028E4", "#2878F0"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.hero}
              >
                <View style={styles.between}>
                  <View style={styles.heroTitleRow}>
                    <Pressable onPress={() => setFormOpen(false)} style={styles.backBtn}>
                      <ArrowLeft size={18} color="#FFFFFF" />
                    </Pressable>
                    <Text style={styles.heroTitle}>
                      {editingId ? "Edit Study Material" : "Upload Study Material"}
                    </Text>
                  </View>
                  <CloudUpload size={26} color="#FFFFFF" />
                </View>
              </LinearGradient>

              <View style={styles.main}>
                {formError ? (
                  <View
                    style={[
                      styles.errorBox,
                      { backgroundColor: palette.pinkBg, borderColor: palette.pinkFg },
                    ]}
                  >
                    <Text style={{ color: palette.pinkFg, fontSize: 12, fontWeight: "700" }}>
                      {formError}
                    </Text>
                  </View>
                ) : null}

                {/* A. Basic Information */}
                <View
                  style={[
                    styles.formCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.formSectionTitle, { color: palette.text, borderBottomColor: palette.border }]}>
                    Basic Information
                  </Text>
                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Material Title *</Text>
                    <TextInput
                      value={formTitle}
                      onChangeText={setFormTitle}
                      placeholder="e.g. Algebra – Revision Notes"
                      placeholderTextColor={palette.muted}
                      style={[
                        styles.input,
                        { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                  </View>
                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Topic / Chapter Name</Text>
                    <TextInput
                      value={formTopic}
                      onChangeText={setFormTopic}
                      placeholder="e.g. Chapter 1: Linear & Quadratic Equations"
                      placeholderTextColor={palette.muted}
                      style={[
                        styles.input,
                        { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                  </View>
                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Description</Text>
                    <TextInput
                      value={formDesc}
                      onChangeText={setFormDesc}
                      placeholder="Key formulas, solved examples and practice exercises..."
                      placeholderTextColor={palette.muted}
                      multiline
                      style={[
                        styles.input,
                        styles.textArea,
                        { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                  </View>
                </View>

                {/* B. Academic Information */}
                <View
                  style={[
                    styles.formCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.formSectionTitle, { color: palette.text, borderBottomColor: palette.border }]}>
                    Academic Information
                  </Text>
                  <View style={{ gap: 6 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Material Type *</Text>
                    <View style={styles.chipWrap}>
                      {RESOURCE_TYPE_OPTIONS.map((opt) => {
                        const active = formResourceType === opt.key;
                        return (
                          <Pressable
                            key={opt.key}
                            onPress={() => setFormResourceType(opt.key)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? palette.primary : palette.surface,
                                borderColor: active ? palette.primary : palette.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: "700",
                                color: active ? "#FFFFFF" : palette.text,
                              }}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Academic Year</Text>
                    <View style={styles.chipWrap}>
                      {ACADEMIC_YEARS.map((yr) => {
                        const active = formAcademicYear === yr;
                        return (
                          <Pressable
                            key={yr}
                            onPress={() => setFormAcademicYear(yr)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? palette.lavender : palette.surface,
                                borderColor: active ? palette.primary : palette.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: "700",
                                color: active ? palette.primary : palette.text,
                              }}
                            >
                              {yr}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Class *</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        {activeClassesList.map((cls) => {
                          const active = formClass === cls;
                          return (
                            <Pressable
                              key={cls}
                              onPress={() => setFormClass(cls)}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active ? palette.primary : palette.surface,
                                  borderColor: active ? palette.primary : palette.border,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: "700",
                                  color: active ? "#FFFFFF" : palette.text,
                                }}
                              >
                                {cls}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Section *</Text>
                    <View style={styles.chipWrap}>
                      {sectionOptionsForFormClass.map((sec) => {
                        const active = formSection === sec;
                        return (
                          <Pressable
                            key={sec}
                            onPress={() => setFormSection(sec)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? palette.primary : palette.surface,
                                borderColor: active ? palette.primary : palette.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: "700",
                                color: active ? "#FFFFFF" : palette.text,
                              }}
                            >
                              {sec === "ALL" ? "All Sections" : `Section ${sec}`}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Subject *</Text>
                    <TextInput
                      value={formSubject}
                      onChangeText={setFormSubject}
                      placeholder="e.g. Mathematics"
                      placeholderTextColor={palette.muted}
                      style={[
                        styles.input,
                        { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                  </View>
                </View>

                {/* C. Attachments */}
                <View
                  style={[
                    styles.formCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <View style={[styles.between, { paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: palette.border }]}>
                    <Text style={[styles.formSectionTitlePlain, { color: palette.text }]}>
                      Attachments *
                    </Text>
                    <Text style={[styles.cardMeta, { color: palette.muted }]}>
                      PDF, PPT, DOC, MP4, ZIP
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => void handlePickFiles()}
                    style={[
                      styles.dropzone,
                      { backgroundColor: isDark ? "#20183D" : "#F5F1FF", borderColor: palette.primary },
                    ]}
                  >
                    <CloudUpload size={28} color={palette.primary} />
                    <Text style={{ fontSize: 14, fontWeight: "700", color: palette.primary }}>
                      Tap to Select Files
                    </Text>
                    <Text style={{ fontSize: 11, color: palette.muted }}>
                      Max {Math.round((storageInfo?.maxFileSizeBytes ?? 100 * 1024 * 1024) / (1024 * 1024))} MB per file • {activeStorageLabel}
                    </Text>
                  </Pressable>

                  {pendingFiles.map((f) => {
                    const ext = (f.name.split(".").pop() || "FILE").toUpperCase();
                    return (
                      <View
                        key={f.id}
                        style={[
                          styles.fileRow,
                          { backgroundColor: palette.surface, borderColor: palette.border },
                        ]}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                          <View style={[styles.extPill, { backgroundColor: palette.pinkBg }]}>
                            <Text style={{ fontSize: 11, fontWeight: "800", color: palette.pinkFg }}>
                              {ext.slice(0, 4)}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={{ fontSize: 13, fontWeight: "700", color: palette.text }}
                              numberOfLines={1}
                            >
                              {f.name}
                            </Text>
                            <Text style={{ fontSize: 11, color: palette.muted }}>
                              {formatBytes(f.size)}
                              {f.uploaded?.storageProvider ? ` • ${f.uploaded.storageProvider}` : ""}
                            </Text>
                          </View>
                        </View>
                        <Pressable
                          onPress={() =>
                            setPendingFiles((prev) => prev.filter((x) => x.id !== f.id))
                          }
                          style={[styles.iconCircleSm, { backgroundColor: palette.pinkBg }]}
                        >
                          <X size={14} color={palette.pinkFg} />
                        </Pressable>
                      </View>
                    );
                  })}

                  {uploadProgress !== null ? (
                    <View style={[styles.progressWrap, { backgroundColor: palette.surface }]}>
                      <View style={styles.between}>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.primary }}>
                          Uploading to {activeStorageLabel}...
                        </Text>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.primary }}>
                          {uploadProgress}%
                        </Text>
                      </View>
                      <View style={[styles.progressTrack, { backgroundColor: palette.border }]}>
                        <LinearGradient
                          colors={["#7028E4", "#2878F0"]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={[styles.progressFill, { width: `${uploadProgress}%` }]}
                        />
                      </View>
                    </View>
                  ) : null}

                  <View style={{ gap: 4, paddingTop: 4 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>
                      Study Notes Content (Optional)
                    </Text>
                    <TextInput
                      value={formNoteContent}
                      onChangeText={setFormNoteContent}
                      placeholder="Write formatted lesson notes or formulas..."
                      placeholderTextColor={palette.muted}
                      multiline
                      style={[
                        styles.input,
                        styles.textArea,
                        { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>
                      External Link / YouTube URL (Optional)
                    </Text>
                    <TextInput
                      value={formExternalUrl}
                      onChangeText={setFormExternalUrl}
                      placeholder="https://..."
                      placeholderTextColor={palette.muted}
                      autoCapitalize="none"
                      style={[
                        styles.input,
                        { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                  </View>
                </View>

                {/* D. Sharing & Visibility */}
                <View
                  style={[
                    styles.formCard,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.formSectionTitle, { color: palette.text, borderBottomColor: palette.border }]}>
                    Sharing & Visibility
                  </Text>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Share With</Text>
                    <View style={styles.chipWrap}>
                      {(
                        [
                          { key: "SPECIFIC_CLASS", label: "Specific Class & Sec" },
                          { key: "MULTIPLE_CLASSES", label: "Multiple Classes" },
                          { key: "SELECTED_STUDENTS", label: "Selected Students" },
                        ] as const
                      ).map((m) => {
                        const active = formShareMode === m.key;
                        return (
                          <Pressable
                            key={m.key}
                            onPress={() => setFormShareMode(m.key)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? palette.primary : palette.surface,
                                borderColor: active ? palette.primary : palette.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: "700",
                                color: active ? "#FFFFFF" : palette.text,
                              }}
                            >
                              {m.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.inputLabel, { color: palette.text }]}>Visibility</Text>
                    <View style={styles.chipWrap}>
                      {(["PUBLISHED", "DRAFT", "SCHEDULED"] as const).map((v) => {
                        const active = formVisibility === v;
                        return (
                          <Pressable
                            key={v}
                            onPress={() => setFormVisibility(v)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? palette.primary : palette.surface,
                                borderColor: active ? palette.primary : palette.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: "700",
                                color: active ? "#FFFFFF" : palette.text,
                              }}
                            >
                              {v.charAt(0) + v.slice(1).toLowerCase()}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.filterGrid}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.inputLabel, { color: palette.text }]}>
                        Available From
                      </Text>
                      <TextInput
                        value={formAvailableFrom}
                        onChangeText={setFormAvailableFrom}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={palette.muted}
                        style={[
                          styles.input,
                          { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.inputLabel, { color: palette.text }]}>
                        Expiry (Optional)
                      </Text>
                      <TextInput
                        value={formExpiresAt}
                        onChangeText={setFormExpiresAt}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={palette.muted}
                        style={[
                          styles.input,
                          { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={styles.switchRow}>
                    <Text style={{ fontSize: 13, color: palette.text, fontWeight: "600" }}>
                      Allow Students to Download
                    </Text>
                    <Switch
                      value={formAllowDownload}
                      onValueChange={setFormAllowDownload}
                      trackColor={{ false: palette.border, true: palette.primary }}
                    />
                  </View>
                  <View style={styles.switchRow}>
                    <Text style={{ fontSize: 13, color: palette.text, fontWeight: "600" }}>
                      Allow Students to View
                    </Text>
                    <Switch
                      value={formAllowView}
                      onValueChange={setFormAllowView}
                      trackColor={{ false: palette.border, true: palette.primary }}
                    />
                  </View>
                </View>

                {/* Action Buttons */}
                <View style={styles.filterGrid}>
                  <Pressable
                    disabled={savingForm}
                    onPress={() => void handleSubmitForm("DRAFT")}
                    style={[
                      styles.secondaryCta,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>
                      Save as Draft
                    </Text>
                  </Pressable>

                  <Pressable
                    disabled={savingForm}
                    onPress={() =>
                      void handleSubmitForm(
                        formVisibility === "DRAFT" ? "PUBLISHED" : formVisibility,
                      )
                    }
                    style={{ flex: 1 }}
                  >
                    <LinearGradient
                      colors={["#7028E4", "#2878F0"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.uploadCta}
                    >
                      {savingForm ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.uploadCtaText}>
                          {editingId ? "Update Material" : "Publish Material"}
                        </Text>
                      )}
                    </LinearGradient>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      ) : null}

      {/* SCREEN 5: MATERIAL DETAILS & INLINE PREVIEW MODAL */}
      {selectedDetail ? (
        <Modal
          visible={Boolean(selectedDetail)}
          animationType="slide"
          onRequestClose={() => setSelectedDetail(null)}
        >
          {(() => {
            const item = selectedDetail;
            const badge = resolveBadgeType(item);
            const bp = getBadgePalette(badge, isDark);
            const sp = getStatusPalette(item.visibility ?? "PUBLISHED", isDark);
            const canDl = item.allowDownload !== false || isOwnerOrAdmin(item);
            const attachments = item.attachments ?? [];

            return (
              <SafeAreaView edges={["top"]} style={[styles.root, { backgroundColor: palette.bg }]}>
                <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
                  <LinearGradient
                    colors={["#4920B8", "#7028E4", "#2878F0"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.hero}
                  >
                    <View style={styles.between}>
                      <View style={[styles.heroTitleRow, { flex: 1 }]}>
                        <Pressable
                          onPress={() => setSelectedDetail(null)}
                          style={styles.backBtn}
                        >
                          <ArrowLeft size={18} color="#FFFFFF" />
                        </Pressable>
                        <Text style={styles.heroTitle} numberOfLines={1}>
                          Material Details
                        </Text>
                      </View>
                      <View style={[styles.statusChip, { backgroundColor: sp.bg }]}>
                        <Text style={[styles.statusText, { color: sp.fg }]}>{sp.label}</Text>
                      </View>
                    </View>
                  </LinearGradient>

                  <View style={styles.main}>
                    {/* Inline File Preview Card */}
                    <View
                      style={[
                        styles.formCard,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <View style={styles.between}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                          <View style={[styles.badgeSquare, { backgroundColor: bp.bg }]}>
                            <Text style={[styles.badgeText, { color: bp.fg }]}>{badge}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[styles.cardTitle, { color: palette.text }]}
                              numberOfLines={1}
                            >
                              {item.fileName || item.title}
                            </Text>
                            <Text style={[styles.cardMeta, { color: palette.muted }]}>
                              {formatBytes(item.fileSizeBytes)}
                              {item.pageCount ? ` • ${item.pageCount} Pages` : ""}
                            </Text>
                          </View>
                        </View>
                        <Pressable
                          onPress={() => setFullscreenPreview(item)}
                          style={[styles.pillAction, { backgroundColor: palette.blueBg }]}
                        >
                          <Maximize2 size={14} color={palette.blueFg} />
                          <Text style={[styles.pillActionText, { color: palette.blueFg }]}>
                            Preview
                          </Text>
                        </Pressable>
                      </View>

                      <View
                        style={[
                          styles.previewBox,
                          { backgroundColor: palette.surface, borderColor: palette.border },
                        ]}
                      >
                        <Text style={{ fontSize: 13, fontWeight: "700", color: palette.primary }}>
                          {item.topic || item.title}
                        </Text>
                        <Text
                          style={{ fontSize: 12, color: palette.muted, lineHeight: 18 }}
                          numberOfLines={6}
                        >
                          {item.noteContent ||
                            item.description ||
                            "Secure file ready to preview and download."}
                        </Text>
                      </View>

                      {attachments.length > 1 ? (
                        <View style={{ gap: 6 }}>
                          <Text style={[styles.inputLabel, { color: palette.text }]}>
                            Attached Files ({attachments.length})
                          </Text>
                          {attachments.map((att) => (
                            <Pressable
                              key={att.id}
                              onPress={() =>
                                void onOpenSignedResource(item, {
                                  attachmentId: att.id,
                                  disposition: canDl ? "attachment" : "inline",
                                })
                              }
                              style={[
                                styles.fileRow,
                                { backgroundColor: palette.surface, borderColor: palette.border },
                              ]}
                            >
                              <FileText size={16} color={palette.primary} />
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={{ fontSize: 12, fontWeight: "700", color: palette.text }}
                                  numberOfLines={1}
                                >
                                  {att.fileName}
                                </Text>
                                <Text style={{ fontSize: 11, color: palette.muted }}>
                                  {formatBytes(att.fileSizeBytes)}
                                  {att.storageProvider ? ` • ${att.storageProvider}` : ""}
                                </Text>
                              </View>
                              <Download size={15} color={palette.primary} />
                            </Pressable>
                          ))}
                        </View>
                      ) : null}

                      {canDl ? (
                        <Pressable
                          onPress={() => {
                            showToast("Downloading via secure signed URL...");
                            void onOpenSignedResource(item, { disposition: "attachment" });
                          }}
                        >
                          <LinearGradient
                            colors={["#7028E4", "#2878F0"]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.uploadCta}
                          >
                            {item.externalUrl && !item.storageKey && !item.fileName ? (
                              <ExternalLink size={17} color="#FFFFFF" />
                            ) : (
                              <Download size={17} color="#FFFFFF" />
                            )}
                            <Text style={styles.uploadCtaText}>
                              Download File ({formatBytes(item.fileSizeBytes)})
                            </Text>
                          </LinearGradient>
                        </Pressable>
                      ) : null}
                    </View>

                    {/* Details & Sharing Metadata Card */}
                    <View
                      style={[
                        styles.formCard,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <Text style={[styles.formSectionTitle, { color: palette.text, borderBottomColor: palette.border }]}>
                        Details & Sharing
                      </Text>
                      {item.description ? (
                        <Text style={{ fontSize: 13, color: palette.muted, lineHeight: 19 }}>
                          {item.description}
                        </Text>
                      ) : null}
                      {[
                        ["Topic / Chapter", item.topic || "General"],
                        ["Subject", item.subjectName || "—"],
                        [
                          "Class & Section",
                          `${item.className || "—"} – ${item.sectionName || "ALL"}`,
                        ],
                        ["Uploaded By", item.uploadedByName || "Faculty"],
                        ["Upload Date", formatShortDate(item.uploadedAt)],
                        [
                          "Storage Backend",
                          item.storageProvider === "r2"
                            ? "Cloudflare R2"
                            : item.storageProvider === "imagekit"
                              ? "ImageKit (R2 Ready)"
                              : item.storageProvider || "Managed Storage",
                        ],
                        [
                          "Downloads",
                          String(item.downloadCount ?? 0),
                        ],
                      ].map(([label, val]) => (
                        <View
                          key={label}
                          style={[
                            styles.detailRow,
                            { borderBottomColor: palette.border },
                          ]}
                        >
                          <Text style={{ fontSize: 12, color: palette.muted }}>{label}</Text>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: palette.text }}>
                            {val}
                          </Text>
                        </View>
                      ))}
                      <View style={styles.between}>
                        <Text style={{ fontSize: 12, color: palette.muted }}>Sharing</Text>
                        <View style={[styles.statusChip, { backgroundColor: palette.lavender }]}>
                          <Text style={[styles.statusText, { color: palette.primary }]}>
                            {item.allowDownload === false ? "View Only" : "Download On"} •{" "}
                            {item.shareMode === "MULTIPLE_CLASSES"
                              ? "Multiple Classes"
                              : item.shareMode === "SELECTED_STUDENTS"
                                ? "Selected Students"
                                : "Class & Section"}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Edit & Delete Buttons */}
                    {canUpload && isOwnerOrAdmin(item) ? (
                      <View style={styles.filterGrid}>
                        <Pressable
                          onPress={() => openEditForm(item)}
                          style={[styles.secondaryCta, { backgroundColor: palette.lavender, borderColor: palette.lavender }]}
                        >
                          <Edit3 size={16} color={palette.primary} />
                          <Text style={{ fontSize: 13, fontWeight: "700", color: palette.primary }}>
                            Edit Material
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setDeleteTarget(item)}
                          style={[styles.secondaryCta, { backgroundColor: palette.pinkBg, borderColor: palette.pinkBg }]}
                        >
                          <Trash2 size={16} color={palette.pinkFg} />
                          <Text style={{ fontSize: 13, fontWeight: "700", color: palette.pinkFg }}>
                            Delete Material
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                </ScrollView>
              </SafeAreaView>
            );
          })()}
        </Modal>
      ) : null}

      {/* FULLSCREEN PREVIEW MODAL */}
      {fullscreenPreview ? (
        <Modal
          visible={Boolean(fullscreenPreview)}
          animationType="fade"
          onRequestClose={() => setFullscreenPreview(null)}
        >
          <SafeAreaView edges={["top", "bottom"]} style={[styles.root, { backgroundColor: tokens.surfaceCard }]}>
            <View
              style={[
                styles.between,
                {
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderBottomColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.text, flex: 1 }]} numberOfLines={1}>
                {fullscreenPreview.title}
              </Text>
              <Pressable
                onPress={() => setFullscreenPreview(null)}
                style={[styles.iconCircle, { backgroundColor: palette.lavender }]}
              >
                <X size={18} color={palette.primary} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: palette.primary }}>
                {fullscreenPreview.topic || fullscreenPreview.subjectName}
              </Text>
              <Text style={{ fontSize: 14, color: palette.text, lineHeight: 22 }}>
                {fullscreenPreview.noteContent ||
                  fullscreenPreview.description ||
                  "Tap the button below to open this document in your device viewer via a short-lived signed URL."}
              </Text>
              <Pressable
                onPress={() =>
                  void onOpenSignedResource(fullscreenPreview, { disposition: "inline" })
                }
              >
                <LinearGradient
                  colors={["#7028E4", "#2878F0"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.uploadCta}
                >
                  <ExternalLink size={17} color="#FFFFFF" />
                  <Text style={styles.uploadCtaText}>Open Full File Viewer</Text>
                </LinearGradient>
              </Pressable>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      ) : null}

      {/* DELETE CONFIRMATION DIALOG */}
      <Modal
        visible={Boolean(deleteTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.dialogCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={[styles.dialogIcon, { backgroundColor: palette.pinkBg }]}>
                <Trash2 size={20} color={palette.pinkFg} />
              </View>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>
                Delete Study Material?
              </Text>
            </View>
            <Text style={{ fontSize: 13, color: palette.muted, lineHeight: 19 }}>
              Are you sure you want to delete this study material? Students may lose access to the associated files.
            </Text>
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                style={[styles.dialogCancel, { backgroundColor: palette.lavender }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                disabled={deleting}
                onPress={() => void confirmDelete()}
                style={[styles.dialogDelete, { backgroundColor: "#EC4899" }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                  {deleting ? "Deleting..." : "Delete Material"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* TOAST */}
      {toastMsg ? (
        <View style={[styles.toast, { backgroundColor: isDark ? "#F5F7FF" : "#17172E" }]}>
          <Text style={{ color: isDark ? "#17172E" : "#FFFFFF", fontSize: 12, fontWeight: "700" }}>
            {toastMsg}
          </Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 22,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
    position: "relative",
    zIndex: 1,
  },
  heroBlob1: {
    position: "absolute",
    top: -40,
    right: -30,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  heroBlob2: {
    position: "absolute",
    bottom: -30,
    left: -30,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(40,120,240,0.28)",
  },
  heroRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  heroTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSubRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, marginLeft: 44 },
  heroSub: { color: "rgba(255,255,255,0.88)", fontSize: 12, fontWeight: "600" },
  storagePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  storagePillText: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
  heroIconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  main: { paddingHorizontal: 16, paddingTop: 14, gap: 12, position: "relative", zIndex: 2 },
  tabShell: {
    flexDirection: "row",
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tabTouch: { flex: 1 },
  tabActive: {
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabInactive: {
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabTextActive: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabTextInactive: { fontSize: 12, fontWeight: "600" },
  filterGrid: { flexDirection: "row", gap: 8 },
  selectCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectLabel: { fontSize: 11, fontWeight: "500" },
  selectValue: { fontSize: 13, fontWeight: "700" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 6 },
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
  searchInput: { flex: 1, fontSize: 13 },
  viewToggleBox: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 2,
  },
  viewToggleBtn: { width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  filterBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  listMain: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  badgeTall: { width: 42, height: 48, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  badgeSquare: { width: 38, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  badgeText: { fontSize: 11, fontWeight: "800" },
  cardTitle: { fontSize: 14, fontWeight: "700" },
  cardMeta: { fontSize: 11, fontWeight: "500" },
  metaChipRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 2 },
  statusChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  statusText: { fontSize: 10, fontWeight: "700" },
  actionIcons: { flexDirection: "row", alignItems: "center", gap: 5 },
  iconCircle: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  iconCircleSm: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  gridWrap: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 10 },
  gridCard: {
    width: "48%",
    borderRadius: 18,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  gridActions: { flexDirection: "row", justifyContent: "flex-end", gap: 5, paddingTop: 6, borderTopWidth: 1 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  paginationRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pageBtn: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  ctaShell: { borderRadius: 20, borderWidth: 1, padding: 12 },
  uploadCta: {
    borderRadius: 999,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  uploadCtaText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  secondaryCta: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  sharedCard: { borderRadius: 20, borderWidth: 1, padding: 12, gap: 10 },
  sharedBy: { fontSize: 11, fontWeight: "600", marginTop: 2 },
  sharedFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8, borderTopWidth: 1 },
  pillAction: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  pillActionText: { fontSize: 11, fontWeight: "700" },
  accordionCard: { borderRadius: 20, borderWidth: 1, padding: 12 },
  folderIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  chapterWrap: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, gap: 6 },
  chapterRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, padding: 10, borderRadius: 12 },
  countPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  countPillText: { fontSize: 11, fontWeight: "800" },
  emptyCard: { borderRadius: 20, borderWidth: 1, padding: 28, alignItems: "center", gap: 6 },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { fontSize: 15, fontWeight: "700" },
  emptyBody: { fontSize: 12, textAlign: "center" },
  errorBox: { borderRadius: 14, borderWidth: 1, padding: 12 },
  sheetOverlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.52)", justifyContent: "center", padding: 16 },
  sheetOverlayBottom: { flex: 1, backgroundColor: "rgba(15,23,42,0.52)", justifyContent: "flex-end" },
  pickerSheet: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 6 },
  filterSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 18, gap: 14 },
  sheetTitle: { fontSize: 16, fontWeight: "800" },
  pickerRow: { paddingVertical: 11, paddingHorizontal: 12, borderRadius: 12 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  formCard: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 10 },
  formSectionTitle: { fontSize: 15, fontWeight: "800", paddingBottom: 8, borderBottomWidth: 1 },
  formSectionTitlePlain: { fontSize: 15, fontWeight: "800" },
  inputLabel: { fontSize: 12, fontWeight: "700" },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  textArea: { minHeight: 72, textAlignVertical: "top" },
  dropzone: {
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: "dashed",
    paddingVertical: 20,
    alignItems: "center",
    gap: 4,
  },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  extPill: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  progressWrap: { borderRadius: 12, padding: 10, gap: 6 },
  progressTrack: { height: 7, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 },
  previewBox: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 4 },
  detailRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 1 },
  dialogCard: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
  dialogIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  dialogActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 },
  dialogCancel: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  dialogDelete: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  toast: {
    position: "absolute",
    bottom: 24,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
});
