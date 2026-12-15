import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Image,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Bookmark,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Filter,
  FlaskConical,
  Globe,
  Maximize2,
  Menu,
  Minimize2,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  RotateCw,
  Search,
  Star,
  X,
} from "lucide-react-native";
import {
  getResourcesThemeTokens,
  SPACING,
  type MobileLocale,
  type PortalStudentSummary,
  type PortalStudyResourceItem,
  type ResolvedThemeMode,
  type ResourcesThemeTokens,
  type SubjectCategoryPalette,
} from "@scholonix/mobile-shared";
import { ResourcesSkeleton } from "./skeleton";
import {
  USE_NATIVE_DRIVER,
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
} from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

export type ResourcesTabKey = "all" | "pdf" | "notes" | "videos" | "worksheets";
export type ResourceKind = "PDF" | "Notes" | "Video" | "Worksheet";
export type ResourceSortKey =
  | "newest"
  | "oldest"
  | "az"
  | "za"
  | "smallest"
  | "largest"
  | "shortest"
  | "longest";

export interface ResourcesWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface ResourcesViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  guardianName: string;
  roleLabel: string;
  unreadCount?: number;
  selectedChild: PortalStudentSummary | null;
  childrenList?: ResourcesWardOption[];
  selectedChildId?: string | null;
  resources: PortalStudyResourceItem[];
  savedIds?: Record<string, boolean>;
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  downloadingId?: string | null;
  onRefresh?: () => void;
  onSelectChild?: (studentId: string) => void;
  onToggleBookmark?: (resourceId: string, nextSaved: boolean) => void;
  onDownloadResource?: (resource: PortalStudyResourceItem) => Promise<void> | void;
  onOpenExternalVideo?: (url: string) => Promise<void> | void;
  onOpenNotifications?: () => void;
  onOpenMenu?: () => void;
  onBack: () => void;
  isFocused?: boolean;
}

interface NormalizedResource {
  id: string;
  raw: PortalStudyResourceItem;
  title: string;
  subject: string;
  kind: ResourceKind;
  chapter: string;
  teacher: string;
  dateLabel: string;
  uploadedAtMs: number;
  formatLabel: string;
  badgeLabel: string;
  sizeBytes: number;
  sizeLabel: string;
  durationSeconds: number;
  durationLabel: string;
  academicYear: string;
  pagesCount: number;
  questionsCount: number;
  description: string;
  noteContent: string | null;
  sampleQuestions: string[];
  thumbnailUrl: string | null;
  externalUrl: string | null;
  recommended: boolean;
  pdfVariant: "red" | "purple";
}

function resolveGreetingKey(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "dashboard.goodMorning";
  if (hour < 17) return "dashboard.goodAfternoon";
  return "dashboard.goodEvening";
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function resolveLocaleTag(locale: MobileLocale): string {
  if (locale === "hi") return "hi-IN";
  if (locale === "ar") return "ar-EG";
  return "en-GB";
}

function formatUploadDate(iso: string | undefined, locale: MobileLocale): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat(resolveLocaleTag(locale), {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(dt);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatBytesLabel(bytes: number | null | undefined, kind: ResourceKind): string {
  if (!bytes || bytes <= 0) {
    return kind === "Notes" ? "1.2 MB" : kind === "Worksheet" ? "1.4 MB" : "1.6 MB";
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDurationSeconds(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function inferResourceKind(item: PortalStudyResourceItem): ResourceKind {
  const rawType = (item.resourceType ?? item.type ?? "").trim().toUpperCase();
  const ext = (item.fileExtension ?? "").trim().toLowerCase();
  const mime = (item.mimeType ?? "").trim().toLowerCase();
  const extUrl = (item.externalUrl ?? item.url ?? "").trim().toLowerCase();
  const titleLower = item.title.toLowerCase();

  if (
    rawType === "VIDEO" ||
    mime.startsWith("video/") ||
    ext === "mp4" ||
    ext === "mov" ||
    ext === "webm" ||
    extUrl.includes("youtube.com") ||
    extUrl.includes("youtu.be") ||
    extUrl.includes("vimeo.com") ||
    titleLower.includes("(video)")
  ) {
    return "Video";
  }
  if (rawType === "WORKSHEET" || titleLower.includes("worksheet")) {
    return "Worksheet";
  }
  if (rawType === "NOTES" || rawType === "NOTE" || titleLower.includes("notes")) {
    return "Notes";
  }
  if (rawType === "PRESENTATION") {
    return extUrl ? "Video" : "PDF";
  }
  return "PDF";
}

function resolveSubjectPalette(
  subject: string,
  tokens: ResourcesThemeTokens,
): SubjectCategoryPalette {
  const lower = subject.toLowerCase();
  if (lower.includes("math")) return tokens.subjectPalettes.math;
  if (lower.includes("eng") || lower.includes("lit")) return tokens.subjectPalettes.english;
  if (
    lower.includes("sci") ||
    lower.includes("bio") ||
    lower.includes("chem") ||
    lower.includes("phy")
  ) {
    return tokens.subjectPalettes.science;
  }
  if (lower.includes("beng") || lower.includes("bang") || lower.includes("hin")) {
    return tokens.subjectPalettes.bengali;
  }
  return tokens.subjectPalettes.social;
}

function resolveSubjectDisplayName(
  subject: string,
  t: (key: string) => string,
): string {
  const lower = subject.toLowerCase();
  if (lower === "mathematics") return t("resources.subjectMath");
  if (lower === "english") return t("resources.subjectEnglish");
  if (lower === "science") return t("resources.subjectScience");
  if (lower === "bengali") return t("resources.subjectBengali");
  if (lower === "social studies") return t("resources.subjectSocial");
  return subject;
}

function renderSubjectIcon(
  subject: string,
  color: string,
  size = 20,
): React.ReactNode {
  const lower = subject.toLowerCase();
  if (lower.includes("math")) return <Calculator size={size} color={color} />;
  if (lower.includes("eng")) return <BookOpen size={size} color={color} />;
  if (lower.includes("sci") || lower.includes("bio") || lower.includes("chem")) {
    return <FlaskConical size={size} color={color} />;
  }
  if (lower.includes("beng")) {
    return (
      <Text
        style={{
          color,
          fontSize: size,
          fontWeight: "800",
          lineHeight: size + 2,
        }}
      >
        অ
      </Text>
    );
  }
  return <Globe size={size} color={color} />;
}

function StudyLaptopIllustrationSvg() {
  return (
    <Svg width={128} height={80} viewBox="0 0 140 88" fill="none">
      <Rect x="26" y="68" width="96" height="8" rx="4" fill="#A52BFF" fillOpacity={0.7} />
      <Rect x="32" y="60" width="84" height="8" rx="4" fill="#D83BFF" fillOpacity={0.65} />
      <Rect x="46" y="18" width="56" height="38" rx="5" fill="#E5D6FF" />
      <Rect x="51" y="22" width="46" height="30" rx="2.5" fill="#1725B8" />
      <Circle cx="74" cy="37" r="8" fill="#00CFFF" fillOpacity={0.9} />
      <Path d="M72 33L78 37L72 41V33Z" fill="#FFFFFF" />
      <Rect x="40" y="55" width="68" height="5" rx="2.5" fill="#FFFFFF" />
      <Rect x="18" y="42" width="14" height="18" rx="3" fill="#FF8A65" />
      <Ellipse cx="25" cy="34" rx="7" ry="10" fill="#19B76A" />
    </Svg>
  );
}

function WorksheetChecklistSvg() {
  return (
    <Svg width={32} height={32} viewBox="0 0 36 36" fill="none">
      <Rect
        x="6"
        y="4"
        width="20"
        height="26"
        rx="3"
        fill="#FFFFFF"
        stroke="#B69CFF"
        strokeWidth="1.2"
      />
      <Path
        d="M10 11L12 13L15 9.5"
        stroke="#4310C8"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x="17" y="10.5" width="6" height="2" rx="1" fill="#77769B" />
      <Path
        d="M10 17.5L12 19.5L15 16"
        stroke="#4310C8"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x="17" y="17" width="6" height="2" rx="1" fill="#77769B" />
      <Path
        d="M10 24L12 26L15 22.5"
        stroke="#4310C8"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x="17" y="23.5" width="5" height="2" rx="1" fill="#77769B" />
      <Path
        d="M22 25L30.5 16.5L32.8 18.8L24.3 27.3L21 28.2L22 25Z"
        fill="#FFA726"
        stroke="#FFFFFF"
        strokeWidth="0.9"
      />
    </Svg>
  );
}

const CANONICAL_SUBJECTS = [
  "Mathematics",
  "English",
  "Science",
  "Bengali",
  "Social Studies",
] as const;

export function ResourcesView({
  mode,
  locale,
  guardianName,
  roleLabel,
  unreadCount = 0,
  selectedChild,
  childrenList = [],
  selectedChildId,
  resources,
  savedIds = {},
  loading = false,
  refreshing = false,
  errorMessage = null,
  downloadingId = null,
  onRefresh,
  onSelectChild,
  onToggleBookmark,
  onDownloadResource,
  onOpenExternalVideo,
  onOpenNotifications,
  onOpenMenu,
  onBack,
  isFocused = true,
}: ResourcesViewProps) {
  const { t } = useTranslation();
  const tokens = getResourcesThemeTokens(mode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);

  useEffect(() => {
    if (
      Platform.OS === "android" &&
      UIManager.setLayoutAnimationEnabledExperimental
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    if (isFocused) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [isFocused]);

  const [activeTab, setActiveTab] = useState<ResourcesTabKey>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<ResourceSortKey>("newest");
  const [durationFilter, setDurationFilter] = useState<"All" | "short" | "medium">("All");
  const [formatFilter, setFormatFilter] = useState<"All" | "PDF" | "DOCX">("All");
  const [academicYearFilter, setAcademicYearFilter] = useState<string>("All");

  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);
  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [libraryMode, setLibraryMode] = useState<"saved" | "all" | null>(null);

  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [docPage, setDocPage] = useState(1);
  const [docZoom, setDocZoom] = useState(100);
  const [docFullscreen, setDocFullscreen] = useState(false);

  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoSpeed, setVideoSpeed] = useState<"0.75x" | "1x" | "1.25x" | "1.5x">("1x");
  const [videoProgressPct, setVideoProgressPct] = useState(25);
  const [seekTrackWidth, setSeekTrackWidth] = useState(280);

  const [localSavedIds, setLocalSavedIds] = useState<Record<string, boolean>>({});
  const [toastText, setToastText] = useState<string | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;

  const tabTransition = useSmoothKeyTransition(activeTab, 8);

  const mergedSavedMap = useMemo(
    () => ({ ...localSavedIds, ...savedIds }),
    [localSavedIds, savedIds],
  );

  const showToast = (msg: string) => {
    setToastText(msg);
  };

  useEffect(() => {
    if (!toastText) {
      toastAnim.setValue(0);
      return;
    }
    Animated.timing(toastAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
    const timer = setTimeout(() => {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start(() => setToastText(null));
    }, 2200);
    return () => clearTimeout(timer);
  }, [toastAnim, toastText]);

  const normalizedResources = useMemo<NormalizedResource[]>(() => {
    return resources.map((item, idx) => {
      const kind = inferResourceKind(item);
      const subject = (item.subjectName ?? item.subject ?? "General").trim() || "General";
      const extUpper = (item.fileExtension ?? "").trim().toUpperCase();
      const formatLabel =
        extUpper === "DOCX" || extUpper === "DOC"
          ? extUpper
          : kind === "Video"
            ? "MP4"
            : kind === "Notes" && !extUpper
              ? "NOTE"
              : "PDF";
      const badgeLabel =
        kind === "Video"
          ? "VID"
          : kind === "Worksheet"
            ? "WS"
            : kind === "Notes"
              ? "NOTE"
              : formatLabel === "DOCX"
                ? "DOC"
                : "PDF";
      const sizeBytes = item.fileSizeBytes ?? 1_500_000;
      const uploadedAtMs = item.uploadedAt ? new Date(item.uploadedAt).getTime() : 0;
      const chapter =
        item.folderName?.trim() ||
        (item.className ? `${item.className} • ${subject}` : subject);
      const durationSeconds =
        item.durationSeconds && item.durationSeconds > 0
          ? item.durationSeconds
          : kind === "Video"
            ? 780
            : 0;
      const durationLabel =
        durationSeconds > 0 ? formatDurationSeconds(durationSeconds) : "12:00";

      const description =
        item.description?.trim() ||
        item.noteContent?.trim() ||
        `${subject} study material for ${item.className || "student"} prepared by ${
          item.uploadedByName || "faculty"
        }.`;

      const sampleQuestions = item.noteContent
        ? item.noteContent
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 4)
        : [
            `Review key definitions and formulas in ${chapter}.`,
            `Solve the practice problems carefully showing step-by-step work.`,
          ];

      return {
        id: item.id,
        raw: item,
        title: item.title,
        subject,
        kind,
        chapter,
        teacher: item.uploadedByName || t("common.teacher"),
        dateLabel: formatUploadDate(item.uploadedAt, locale),
        uploadedAtMs: Number.isFinite(uploadedAtMs) ? uploadedAtMs : idx,
        formatLabel,
        badgeLabel,
        sizeBytes,
        sizeLabel:
          kind === "Video"
            ? `${durationLabel} min`
            : formatBytesLabel(item.fileSizeBytes, kind),
        durationSeconds,
        durationLabel,
        academicYear:
          item.academicYear?.trim() || selectedChild?.currentAcademicYear || "2026–2027",
        pagesCount: kind === "Worksheet" ? 4 : kind === "Notes" ? 6 : 10,
        questionsCount: Math.max(10, Math.min(30, sampleQuestions.length * 5 + 10)),
        description,
        noteContent: item.noteContent ?? null,
        sampleQuestions,
        thumbnailUrl: item.thumbnailUrl ?? null,
        externalUrl: item.externalUrl ?? item.url ?? null,
        recommended: idx < 3 || Boolean(item.downloadCount && item.downloadCount > 5),
        pdfVariant: idx % 2 === 1 ? "purple" : "red",
      };
    });
  }, [locale, resources, selectedChild?.currentAcademicYear, t]);

  const activeDoc = useMemo(
    () => normalizedResources.find((r) => r.id === activeDocId) ?? null,
    [activeDocId, normalizedResources],
  );
  const activeVideo = useMemo(
    () => normalizedResources.find((r) => r.id === activeVideoId) ?? null,
    [activeVideoId, normalizedResources],
  );

  // Playback timer while video modal is open & playing
  useEffect(() => {
    if (!activeVideoId || !videoPlaying) return;
    const speedMultiplier =
      videoSpeed === "0.75x"
        ? 0.75
        : videoSpeed === "1.25x"
          ? 1.25
          : videoSpeed === "1.5x"
            ? 1.5
            : 1;
    const total = Math.max(60, activeVideo?.durationSeconds || 780);
    const interval = setInterval(() => {
      setVideoProgressPct((prev) => {
        const delta = (100 / total) * speedMultiplier;
        const next = prev + delta;
        return next >= 100 ? 0 : next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeVideo?.durationSeconds, activeVideoId, videoPlaying, videoSpeed]);

  useHardwareBack(() => {
    if (activeVideoId) {
      setActiveVideoId(null);
      return true;
    }
    if (activeDocId) {
      setActiveDocId(null);
      return true;
    }
    if (libraryMode) {
      setLibraryMode(null);
      return true;
    }
    if (filterSheetOpen) {
      setFilterSheetOpen(false);
      return true;
    }
    if (sortDropdownOpen) {
      setSortDropdownOpen(false);
      return true;
    }
    if (studentDropdownOpen) {
      setStudentDropdownOpen(false);
      return true;
    }
    if (activeTab !== "all") {
      setActiveTab("all");
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  const subjectCards = useMemo(() => {
    const dynamicSubjects = new Set<string>(CANONICAL_SUBJECTS);
    for (const r of normalizedResources) {
      if (r.subject) dynamicSubjects.add(r.subject);
    }

    const scopeResources = normalizedResources.filter((r) => {
      if (activeTab === "pdf") return r.kind === "PDF";
      if (activeTab === "notes") return r.kind === "Notes";
      if (activeTab === "videos") return r.kind === "Video";
      if (activeTab === "worksheets") return r.kind === "Worksheet";
      return true;
    });

    return Array.from(dynamicSubjects).map((subject) => {
      const count = scopeResources.filter(
        (r) => r.subject.toLowerCase() === subject.toLowerCase(),
      ).length;
      return {
        subject,
        displayName: resolveSubjectDisplayName(subject, t),
        count,
        palette: resolveSubjectPalette(subject, tokens),
      };
    });
  }, [activeTab, normalizedResources, t, tokens]);

  const tabResources = useMemo(() => {
    return normalizedResources.filter((r) => {
      if (activeTab === "pdf") return r.kind === "PDF";
      if (activeTab === "notes") return r.kind === "Notes";
      if (activeTab === "videos") return r.kind === "Video";
      if (activeTab === "worksheets") return r.kind === "Worksheet";
      return true;
    });
  }, [activeTab, normalizedResources]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tabResources.filter((r) => {
      if (
        subjectFilter !== "All" &&
        r.subject.toLowerCase() !== subjectFilter.toLowerCase()
      ) {
        return false;
      }
      if (activeTab === "videos" && durationFilter !== "All") {
        if (durationFilter === "short" && r.durationSeconds >= 720) return false;
        if (
          durationFilter === "medium" &&
          (r.durationSeconds < 720 || r.durationSeconds > 1200)
        ) {
          return false;
        }
      }
      if (activeTab === "worksheets") {
        if (formatFilter !== "All" && r.formatLabel !== formatFilter) return false;
        if (academicYearFilter !== "All" && r.academicYear !== academicYearFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q) ||
        r.chapter.toLowerCase().includes(q) ||
        r.teacher.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === "oldest") return a.uploadedAtMs - b.uploadedAtMs;
      if (sortOrder === "az") return a.title.localeCompare(b.title);
      if (sortOrder === "za") return b.title.localeCompare(a.title);
      if (sortOrder === "smallest") return a.sizeBytes - b.sizeBytes;
      if (sortOrder === "largest") return b.sizeBytes - a.sizeBytes;
      if (sortOrder === "shortest") return a.durationSeconds - b.durationSeconds;
      if (sortOrder === "longest") return b.durationSeconds - a.durationSeconds;
      return b.uploadedAtMs - a.uploadedAtMs;
    });
  }, [
    academicYearFilter,
    activeTab,
    durationFilter,
    formatFilter,
    searchQuery,
    sortOrder,
    subjectFilter,
    tabResources,
  ]);

  const recommendedList = useMemo(() => {
    const pool = filteredList.length > 0 ? filteredList : tabResources;
    const picked = pool.filter((r) => r.recommended);
    return (picked.length > 0 ? picked : pool).slice(0, 6);
  }, [filteredList, tabResources]);

  const savedItems = useMemo(
    () => normalizedResources.filter((r) => Boolean(mergedSavedMap[r.id])),
    [mergedSavedMap, normalizedResources],
  );

  const savedCountForCurrentTab = useMemo(() => {
    if (activeTab === "all") return savedItems.length;
    return tabResources.filter((r) => Boolean(mergedSavedMap[r.id])).length;
  }, [activeTab, mergedSavedMap, savedItems.length, tabResources]);

  const libraryItems = useMemo(() => {
    const base = activeTab === "all" ? normalizedResources : tabResources;
    if (libraryMode === "saved") {
      return base.filter((r) => Boolean(mergedSavedMap[r.id]));
    }
    return base;
  }, [activeTab, libraryMode, mergedSavedMap, normalizedResources, tabResources]);

  const handleToggleSave = (res: NormalizedResource) => {
    const next = !mergedSavedMap[res.id];
    setLocalSavedIds((prev) => ({ ...prev, [res.id]: next }));
    onToggleBookmark?.(res.id, next);
    showToast(next ? t("resources.savedToast") : t("resources.removedToast"));
  };

  const handleOpenResource = (res: NormalizedResource) => {
    if (res.kind === "Video") {
      setActiveVideoId(res.id);
      setVideoPlaying(true);
      setVideoProgressPct(22);
      setVideoSpeed("1x");
    } else {
      setDocPage(1);
      setDocZoom(100);
      setDocFullscreen(false);
      setActiveDocId(res.id);
    }
  };

  const handleTriggerDownload = async (res: NormalizedResource) => {
    if (res.kind === "Video") {
      handleOpenResource(res);
      return;
    }
    showToast(t("resources.downloadingToast", { title: res.title }));
    if (onDownloadResource) {
      await onDownloadResource(res.raw);
    }
    showToast(t("resources.downloadedToast", { title: res.title }));
  };

  const handleResetFilters = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSubjectFilter("All");
    setSearchQuery("");
    setSortOrder("newest");
    setDurationFilter("All");
    setFormatFilter("All");
    setAcademicYearFilter("All");
    setFilterSheetOpen(false);
    setSortDropdownOpen(false);
  };

  const handleSelectTab = (tab: ResourcesTabKey) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setActiveTab(tab);
    setSortDropdownOpen(false);
    setSortOrder("newest");
  };

  const handleToggleSubject = (subject: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSubjectFilter((prev) =>
      prev.toLowerCase() === subject.toLowerCase() ? "All" : subject,
    );
  };

  const sortOptionsForTab = useMemo(() => {
    const base: Array<{ key: ResourceSortKey; label: string; short: string }> = [
      { key: "newest", label: t("resources.sortNewest"), short: t("resources.sortNewestShort") },
      { key: "oldest", label: t("resources.sortOldest"), short: t("resources.sortOldestShort") },
      { key: "az", label: t("resources.sortAz"), short: t("resources.sortAzShort") },
      { key: "za", label: t("resources.sortZa"), short: t("resources.sortZaShort") },
    ];
    if (activeTab === "videos") {
      base.push(
        { key: "shortest", label: t("resources.sortShortest"), short: t("resources.sortShortestShort") },
        { key: "longest", label: t("resources.sortLongest"), short: t("resources.sortLongestShort") },
      );
    } else if (activeTab === "worksheets") {
      base.push(
        { key: "smallest", label: t("resources.sortSmallest"), short: t("resources.sortSmallestShort") },
        { key: "largest", label: t("resources.sortLargest"), short: t("resources.sortLargestShort") },
      );
    }
    return base;
  }, [activeTab, t]);

  const currentSortShort =
    sortOptionsForTab.find((opt) => opt.key === sortOrder)?.short ??
    t("resources.sortNewestShort");

  const tabsConfig: Array<{ key: ResourcesTabKey; label: string }> = [
    { key: "all", label: t("resources.tabAll") },
    { key: "pdf", label: t("resources.tabPdf") },
    { key: "notes", label: t("resources.tabNotes") },
    { key: "videos", label: t("resources.tabVideos") },
    { key: "worksheets", label: t("resources.tabWorksheets") },
  ];

  const getBadgeStyle = (res: NormalizedResource) => {
    if (res.kind === "Video") return tokens.badgeVideoBlue;
    if (res.kind === "Worksheet") return tokens.badgeWorksheetGreen;
    if (res.kind === "Notes" || res.pdfVariant === "purple") return tokens.badgePdfPurple;
    return tokens.badgePdfRed;
  };

  const renderSectionHeaderWithSort = (
    icon: React.ReactNode,
    headingText: string,
  ) => (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionHeaderLeft}>
        {icon}
        <Text
          numberOfLines={1}
          style={[styles.sectionTitle, { color: tokens.textPrimary }]}
        >
          {headingText}
        </Text>
      </View>

      <View style={styles.sortAnchor}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("resources.filterSortLabel")}
          onPress={() => setSortDropdownOpen((v) => !v)}
          style={styles.sortToggleBtn}
        >
          <Text style={[styles.sortToggleText, { color: tokens.textAccent }]}>
            {`${t("resources.sortPrefix")} ${currentSortShort}`}
          </Text>
          <ChevronDown size={15} color={tokens.textAccent} />
        </Pressable>

        {sortDropdownOpen ? (
          <View
            style={[
              styles.sortDropdownMenu,
              {
                backgroundColor: tokens.modalBg,
                borderColor: tokens.cardBorder,
              },
            ]}
          >
            {sortOptionsForTab.map((opt) => {
              const selected = opt.key === sortOrder;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => {
                    setSortOrder(opt.key);
                    setSortDropdownOpen(false);
                  }}
                  style={[
                    styles.sortOptionRow,
                    selected && { backgroundColor: tokens.actionBtnBg },
                  ]}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      {
                        color: selected ? tokens.textPurple : tokens.textPrimary,
                        fontWeight: selected ? "700" : "500",
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );

  const renderEmptyState = (isLibraryZero = false) => (
    <View style={styles.emptyBox}>
      <Search size={28} color={tokens.textPurple} />
      <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
        {isLibraryZero
          ? t("resources.noResourcesAvailable")
          : t("resources.noResultsTitle")}
      </Text>
      {!isLibraryZero ? (
        <>
          <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
            {t("resources.noResultsBody")}
          </Text>
          <Pressable onPress={handleResetFilters} style={styles.resetPillWrap}>
            <LinearGradient
              colors={tokens.activeTabGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.resetPillGradient}
            >
              <Text style={styles.resetPillText}>{t("resources.resetFilters")}</Text>
            </LinearGradient>
          </Pressable>
        </>
      ) : null}
    </View>
  );

  const renderAllTab = () => (
    <View style={styles.tabBodyGap}>
      {/* Recently Added */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderLeft}>
            <Clock size={19} color={tokens.textPurple} />
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {t("resources.recentlyAdded")}
            </Text>
          </View>
          <Pressable
            onPress={() => setLibraryMode("all")}
            style={styles.viewAllBtn}
          >
            <Text style={[styles.viewAllText, { color: tokens.textAccent }]}>
              {t("resources.viewAll")}
            </Text>
            <ArrowRight size={14} color={tokens.textAccent} />
          </Pressable>
        </View>

        {filteredList.length === 0 ? (
          renderEmptyState(normalizedResources.length === 0)
        ) : (
          <View style={styles.rowsGap}>
            {filteredList.slice(0, 6).map((item) => {
              const saved = Boolean(mergedSavedMap[item.id]);
              const badge = getBadgeStyle(item);
              const isBusy = downloadingId === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleOpenResource(item)}
                  style={({ pressed }) => [
                    styles.resItemRow,
                    {
                      backgroundColor: tokens.itemBg,
                      borderColor: tokens.itemBorder,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={[styles.squareBadge, { backgroundColor: badge.bg }]}>
                    {item.kind === "Video" ? (
                      <PlayCircle size={19} color={badge.fg} />
                    ) : (
                      <Text style={[styles.squareBadgeText, { color: badge.fg }]}>
                        {item.badgeLabel}
                      </Text>
                    )}
                  </View>

                  <View style={styles.rowCenterCol}>
                    <Text
                      numberOfLines={2}
                      style={[styles.itemTitle, { color: tokens.textPrimary }]}
                    >
                      {item.title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.itemMetaText, { color: tokens.textMuted }]}
                    >
                      {`${resolveSubjectDisplayName(item.subject, t)} • ${item.dateLabel} • ${item.sizeLabel}`}
                    </Text>
                  </View>

                  <View style={styles.rowActionsWrap}>
                    <Pressable
                      accessibilityLabel={`${t("resources.bookmarkBtn")} ${item.title}`}
                      onPress={() => handleToggleSave(item)}
                      style={styles.iconCircleGhost}
                    >
                      <Bookmark
                        size={17}
                        color={saved ? tokens.textPurple : tokens.textPrimary}
                        fill={saved ? tokens.textPurple : "transparent"}
                      />
                    </Pressable>

                    {item.kind === "Video" ? (
                      <Pressable
                        accessibilityLabel={`${t("resources.playVideoBtn")} ${item.title}`}
                        onPress={() => handleOpenResource(item)}
                      >
                        <LinearGradient
                          colors={tokens.playBtnGradient}
                          style={styles.actionCircleBtn}
                        >
                          <Play size={15} color="#FFFFFF" fill="#FFFFFF" />
                        </LinearGradient>
                      </Pressable>
                    ) : (
                      <Pressable
                        accessibilityLabel={`${t("resources.downloadBtn")} ${item.title}`}
                        disabled={isBusy}
                        onPress={() => void handleTriggerDownload(item)}
                        style={[
                          styles.actionCircleBtn,
                          { backgroundColor: tokens.actionBtnBg, opacity: isBusy ? 0.55 : 1 },
                        ]}
                      >
                        <Download size={16} color={tokens.actionBtnFg} />
                      </Pressable>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {/* Recommended for You */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
        ]}
      >
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderLeft}>
            <Star size={19} color={tokens.textPurple} fill={tokens.textPurple} />
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {t("resources.recommendedForYou")}
            </Text>
          </View>
          <Pressable
            onPress={() => setLibraryMode("all")}
            style={styles.viewAllBtn}
          >
            <Text style={[styles.viewAllText, { color: tokens.textAccent }]}>
              {t("resources.viewAll")}
            </Text>
            <ArrowRight size={14} color={tokens.textAccent} />
          </Pressable>
        </View>

        {recommendedList.length === 0 ? (
          renderEmptyState(true)
        ) : (
          <View style={styles.recommendedGrid}>
            {recommendedList.slice(0, 3).map((item) => {
              const saved = Boolean(mergedSavedMap[item.id]);
              const pal = resolveSubjectPalette(item.subject, tokens);
              const badge = getBadgeStyle(item);
              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleOpenResource(item)}
                  style={({ pressed }) => [
                    styles.recCard,
                    {
                      backgroundColor: tokens.itemBg,
                      borderColor: tokens.itemBorder,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={styles.recThumbWrap}>
                    {item.thumbnailUrl ? (
                      <Image
                        source={{ uri: item.thumbnailUrl }}
                        alt={item.title}
                        style={styles.recThumbImage}
                      />
                    ) : (
                      <LinearGradient
                        colors={pal.gradient}
                        style={styles.recThumbArt}
                      >
                        {renderSubjectIcon(item.subject, pal.icon, 24)}
                      </LinearGradient>
                    )}
                    <Pressable
                      accessibilityLabel={`${t("resources.bookmarkBtn")} ${item.title}`}
                      onPress={() => handleToggleSave(item)}
                      style={[
                        styles.recFloatBookmark,
                        { backgroundColor: tokens.cardBg },
                      ]}
                    >
                      <Bookmark
                        size={13}
                        color={saved ? tokens.textPurple : tokens.textPrimary}
                        fill={saved ? tokens.textPurple : "transparent"}
                      />
                    </Pressable>
                  </View>

                  <Text
                    numberOfLines={2}
                    style={[styles.recCardTitle, { color: tokens.textPrimary }]}
                  >
                    {item.title}
                  </Text>

                  <View style={styles.recFooterRow}>
                    <View style={[styles.recFormatPill, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.recFormatText, { color: badge.fg }]}>
                        {item.badgeLabel}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.recSizeText, { color: tokens.textMuted }]}
                    >
                      {item.kind === "Video" ? item.durationLabel : item.sizeLabel}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );

  const renderSpecializedListTab = (
    heading: string,
    headerIcon: React.ReactNode,
    kindMode: "pdf" | "notes" | "videos" | "worksheets",
  ) => (
    <View
      style={[
        styles.sectionCard,
        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
      ]}
    >
      {renderSectionHeaderWithSort(headerIcon, heading)}

      {filteredList.length === 0 ? (
        renderEmptyState(tabResources.length === 0)
      ) : (
        <View style={styles.rowsGap}>
          {filteredList.map((item) => {
            const saved = Boolean(mergedSavedMap[item.id]);
            const pal = resolveSubjectPalette(item.subject, tokens);
            const isBusy = downloadingId === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => handleOpenResource(item)}
                style={({ pressed }) => [
                  styles.resItemRow,
                  {
                    backgroundColor: tokens.itemBg,
                    borderColor: tokens.itemBorder,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                {kindMode === "pdf" ? (
                  <View
                    style={[
                      styles.pdfTallBadge,
                      { backgroundColor: tokens.badgePdfRed.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pdfTallBadgeText,
                        { color: tokens.badgePdfRed.fg },
                      ]}
                    >
                      PDF
                    </Text>
                  </View>
                ) : kindMode === "notes" ? (
                  <LinearGradient
                    colors={tokens.notebookBox.gradient}
                    style={[
                      styles.notebookBox,
                      { borderColor: tokens.notebookBox.border },
                    ]}
                  >
                    <BookOpen size={22} color={tokens.notebookBox.icon} />
                  </LinearGradient>
                ) : kindMode === "worksheets" ? (
                  <LinearGradient
                    colors={pal.gradient}
                    style={styles.worksheetThumbBox}
                  >
                    <WorksheetChecklistSvg />
                  </LinearGradient>
                ) : (
                  <View style={styles.videoThumbBox}>
                    {item.thumbnailUrl ? (
                      <Image
                        source={{ uri: item.thumbnailUrl }}
                        alt={item.title}
                        style={styles.videoThumbImg}
                      />
                    ) : (
                      <LinearGradient
                        colors={tokens.headerGradient}
                        style={styles.videoThumbImg}
                      />
                    )}
                    <View style={styles.videoThumbOverlay}>
                      <View style={styles.videoThumbPlayCircle}>
                        <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
                      </View>
                    </View>
                    <View style={styles.videoDurationTag}>
                      <Text style={styles.videoDurationText}>{item.durationLabel}</Text>
                    </View>
                  </View>
                )}

                <View style={styles.rowCenterCol}>
                  <Text
                    numberOfLines={2}
                    style={[styles.itemTitle, { color: tokens.textPrimary }]}
                  >
                    {item.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.itemSubChapter, { color: tokens.textMuted }]}
                  >
                    {`${resolveSubjectDisplayName(item.subject, t)} • ${item.chapter}`}
                  </Text>
                  <View style={styles.inlineDateMeta}>
                    <Calendar size={12} color={tokens.textMuted} />
                    <Text
                      numberOfLines={1}
                      style={[styles.itemMetaText, { color: tokens.textMuted }]}
                    >
                      {`${item.dateLabel} • ${
                        kindMode === "videos" ? `${item.durationLabel} min` : item.sizeLabel
                      }`}
                    </Text>
                  </View>
                </View>

                <View style={styles.rowActionsWrap}>
                  <Pressable
                    accessibilityLabel={`${t("resources.bookmarkBtn")} ${item.title}`}
                    onPress={() => handleToggleSave(item)}
                    style={styles.iconCircleGhost}
                  >
                    <Bookmark
                      size={17}
                      color={saved ? tokens.textPurple : tokens.textPrimary}
                      fill={saved ? tokens.textPurple : "transparent"}
                    />
                  </Pressable>

                  {(kindMode === "pdf" || kindMode === "notes") ? (
                    <View
                      style={[
                        styles.verticalDivider,
                        { backgroundColor: tokens.divider },
                      ]}
                    />
                  ) : null}

                  {kindMode === "videos" ? (
                    <Pressable
                      accessibilityLabel={`${t("resources.playVideoBtn")} ${item.title}`}
                      onPress={() => handleOpenResource(item)}
                    >
                      <LinearGradient
                        colors={tokens.playBtnGradient}
                        style={styles.actionCircleBtn}
                      >
                        <Play size={15} color="#FFFFFF" fill="#FFFFFF" />
                      </LinearGradient>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityLabel={`${t("resources.downloadBtn")} ${item.title}`}
                      disabled={isBusy}
                      onPress={() => void handleTriggerDownload(item)}
                      style={[
                        styles.actionCircleBtn,
                        { backgroundColor: tokens.actionBtnBg, opacity: isBusy ? 0.55 : 1 },
                      ]}
                    >
                      <Download size={16} color={tokens.actionBtnFg} />
                    </Pressable>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );

  const savedModalTitle = useMemo(() => {
    const count = libraryItems.length;
    if (libraryMode === "all") {
      return t("resources.allLibraryTitle", { count });
    }
    if (activeTab === "pdf") return t("resources.savedPdfsTitle", { count });
    if (activeTab === "notes") return t("resources.savedNotesTitle", { count });
    if (activeTab === "videos") return t("resources.savedVideosTitle", { count });
    if (activeTab === "worksheets") {
      return t("resources.savedWorksheetsTitle", { count });
    }
    return t("resources.savedResourcesTitle", { count });
  }, [activeTab, libraryItems.length, libraryMode, t]);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={tokens.canvasGradient}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#FFFFFF"
            />
          ) : undefined
        }
      >
        {/* Cosmic Header */}
        <LinearGradient
          colors={tokens.headerGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.headerContainer}
        >
          <Svg
            viewBox="0 0 390 220"
            preserveAspectRatio="none"
            style={styles.waveSvg}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id="resHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#00CFFF" stopOpacity="0.72" />
                <Stop offset="50%" stopColor="#D83BFF" stopOpacity="0.88" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.85" />
              </SvgLinearGradient>
            </Defs>
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105 L 390 220 L 0 220 Z"
              fill="#813BFF"
              fillOpacity="0.22"
            />
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105"
              fill="none"
              stroke="url(#resHdrWave)"
              strokeWidth="1.8"
            />
          </Svg>

          <SafeAreaView edges={["top"]}>
            <View style={styles.topAppBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={onOpenMenu ? t("common.menu") : t("common.back")}
                onPress={onOpenMenu ?? onBack}
                style={({ pressed }) => [
                  styles.menuBtn,
                  { opacity: pressed ? 0.72 : 1 },
                ]}
              >
                <Menu size={24} color="#FFFFFF" />
              </Pressable>

              <View style={styles.topRightActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("notifications.title")}
                  onPress={onOpenNotifications}
                  style={({ pressed }) => [
                    styles.headerActionCircle,
                    { opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Bell size={18} color="#FFFFFF" />
                  {unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
                </Pressable>
              </View>
            </View>

            <View style={styles.welcomeRow}>
              <View style={styles.welcomeLeft}>
                <Text style={styles.greetingText}>{t(resolveGreetingKey())}</Text>
                <Text numberOfLines={1} style={styles.guardianNameText}>
                  {guardianName}
                </Text>
                <Text style={styles.roleLabelText}>{roleLabel}</Text>
              </View>
              <View style={styles.illustrationWrap}>
                <StudyLaptopIllustrationSvg />
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Overlapping Child Switcher Card */}
        {selectedChild ? (
          <View style={styles.overlapWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("dashboard.selectChild")}
              onPress={() => {
                if (childrenList.length > 1) {
                  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  setStudentDropdownOpen((v) => !v);
                }
              }}
              style={[
                styles.studentGlassCard,
                {
                  backgroundColor: tokens.glassCardBg,
                  borderColor: tokens.glassCardBorder,
                },
              ]}
            >
              <View style={styles.studentRowLeft}>
                {selectedChild.photoUrl ? (
                  <Image
                    source={{ uri: selectedChild.photoUrl }}
                    alt={selectedChild.studentName}
                    style={styles.studentAvatarImg}
                  />
                ) : (
                  <LinearGradient
                    colors={["#813BFF", "#1535D9"]}
                    style={styles.studentAvatarFallback}
                  >
                    <Text style={styles.studentAvatarInitials}>
                      {getInitials(selectedChild.studentName)}
                    </Text>
                  </LinearGradient>
                )}

                <View style={styles.studentTextCol}>
                  <Text
                    numberOfLines={1}
                    style={[styles.studentName, { color: tokens.textPrimary }]}
                  >
                    {selectedChild.studentName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.studentMeta, { color: tokens.textMuted }]}
                  >
                    {`${selectedChild.currentGrade} • ${t("dashboard.section")} ${
                      selectedChild.currentSection || "A"
                    }`}
                  </Text>
                </View>
              </View>

              {childrenList.length > 1 ? (
                <ChevronDown
                  size={20}
                  color={tokens.textPrimary}
                  style={{
                    transform: [{ rotate: studentDropdownOpen ? "180deg" : "0deg" }],
                  }}
                />
              ) : null}
            </Pressable>

            {studentDropdownOpen && childrenList.length > 1 ? (
              <View
                style={[
                  styles.studentDropdown,
                  {
                    backgroundColor: tokens.cardBg,
                    borderColor: tokens.cardBorder,
                  },
                ]}
              >
                {childrenList.map((ward) => {
                  const active =
                    ward.studentId === (selectedChildId ?? selectedChild.id);
                  return (
                    <Pressable
                      key={ward.studentId}
                      onPress={() => {
                        setStudentDropdownOpen(false);
                        setSubjectFilter("All");
                        onSelectChild?.(ward.studentId);
                      }}
                      style={[
                        styles.wardOptionRow,
                        active && { backgroundColor: tokens.actionBtnBg },
                      ]}
                    >
                      <View>
                        <Text
                          style={[
                            styles.wardOptionName,
                            { color: tokens.textPrimary },
                          ]}
                        >
                          {ward.studentName}
                        </Text>
                        <Text
                          style={[styles.wardOptionSub, { color: tokens.textAccent }]}
                        >
                          {`${ward.grade} • ${t("dashboard.section")} ${ward.section}`}
                        </Text>
                      </View>
                      {active ? (
                        <CheckCircle2 size={18} color={tokens.textPurple} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Main Content */}
        <Animated.View style={[styles.bodyContainer, focusEntrance]}>
          {/* Heading Row + Saved Count Pill */}
          <View style={styles.pageTitleRow}>
            <View style={styles.pageTitleLeft}>
              <BookOpen size={24} color={tokens.textAccent} />
              <Text style={[styles.pageTitleText, { color: tokens.textPrimary }]}>
                {t("resources.title")}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("resources.savedResourcesTitle", {
                count: savedCountForCurrentTab,
              })}
              onPress={() => setLibraryMode("saved")}
              style={[
                styles.savedPillBtn,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
              ]}
            >
              <Bookmark
                size={15}
                color={tokens.textPurple}
                fill={tokens.textPurple}
              />
              <Text style={[styles.savedCountText, { color: tokens.textAccent }]}>
                {savedCountForCurrentTab}
              </Text>
            </Pressable>
          </View>

          {errorMessage ? (
            <View
              style={[
                styles.errorCard,
                { backgroundColor: tokens.badgePdfRed.bg },
              ]}
            >
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          {loading ? (
            <ResourcesSkeleton mode={mode} />
          ) : (
            <>
              {/* Search Bar + Filter Button */}
              <View style={styles.searchRow}>
                <View
                  style={[
                    styles.searchPill,
                    {
                      backgroundColor: tokens.cardBg,
                      borderColor: tokens.cardBorder,
                    },
                  ]}
                >
                  <Search size={17} color={tokens.textPrimary} />
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder={t("resources.searchPlaceholder")}
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.searchInput,
                      { color: tokens.textPrimary },
                      Platform.OS === "web"
                        ? ({ outlineStyle: "none" } as object)
                        : null,
                    ]}
                  />
                  {searchQuery.length > 0 ? (
                    <Pressable onPress={() => setSearchQuery("")}>
                      <X size={16} color={tokens.textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("resources.filterTitle")}
                  onPress={() => setFilterSheetOpen(true)}
                  style={[
                    styles.filterCircleBtn,
                    {
                      backgroundColor: tokens.cardBg,
                      borderColor: tokens.cardBorder,
                    },
                  ]}
                >
                  <Filter size={18} color={tokens.textAccent} />
                </Pressable>
              </View>

              {/* Resource Type Filter Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.typeTabsRow}
              >
                {tabsConfig.map((tab) => {
                  const active = activeTab === tab.key;
                  return active ? (
                    <Pressable key={tab.key} onPress={() => handleSelectTab(tab.key)}>
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.tabPillActive}
                      >
                        <Text style={styles.tabTextActive}>{tab.label}</Text>
                      </LinearGradient>
                    </Pressable>
                  ) : (
                    <Pressable
                      key={tab.key}
                      onPress={() => handleSelectTab(tab.key)}
                      style={[
                        styles.tabPillIdle,
                        {
                          backgroundColor: tokens.cardBg,
                          borderColor: tokens.cardBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Subject Categories Horizontal Scroll */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.subjectsRow}
              >
                {subjectCards.map((sub) => {
                  const active =
                    subjectFilter.toLowerCase() === sub.subject.toLowerCase();
                  return (
                    <Pressable
                      key={sub.subject}
                      onPress={() => handleToggleSubject(sub.subject)}
                      style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
                    >
                      <LinearGradient
                        colors={sub.palette.gradient}
                        style={[
                          styles.subjectCard,
                          active && {
                            borderWidth: 2,
                            borderColor: tokens.subjectActiveRing,
                          },
                        ]}
                      >
                        {renderSubjectIcon(sub.subject, sub.palette.icon, 21)}
                        <Text
                          numberOfLines={2}
                          style={[styles.subjectCardName, { color: sub.palette.fg }]}
                        >
                          {sub.displayName}
                        </Text>
                        <Text
                          style={[
                            styles.subjectCardCount,
                            { color: sub.palette.countFg },
                          ]}
                        >
                          {`(${sub.count})`}
                        </Text>
                      </LinearGradient>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Active Tab Content */}
              <Animated.View style={tabTransition}>
                {activeTab === "all"
                  ? renderAllTab()
                  : activeTab === "pdf"
                    ? renderSpecializedListTab(
                        t("resources.pdfHeading", { count: filteredList.length }),
                        <FileText size={19} color={tokens.badgePdfRed.bg} />,
                        "pdf",
                      )
                    : activeTab === "notes"
                      ? renderSpecializedListTab(
                          t("resources.notesHeading", { count: filteredList.length }),
                          <BookOpen size={19} color={tokens.textPurple} />,
                          "notes",
                        )
                      : activeTab === "videos"
                        ? renderSpecializedListTab(
                            t("resources.videosHeading", { count: filteredList.length }),
                            <PlayCircle size={19} color={tokens.textPurple} />,
                            "videos",
                          )
                        : renderSpecializedListTab(
                            t("resources.worksheetsHeading", {
                              count: filteredList.length,
                            }),
                            <FileText size={19} color={tokens.textAccent} />,
                            "worksheets",
                          )}
              </Animated.View>
            </>
          )}
        </Animated.View>
      </ScrollView>

      {/* In-App Document / PDF / Notes / Worksheet Preview Modal */}
      <Modal
        visible={Boolean(activeDoc)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveDocId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              docFullscreen && styles.modalSheetFullscreen,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            {activeDoc ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalHeaderRow}>
                  <View style={styles.modalHeaderTitles}>
                    <Text style={[styles.modalEyebrow, { color: tokens.textPurple }]}>
                      {resolveSubjectDisplayName(activeDoc.subject, t)}
                    </Text>
                    <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                      {activeDoc.title}
                    </Text>
                  </View>

                  <View style={styles.modalHeaderIcons}>
                    {activeDoc.kind === "Worksheet" ? (
                      <Pressable
                        onPress={() => setDocFullscreen((v) => !v)}
                        style={styles.modalCloseBtn}
                      >
                        {docFullscreen ? (
                          <Minimize2 size={18} color={tokens.textPrimary} />
                        ) : (
                          <Maximize2 size={18} color={tokens.textPrimary} />
                        )}
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => setActiveDocId(null)}
                      style={styles.modalCloseBtn}
                    >
                      <X size={20} color={tokens.textPrimary} />
                    </Pressable>
                  </View>
                </View>

                {/* Document Preview Frame */}
                <View
                  style={[
                    styles.previewFrame,
                    {
                      backgroundColor: tokens.previewSurfaceBg,
                      borderColor: tokens.itemBorder,
                    },
                  ]}
                >
                  <View style={styles.previewToolbar}>
                    <Text style={[styles.previewToolbarTitle, { color: tokens.textPrimary }]}>
                      {activeDoc.kind === "PDF"
                        ? t("resources.inAppPdfViewer")
                        : activeDoc.kind === "Notes"
                          ? t("resources.inAppNotesViewer")
                          : activeDoc.kind === "Worksheet"
                            ? t("resources.worksheetPreviewLabel", {
                                format: activeDoc.formatLabel,
                              })
                            : t("resources.inAppDocViewer")}
                    </Text>

                    {activeDoc.kind === "Worksheet" ? (
                      <View style={styles.zoomControls}>
                        <Pressable
                          onPress={() => setDocZoom((z) => Math.max(80, z - 10))}
                          style={[
                            styles.zoomBtn,
                            {
                              backgroundColor: tokens.cardBg,
                              borderColor: tokens.cardBorder,
                            },
                          ]}
                        >
                          <Text style={[styles.zoomBtnText, { color: tokens.textPrimary }]}>
                            −
                          </Text>
                        </Pressable>
                        <Text style={[styles.zoomValueText, { color: tokens.textPrimary }]}>
                          {`${docZoom}%`}
                        </Text>
                        <Pressable
                          onPress={() => setDocZoom((z) => Math.min(130, z + 10))}
                          style={[
                            styles.zoomBtn,
                            {
                              backgroundColor: tokens.cardBg,
                              borderColor: tokens.cardBorder,
                            },
                          ]}
                        >
                          <Text style={[styles.zoomBtnText, { color: tokens.textPrimary }]}>
                            +
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Text style={[styles.previewPageStat, { color: tokens.textMuted }]}>
                        {t("resources.pageOf", {
                          current: docPage,
                          total: activeDoc.pagesCount,
                        })}
                      </Text>
                    )}
                  </View>

                  <View
                    style={[
                      styles.previewPaper,
                      {
                        backgroundColor: tokens.previewPaperBg,
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <View style={styles.previewPaperHeader}>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.previewChapterHeading,
                          {
                            color: tokens.textPrimary,
                            fontSize: Math.round(14 * (docZoom / 100)),
                          },
                        ]}
                      >
                        {activeDoc.chapter}
                      </Text>
                      {activeDoc.kind === "Worksheet" ? (
                        <Text
                          style={[
                            styles.previewQsBadge,
                            { color: tokens.textPurple },
                          ]}
                        >
                          {t("resources.questionsBadge", {
                            count: activeDoc.questionsCount,
                          })}
                        </Text>
                      ) : null}
                    </View>

                    <Text
                      style={[
                        styles.previewBodyText,
                        {
                          color: tokens.textMuted,
                          fontSize: Math.round(12.5 * (docZoom / 100)),
                        },
                      ]}
                    >
                      {activeDoc.description}
                    </Text>

                    {activeDoc.sampleQuestions.map((line, qIdx) => (
                      <View key={qIdx} style={styles.sampleQuestionRow}>
                        <Check size={14} color={tokens.textPurple} />
                        <Text
                          style={[
                            styles.sampleQuestionText,
                            {
                              color: tokens.textPrimary,
                              fontSize: Math.round(12 * (docZoom / 100)),
                            },
                          ]}
                        >
                          {line}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.paginationRow}>
                    <Pressable
                      disabled={docPage <= 1}
                      onPress={() => setDocPage((p) => Math.max(1, p - 1))}
                      style={[
                        styles.pageBtn,
                        {
                          backgroundColor: tokens.cardBg,
                          borderColor: tokens.cardBorder,
                          opacity: docPage <= 1 ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.pageBtnText, { color: tokens.textPrimary }]}>
                        {t("resources.prevPage")}
                      </Text>
                    </Pressable>

                    <Text style={[styles.pageIndicatorText, { color: tokens.textPrimary }]}>
                      {t("resources.pageOf", {
                        current: docPage,
                        total: activeDoc.pagesCount,
                      })}
                    </Text>

                    <Pressable
                      disabled={docPage >= activeDoc.pagesCount}
                      onPress={() =>
                        setDocPage((p) => Math.min(activeDoc.pagesCount, p + 1))
                      }
                      style={[
                        styles.pageBtn,
                        {
                          backgroundColor: tokens.cardBg,
                          borderColor: tokens.cardBorder,
                          opacity: docPage >= activeDoc.pagesCount ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.pageBtnText, { color: tokens.textPrimary }]}>
                        {t("resources.nextPage")}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {/* Metadata Box */}
                <View
                  style={[
                    styles.metaBox,
                    {
                      backgroundColor: tokens.previewSurfaceBg,
                      borderColor: tokens.itemBorder,
                    },
                  ]}
                >
                  <View style={styles.metaRow}>
                    <Text style={[styles.metaLabel, { color: tokens.textMuted }]}>
                      {t("resources.chapterLabel")}
                    </Text>
                    <Text style={[styles.metaVal, { color: tokens.textPrimary }]}>
                      {activeDoc.chapter}
                    </Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={[styles.metaLabel, { color: tokens.textMuted }]}>
                      {t("resources.teacherLabel")}
                    </Text>
                    <Text style={[styles.metaVal, { color: tokens.textPrimary }]}>
                      {activeDoc.teacher}
                    </Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={[styles.metaLabel, { color: tokens.textMuted }]}>
                      {t("resources.uploadedSizeLabel")}
                    </Text>
                    <Text style={[styles.metaVal, { color: tokens.textPrimary }]}>
                      {`${activeDoc.dateLabel} • ${activeDoc.sizeLabel}`}
                    </Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={[styles.metaLabel, { color: tokens.textMuted }]}>
                      {t("resources.academicYearLabel")}
                    </Text>
                    <Text style={[styles.metaVal, { color: tokens.textPrimary }]}>
                      {activeDoc.academicYear}
                    </Text>
                  </View>
                </View>

                {/* Action Buttons */}
                <View style={styles.modalActionsGrid}>
                  <Pressable
                    onPress={() => handleToggleSave(activeDoc)}
                    style={[
                      styles.modalOutlineBtn,
                      {
                        backgroundColor: tokens.cardBg,
                        borderColor: tokens.textPurple,
                      },
                    ]}
                  >
                    <Bookmark
                      size={16}
                      color={tokens.textAccent}
                      fill={
                        mergedSavedMap[activeDoc.id]
                          ? tokens.textPurple
                          : "transparent"
                      }
                    />
                    <Text
                      style={[
                        styles.modalOutlineBtnText,
                        { color: tokens.textAccent },
                      ]}
                    >
                      {mergedSavedMap[activeDoc.id]
                        ? t("resources.bookmarkedBtn")
                        : t("resources.bookmarkBtn")}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const docCopy = activeDoc;
                      setActiveDocId(null);
                      void handleTriggerDownload(docCopy);
                    }}
                    style={styles.modalPrimaryBtnWrap}
                  >
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.modalPrimaryBtn}
                    >
                      <Download size={16} color="#FFFFFF" />
                      <Text style={styles.modalPrimaryBtnText}>
                        {activeDoc.kind === "PDF"
                          ? t("resources.downloadPdfBtn")
                          : activeDoc.kind === "Notes"
                            ? t("resources.downloadNoteBtn")
                            : t("resources.downloadBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Dark Video Player Modal */}
      <Modal
        visible={Boolean(activeVideo)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveVideoId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.videoPlayerSheet,
              {
                backgroundColor: tokens.playerBg,
                borderColor: tokens.playerSurface,
              },
            ]}
          >
            {activeVideo ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalHeaderRow}>
                  <View style={styles.modalHeaderTitles}>
                    <Text
                      style={[styles.modalEyebrow, { color: tokens.playerAccent }]}
                    >
                      {resolveSubjectDisplayName(activeVideo.subject, t)}
                    </Text>
                    <Text style={[styles.modalTitle, { color: tokens.playerFg }]}>
                      {activeVideo.title}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setActiveVideoId(null)}
                    style={styles.modalCloseBtn}
                  >
                    <X size={20} color={tokens.playerFg} />
                  </Pressable>
                </View>

                {/* 16:9 Stage */}
                <View style={styles.playerStage}>
                  {activeVideo.thumbnailUrl ? (
                    <Image
                      source={{ uri: activeVideo.thumbnailUrl }}
                      alt={activeVideo.title}
                      style={styles.playerStageBg}
                    />
                  ) : (
                    <LinearGradient
                      colors={["#10167A", "#1725B8", "#4310C8"]}
                      style={styles.playerStageBg}
                    />
                  )}
                  <View style={styles.playerStageOverlay}>
                    <View style={styles.playerTransportRow}>
                      <Pressable
                        onPress={() =>
                          setVideoProgressPct((p) => Math.max(0, p - 8))
                        }
                        style={styles.skipBtn}
                      >
                        <RotateCcw size={18} color="#FFFFFF" />
                      </Pressable>

                      <Pressable onPress={() => setVideoPlaying((p) => !p)}>
                        <LinearGradient
                          colors={tokens.playBtnGradient}
                          style={styles.playerMainToggleBtn}
                        >
                          {videoPlaying ? (
                            <Pause size={22} color="#FFFFFF" fill="#FFFFFF" />
                          ) : (
                            <Play size={22} color="#FFFFFF" fill="#FFFFFF" />
                          )}
                        </LinearGradient>
                      </Pressable>

                      <Pressable
                        onPress={() =>
                          setVideoProgressPct((p) => Math.min(100, p + 8))
                        }
                        style={styles.skipBtn}
                      >
                        <RotateCw size={18} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.playerTimeTag}>
                    <Text style={styles.playerTimeText}>
                      {`${formatDurationSeconds(
                        Math.round(
                          ((activeVideo.durationSeconds || 780) *
                            videoProgressPct) /
                            100,
                        ),
                      )} / ${activeVideo.durationLabel}`}
                    </Text>
                  </View>
                </View>

                {/* Interactive Seek Track */}
                <Pressable
                  onLayout={(e) => setSeekTrackWidth(e.nativeEvent.layout.width)}
                  onPress={(e) => {
                    const x = e.nativeEvent.locationX;
                    const pct = Math.max(
                      0,
                      Math.min(100, (x / Math.max(1, seekTrackWidth)) * 100),
                    );
                    setVideoProgressPct(pct);
                  }}
                  style={styles.seekTrackHitArea}
                >
                  <View style={styles.seekTrackRail}>
                    <View
                      style={[
                        styles.seekTrackFill,
                        {
                          width: `${videoProgressPct}%`,
                          backgroundColor: tokens.speedActiveBg,
                        },
                      ]}
                    />
                  </View>
                </Pressable>

                {/* Speed Controls + Bookmark */}
                <View style={styles.speedRow}>
                  <View style={styles.speedLeft}>
                    <Text
                      style={[styles.speedLabel, { color: tokens.playerMuted }]}
                    >
                      {t("resources.speedLabel")}
                    </Text>
                    {(["0.75x", "1x", "1.25x", "1.5x"] as const).map((spd) => {
                      const active = videoSpeed === spd;
                      return (
                        <Pressable
                          key={spd}
                          onPress={() => {
                            setVideoSpeed(spd);
                            showToast(
                              t("resources.speedToast", { speed: spd }),
                            );
                          }}
                          style={[
                            styles.speedPill,
                            {
                              backgroundColor: active
                                ? tokens.speedActiveBg
                                : tokens.speedIdleBg,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.speedPillText,
                              {
                                color: active
                                  ? tokens.speedActiveFg
                                  : tokens.speedIdleFg,
                              },
                            ]}
                          >
                            {spd}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Pressable
                    onPress={() => handleToggleSave(activeVideo)}
                    style={[
                      styles.playerBookmarkBtn,
                      { backgroundColor: tokens.speedIdleBg },
                    ]}
                  >
                    <Bookmark
                      size={17}
                      color={tokens.playerFg}
                      fill={
                        mergedSavedMap[activeVideo.id]
                          ? tokens.playerAccent
                          : "transparent"
                      }
                    />
                  </Pressable>
                </View>

                <Text style={[styles.playerDescText, { color: tokens.playerMuted }]}>
                  {activeVideo.description}
                </Text>

                <View
                  style={[
                    styles.playerMetaCard,
                    { backgroundColor: tokens.playerSurface },
                  ]}
                >
                  <Text
                    style={[styles.playerTeacherName, { color: tokens.playerFg }]}
                  >
                    {activeVideo.teacher}
                  </Text>
                  <Text
                    style={[styles.playerMetaDate, { color: tokens.playerMuted }]}
                  >
                    {`${activeVideo.chapter} • ${activeVideo.dateLabel}`}
                  </Text>
                </View>

                {activeVideo.externalUrl && onOpenExternalVideo ? (
                  <Pressable
                    onPress={() =>
                      void onOpenExternalVideo(activeVideo.externalUrl!)
                    }
                    style={styles.openExternalWrap}
                  >
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.modalPrimaryBtn}
                    >
                      <ExternalLink size={16} color="#FFFFFF" />
                      <Text style={styles.modalPrimaryBtnText}>
                        {t("resources.openExternalBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                ) : null}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Saved / All Library Modal */}
      <Modal
        visible={Boolean(libraryMode)}
        transparent
        animationType="slide"
        onRequestClose={() => setLibraryMode(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {savedModalTitle}
              </Text>
              <Pressable
                onPress={() => setLibraryMode(null)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.libraryScroll}
              showsVerticalScrollIndicator={false}
            >
              {libraryItems.length === 0 ? (
                <Text
                  style={[styles.noSavedText, { color: tokens.textMuted }]}
                >
                  {libraryMode === "saved"
                    ? t("resources.noSavedYet")
                    : t("resources.noResourcesAvailable")}
                </Text>
              ) : (
                <View style={styles.rowsGap}>
                  {libraryItems.map((item) => {
                    const badge = getBadgeStyle(item);
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => {
                          setLibraryMode(null);
                          handleOpenResource(item);
                        }}
                        style={[
                          styles.resItemRow,
                          {
                            backgroundColor: tokens.itemBg,
                            borderColor: tokens.itemBorder,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.libraryBadge,
                            { backgroundColor: badge.bg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.libraryBadgeText,
                              { color: badge.fg },
                            ]}
                          >
                            {item.badgeLabel}
                          </Text>
                        </View>
                        <View style={styles.rowCenterCol}>
                          <Text
                            numberOfLines={1}
                            style={[styles.itemTitle, { color: tokens.textPrimary }]}
                          >
                            {item.title}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.itemMetaText,
                              { color: tokens.textMuted },
                            ]}
                          >
                            {`${resolveSubjectDisplayName(item.subject, t)} • ${item.sizeLabel}`}
                          </Text>
                        </View>
                        <ChevronRight size={18} color={tokens.textMuted} />
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </ScrollView>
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
              styles.modalSheet,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("resources.filterTitle")}
              </Text>
              <Pressable
                onPress={() => setFilterSheetOpen(false)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text
                style={[styles.filterFieldLabel, { color: tokens.textPrimary }]}
              >
                {t("resources.filterSubjectLabel")}
              </Text>
              <View style={styles.filterChipsWrap}>
                {["All", ...subjectCards.map((s) => s.subject)].map((sub) => {
                  const selected =
                    subjectFilter.toLowerCase() === sub.toLowerCase();
                  return (
                    <Pressable
                      key={sub}
                      onPress={() => setSubjectFilter(sub)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? tokens.actionBtnBg
                            : tokens.inputBg,
                          borderColor: selected
                            ? tokens.textPurple
                            : tokens.inputBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? tokens.textPurple
                              : tokens.textPrimary,
                          },
                        ]}
                      >
                        {sub === "All"
                          ? t("resources.allSubjects")
                          : resolveSubjectDisplayName(sub, t)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text
                style={[styles.filterFieldLabel, { color: tokens.textPrimary }]}
              >
                {t("resources.filterSortLabel")}
              </Text>
              <View style={styles.filterChipsWrap}>
                {sortOptionsForTab.map((opt) => {
                  const selected = sortOrder === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setSortOrder(opt.key)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? tokens.actionBtnBg
                            : tokens.inputBg,
                          borderColor: selected
                            ? tokens.textPurple
                            : tokens.inputBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected
                              ? tokens.textPurple
                              : tokens.textPrimary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {activeTab === "videos" ? (
                <>
                  <Text
                    style={[
                      styles.filterFieldLabel,
                      { color: tokens.textPrimary },
                    ]}
                  >
                    {t("resources.filterDurationLabel")}
                  </Text>
                  <View style={styles.filterChipsWrap}>
                    {(
                      [
                        { key: "All", label: t("resources.durationAny") },
                        { key: "short", label: t("resources.durationShort") },
                        { key: "medium", label: t("resources.durationMedium") },
                      ] as const
                    ).map((dur) => {
                      const selected = durationFilter === dur.key;
                      return (
                        <Pressable
                          key={dur.key}
                          onPress={() => setDurationFilter(dur.key)}
                          style={[
                            styles.filterChip,
                            {
                              backgroundColor: selected
                                ? tokens.actionBtnBg
                                : tokens.inputBg,
                              borderColor: selected
                                ? tokens.textPurple
                                : tokens.inputBorder,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              {
                                color: selected
                                  ? tokens.textPurple
                                  : tokens.textPrimary,
                              },
                            ]}
                          >
                            {dur.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {activeTab === "worksheets" ? (
                <>
                  <Text
                    style={[
                      styles.filterFieldLabel,
                      { color: tokens.textPrimary },
                    ]}
                  >
                    {t("resources.filterFormatLabel")}
                  </Text>
                  <View style={styles.filterChipsWrap}>
                    {(["All", "PDF", "DOCX"] as const).map((fmt) => {
                      const selected = formatFilter === fmt;
                      return (
                        <Pressable
                          key={fmt}
                          onPress={() => setFormatFilter(fmt)}
                          style={[
                            styles.filterChip,
                            {
                              backgroundColor: selected
                                ? tokens.actionBtnBg
                                : tokens.inputBg,
                              borderColor: selected
                                ? tokens.textPurple
                                : tokens.inputBorder,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              {
                                color: selected
                                  ? tokens.textPurple
                                  : tokens.textPrimary,
                              },
                            ]}
                          >
                            {fmt === "All" ? t("resources.allFormats") : fmt}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              <View style={styles.modalActionsGrid}>
                <Pressable
                  onPress={handleResetFilters}
                  style={[
                    styles.modalOutlineBtn,
                    {
                      backgroundColor: tokens.cardBg,
                      borderColor: tokens.textPurple,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.modalOutlineBtnText,
                      { color: tokens.textAccent },
                    ]}
                  >
                    {t("resources.resetBtn")}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setFilterSheetOpen(false)}
                  style={styles.modalPrimaryBtnWrap}
                >
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.modalPrimaryBtn}
                  >
                    <Text style={styles.modalPrimaryBtnText}>
                      {t("resources.applyBtn")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Toast Feedback Banner */}
      {toastText ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toastBanner,
            {
              backgroundColor: tokens.toastBg,
              opacity: toastAnim,
              transform: [
                {
                  translateY: toastAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <CheckCircle2 size={16} color="#00D9FF" />
          <Text style={[styles.toastText, { color: tokens.toastFg }]}>
            {toastText}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: 118 },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 42,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  waveSvg: {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
  },
  topAppBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  topRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerActionCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(129, 59, 255, 0.44)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E84B62",
    borderWidth: 1.5,
    borderColor: "#10167A",
  },
  welcomeRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 8,
  },
  welcomeLeft: {
    flex: 1,
    paddingBottom: 4,
  },
  greetingText: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 13.5,
    fontWeight: "500",
  },
  guardianNameText: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 28,
    letterSpacing: -0.3,
  },
  roleLabelText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 13,
    fontWeight: "500",
    marginTop: 1,
  },
  illustrationWrap: {
    marginRight: -4,
    marginBottom: -4,
  },
  overlapWrap: {
    paddingHorizontal: SPACING.lg,
    marginTop: -26,
    zIndex: 20,
  },
  studentGlassCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    shadowColor: "#171638",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 4,
  },
  studentRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  studentAvatarImg: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  studentAvatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  studentAvatarInitials: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  studentTextCol: { flex: 1 },
  studentName: {
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  studentMeta: {
    fontSize: 13,
    fontWeight: "500",
    marginTop: 1,
  },
  studentDropdown: {
    marginTop: 8,
    borderRadius: 18,
    borderWidth: 1,
    padding: 8,
    gap: 4,
  },
  wardOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  wardOptionName: {
    fontSize: 14,
    fontWeight: "700",
  },
  wardOptionSub: {
    fontSize: 12,
    fontWeight: "500",
  },
  bodyContainer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: 12,
  },
  pageTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  pageTitleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pageTitleText: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  savedPillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  savedCountText: {
    fontSize: 13,
    fontWeight: "700",
  },
  errorCard: {
    borderRadius: 14,
    padding: 12,
  },
  errorText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchPill: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  filterCircleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  typeTabsRow: {
    gap: 7,
    paddingVertical: 2,
  },
  tabPillActive: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabTextActive: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  tabPillIdle: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabTextIdle: {
    fontSize: 13,
    fontWeight: "700",
  },
  subjectsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  subjectCard: {
    width: 84,
    minHeight: 82,
    borderRadius: 16,
    padding: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  subjectCardName: {
    fontSize: 11.5,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 14,
  },
  subjectCardCount: {
    fontSize: 11,
    fontWeight: "600",
  },
  tabBodyGap: {
    gap: 12,
  },
  sectionCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    zIndex: 15,
  },
  sectionHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flex: 1,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    flexShrink: 1,
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  viewAllText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  sortAnchor: {
    position: "relative",
    zIndex: 25,
  },
  sortToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  sortToggleText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  sortDropdownMenu: {
    position: "absolute",
    right: 0,
    top: 24,
    width: 166,
    borderRadius: 14,
    borderWidth: 1,
    padding: 6,
    gap: 2,
    shadowColor: "#171638",
    shadowOpacity: 0.16,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 6,
  },
  sortOptionRow: {
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sortOptionText: {
    fontSize: 12.5,
  },
  rowsGap: {
    gap: 8,
  },
  resItemRow: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  squareBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  squareBadgeText: {
    fontSize: 11.5,
    fontWeight: "800",
  },
  pdfTallBadge: {
    width: 44,
    height: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  pdfTallBadgeText: {
    fontSize: 12.5,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  notebookBox: {
    width: 44,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  worksheetThumbBox: {
    width: 52,
    height: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  videoThumbBox: {
    width: 92,
    height: 52,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#080B63",
    position: "relative",
  },
  videoThumbImg: {
    width: "100%",
    height: "100%",
  },
  videoThumbOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(8, 11, 99, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  videoThumbPlayCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.28)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  videoDurationTag: {
    position: "absolute",
    bottom: 4,
    right: 4,
    backgroundColor: "rgba(8, 11, 99, 0.85)",
    borderRadius: 5,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  videoDurationText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  rowCenterCol: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 18,
  },
  itemSubChapter: {
    fontSize: 12,
    fontWeight: "500",
  },
  inlineDateMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 1,
  },
  itemMetaText: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  rowActionsWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconCircleGhost: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  verticalDivider: {
    width: 1,
    height: 24,
  },
  actionCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  recommendedGrid: {
    flexDirection: "row",
    gap: 8,
  },
  recCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 6,
    gap: 6,
  },
  recThumbWrap: {
    borderRadius: 10,
    overflow: "hidden",
    height: 62,
    position: "relative",
  },
  recThumbImage: {
    width: "100%",
    height: "100%",
  },
  recThumbArt: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  recFloatBookmark: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  recCardTitle: {
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 15,
    flex: 1,
  },
  recFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  recFormatPill: {
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  recFormatText: {
    fontSize: 10,
    fontWeight: "800",
  },
  recSizeText: {
    fontSize: 10.5,
    fontWeight: "500",
    flexShrink: 1,
  },
  emptyBox: {
    paddingVertical: 20,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 12.5,
    textAlign: "center",
  },
  resetPillWrap: {
    marginTop: 6,
  },
  resetPillGradient: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  resetPillText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.62)",
    justifyContent: "flex-end",
    padding: 14,
  },
  modalSheet: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    maxHeight: "88%",
  },
  modalSheetFullscreen: {
    maxHeight: "96%",
    flex: 1,
  },
  videoPlayerSheet: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    maxHeight: "90%",
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  modalHeaderTitles: {
    flex: 1,
    gap: 2,
  },
  modalEyebrow: {
    fontSize: 11.5,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 23,
  },
  modalHeaderIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  previewFrame: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    marginBottom: 12,
  },
  previewToolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  previewToolbarTitle: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  previewPageStat: {
    fontSize: 12,
    fontWeight: "600",
  },
  zoomControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  zoomBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  zoomBtnText: {
    fontSize: 13,
    fontWeight: "800",
  },
  zoomValueText: {
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 4,
  },
  previewPaper: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  previewPaperHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  previewChapterHeading: {
    fontWeight: "800",
    flex: 1,
  },
  previewQsBadge: {
    fontSize: 12,
    fontWeight: "800",
  },
  previewBodyText: {
    lineHeight: 18,
  },
  sampleQuestionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  sampleQuestionText: {
    flex: 1,
    lineHeight: 17,
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pageBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  pageBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  pageIndicatorText: {
    fontSize: 12,
    fontWeight: "700",
  },
  metaBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 7,
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  metaLabel: {
    fontSize: 12,
  },
  metaVal: {
    fontSize: 12.5,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },
  modalActionsGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  modalOutlineBtn: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalOutlineBtnText: {
    fontSize: 13,
    fontWeight: "800",
  },
  modalPrimaryBtnWrap: {
    flex: 1,
  },
  modalPrimaryBtn: {
    borderRadius: 999,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalPrimaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  playerStage: {
    height: 192,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#080B63",
    position: "relative",
    marginBottom: 12,
  },
  playerStageBg: {
    width: "100%",
    height: "100%",
  },
  playerStageOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(8, 11, 99, 0.36)",
    alignItems: "center",
    justifyContent: "center",
  },
  playerTransportRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  skipBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  playerMainToggleBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  playerTimeTag: {
    position: "absolute",
    bottom: 8,
    left: 8,
    backgroundColor: "rgba(8, 11, 99, 0.85)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  playerTimeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  seekTrackHitArea: {
    paddingVertical: 10,
  },
  seekTrackRail: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    overflow: "hidden",
  },
  seekTrackFill: {
    height: "100%",
    borderRadius: 3,
  },
  speedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  speedLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexWrap: "wrap",
  },
  speedLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  speedPill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  speedPillText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  playerBookmarkBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  playerDescText: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  playerMetaCard: {
    borderRadius: 14,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  playerTeacherName: {
    fontSize: 13,
    fontWeight: "700",
  },
  playerMetaDate: {
    fontSize: 12,
  },
  openExternalWrap: {
    marginTop: 12,
  },
  libraryScroll: {
    maxHeight: 380,
  },
  noSavedText: {
    textAlign: "center",
    paddingVertical: 24,
    fontSize: 13.5,
  },
  libraryBadge: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  libraryBadgeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  filterFieldLabel: {
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
    marginTop: 8,
  },
  filterChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  filterChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  toastBanner: {
    position: "absolute",
    bottom: 92,
    alignSelf: "center",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 8,
  },
  toastText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
});
