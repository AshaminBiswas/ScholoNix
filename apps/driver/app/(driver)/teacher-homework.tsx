import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  AlignLeft,
  BarChart3,
  Bell,
  Bold,
  Bookmark,
  BookOpen,
  Calculator,
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudUpload,
  Copy,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  Filter,
  FlaskConical,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Italic,
  Layers,
  Link as LinkIcon,
  List,
  ListOrdered,
  Lock,
  MailCheck,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Paperclip,
  PenLine,
  PlusSquare,
  RefreshCw,
  Search,
  SearchX,
  Send,
  Settings,
  Sliders,
  Trash2,
  Underline,
  Upload,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type TeacherHomeworkAssignmentSummary,
  type TeacherHomeworkAttachmentItem,
  type TeacherHomeworkDraftItem,
  type TeacherHomeworkSettingsState,
  type TeacherHomeworkSubmissionItem,
  type TeacherHomeworkSubmissionType,
  type TeacherHomeworkTargetMode,
} from "@scholonix/mobile-shared";
import { useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";
import { deleteSecureValue, readSecureValue, writeSecureValue } from "../../src/lib/storage";

type HomeworkTab = "all" | "create" | "submissions" | "settings";
type DateRangeFilter =
  | "today"
  | "yesterday"
  | "week"
  | "last7"
  | "month"
  | "last_month"
  | "custom"
  | "all";
type ViewMode = "list" | "calendar";
type SubmissionFilter = "all" | "submitted" | "pending" | "late";
type SubmissionViewMode = "student" | "homework";
type SubmissionSortBy = "roll" | "name" | "date";
type HomeworkPrefs = {
  viewMode?: ViewMode;
  pageSize?: number;
  defaultDueDays?: number;
  autoNotifyParents?: boolean;
};

const HW_PREFS_KEY = "scholonix_teacher_homework_settings_v1";
const HW_SETTINGS_STORAGE_KEY = "scholonix_teacher_homework_saas_settings_v1";

type SettingsPickerKey = "subTypes" | "fileTypes" | "maxSize" | "maxFiles" | "reminder";

const DEFAULT_HW_SETTINGS: TeacherHomeworkSettingsState = {
  creationPermission: true,
  editAssigned: false,
  cutoffTime: "23:59",
  autoLock: true,
  allowedSubmissionTypes: ["FILE", "LINK", "TEXT"],
  allowedFileTypes: ["PDF", "DOC", "JPG", "PNG"],
  maxFileSizeMb: 10,
  maxFilesPerSubmission: 5,
  assignNotify: true,
  submitNotify: true,
  reminderLead: "1 Day Before",
};

const SETTINGS_PICKER_OPTIONS: Record<
  SettingsPickerKey,
  { title: string; multi: boolean; options: string[] }
> = {
  subTypes: {
    title: "Allowed Submission Types",
    multi: true,
    options: ["File", "Link", "Text"],
  },
  fileTypes: {
    title: "Allowed File Types",
    multi: true,
    options: ["PDF", "DOC", "DOCX", "PPT", "JPG", "PNG"],
  },
  maxSize: {
    title: "Maximum File Size",
    multi: false,
    options: ["2 MB", "5 MB", "10 MB", "20 MB", "50 MB"],
  },
  maxFiles: {
    title: "Maximum Files per Submission",
    multi: false,
    options: ["1 File", "3 Files", "5 Files", "10 Files"],
  },
  reminder: {
    title: "Due Date Reminder",
    multi: false,
    options: ["6 Hours Before", "12 Hours Before", "1 Day Before", "2 Days Before"],
  },
};

function formatTime24To12(hhmm: string): string {
  const [hhRaw, mmRaw] = (hhmm || "23:59").split(":");
  const hh = Number.parseInt(hhRaw ?? "23", 10);
  const mm = Number.parseInt(mmRaw ?? "59", 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "11:59 PM";
  const suffix = hh >= 12 ? "PM" : "AM";
  const hour12 = ((hh + 11) % 12) + 1;
  return `${hour12}:${String(mm).padStart(2, "0")} ${suffix}`;
}

function subTypesToLabels(types: TeacherHomeworkSubmissionType[]): string[] {
  return types.map((tp) => (tp === "FILE" ? "File" : tp === "LINK" ? "Link" : "Text"));
}

function labelsToSubTypes(labels: string[]): TeacherHomeworkSubmissionType[] {
  const out: TeacherHomeworkSubmissionType[] = [];
  for (const lbl of labels) {
    if (lbl === "File") out.push("FILE");
    else if (lbl === "Link") out.push("LINK");
    else if (lbl === "Text") out.push("TEXT");
  }
  return out.length > 0 ? out : ["FILE"];
}

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

const SUBMISSION_SETTINGS_TEXT: Record<TeacherHomeworkSubmissionType, string> = {
  FILE: "Allowed formats: PDF, DOC, DOCX, JPG, PNG • Max 10 MB per file",
  LINK: "Validates HTTPS URLs (Google Drive, Docs, GitHub, or web links)",
  TEXT: "Students type responses in an inline rich-text box (up to 1,500 words)",
};

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

function formatFileSizeLabel(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];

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

function isIsoDate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function addDaysIso(baseIso: string, days: number): string {
  const base = isIsoDate(baseIso) ? new Date(`${baseIso}T12:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return new Date().toISOString().slice(0, 10);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function formatDisplayDate(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  const day = dt.getUTCDate();
  const mon = MONTH_NAMES[dt.getUTCMonth()]?.slice(0, 3) ?? "";
  return `${day} ${mon} ${dt.getUTCFullYear()}`;
}

function formatClassLabel(className: string, sectionName: string): string {
  return /^class\b/i.test(className)
    ? `${className} – ${sectionName}`
    : `Class ${className} – ${sectionName}`;
}

function csvCell(value: unknown): string {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hwKey(hw: TeacherHomeworkAssignmentSummary): string {
  return `${hw.className}::${hw.sectionName}::${hw.subject}::${hw.title}::${hw.assignedOn}::${hw.dueDate}`;
}

function formatShortDayTime(iso: string | undefined): { dateLine: string; timeLine: string } {
  if (!iso) return { dateLine: "—", timeLine: "" };
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return { dateLine: "—", timeLine: "" };
  const day = dt.getDate();
  const mon = MONTH_NAMES[dt.getMonth()]?.slice(0, 3) ?? "";
  let hours = dt.getHours();
  const mins = String(dt.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return {
    dateLine: `${day} ${mon}`,
    timeLine: `${String(hours).padStart(2, "0")}:${mins} ${ampm}`,
  };
}

function isSubmissionLate(
  sub: TeacherHomeworkSubmissionItem,
  hw: TeacherHomeworkAssignmentSummary | null,
): boolean {
  if (sub.status !== "SUBMITTED" || !sub.updatedAt || !hw || !isIsoDate(hw.dueDate)) {
    return false;
  }
  return sub.updatedAt.slice(0, 10) > hw.dueDate;
}

function matchesDateRange(
  dueIso: string,
  range: DateRangeFilter,
  customStart?: string,
  customEnd?: string,
): boolean {
  if (range === "all" || !isIsoDate(dueIso)) return true;
  const now = new Date();
  const dt = new Date(`${dueIso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return true;
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  if (range === "today") {
    return dueIso === startOfToday.toISOString().slice(0, 10);
  }
  if (range === "yesterday") {
    const yest = new Date(startOfToday);
    yest.setUTCDate(yest.getUTCDate() - 1);
    return dueIso === yest.toISOString().slice(0, 10);
  }
  if (range === "last7") {
    const start = new Date(startOfToday);
    start.setUTCDate(start.getUTCDate() - 6);
    return dt >= start && dt <= startOfToday;
  }
  if (range === "week") {
    const start = new Date(startOfToday);
    start.setUTCDate(start.getUTCDate() - 3);
    const end = new Date(startOfToday);
    end.setUTCDate(end.getUTCDate() + 7);
    return dt >= start && dt <= end;
  }
  if (range === "month") {
    return dt.getUTCFullYear() === now.getUTCFullYear() && dt.getUTCMonth() === now.getUTCMonth();
  }
  if (range === "custom") {
    if (customStart && isIsoDate(customStart) && dueIso < customStart) return false;
    if (customEnd && isIsoDate(customEnd) && dueIso > customEnd) return false;
    return true;
  }
  const prevMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return (
    dt.getUTCFullYear() === prevMonth.getUTCFullYear() &&
    dt.getUTCMonth() === prevMonth.getUTCMonth()
  );
}

function getSubjectTileVisual(
  subject: string,
  index: number,
  tokens: ReturnType<typeof getTeacherAppThemeTokens>,
): { bg: string; icon: React.ReactNode } {
  const s = subject.toLowerCase();
  const slot = index % 5;
  if (s.includes("math") || s.includes("algebra") || s.includes("geo") || slot === 0) {
    return {
      bg: tokens.lavenderBg,
      icon: <Calculator size={20} color={tokens.primary} />,
    };
  }
  if (s.includes("sci") || s.includes("phys") || s.includes("chem") || s.includes("bio") || slot === 1) {
    return {
      bg: tokens.blueTintBg,
      icon: <FlaskConical size={20} color={tokens.electricBlue} />,
    };
  }
  if (s.includes("social") || s.includes("hist") || s.includes("geog") || slot === 2) {
    return {
      bg: tokens.successTintBg,
      icon: <Globe size={20} color={tokens.success} />,
    };
  }
  if (s.includes("eng") || s.includes("lit") || s.includes("lang") || slot === 3) {
    return {
      bg: tokens.warningTintBg,
      icon: <BookOpen size={20} color={tokens.warning} />,
    };
  }
  return {
    bg: tokens.pinkTintBg,
    icon: <PenLine size={20} color={tokens.pink} />,
  };
}

export default function TeacherHomeworkScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const { width: viewportWidth } = useWindowDimensions();
  const isCompact = viewportWidth < 380;
  const isWide = viewportWidth >= 700;
  const contentMaxWidth = viewportWidth >= 1024 ? 860 : viewportWidth >= 680 ? 640 : 480;

  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; section?: string; subject?: string }>();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const isOnline = useDriverStore((s) => s.isOnline);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  // Soft pastel tints matching the attached HTML mockup in light mode, WCAG-safe in dark mode
  const surfaceCardBg = isDark ? tokens.surfaceCard : "#FFFFFF";
  const subtleBorder = isDark ? tokens.surfaceBorder : "#E5E7F5";
  const kpiColors = useMemo(
    () => ({
      totalBg: isDark ? tokens.surfaceElevated : "#FFFFFF",
      totalBorder: isDark ? tokens.surfaceBorder : "#E5E7F5",
      assignedBg: isDark ? "rgba(12, 74, 110, 0.55)" : "#F3F8FF",
      assignedBorder: isDark ? "rgba(56, 189, 248, 0.25)" : "#E2EEFF",
      submittedBg: isDark ? "rgba(6, 78, 59, 0.55)" : "#EFFBF6",
      submittedBorder: isDark ? "rgba(52, 211, 153, 0.25)" : "#D9F5E9",
      pendingBg: isDark ? "rgba(69, 26, 3, 0.55)" : "#FFF8EE",
      pendingBorder: isDark ? "rgba(251, 191, 36, 0.25)" : "#FCEBD3",
      exportExcelBg: isDark ? "rgba(6, 78, 59, 0.65)" : "#EEFAF4",
      exportExcelBorder: isDark ? "rgba(52, 211, 153, 0.3)" : "#D5F3E6",
      exportPdfBg: isDark ? "rgba(80, 7, 36, 0.65)" : "#FDF1F7",
      exportPdfBorder: isDark ? "rgba(244, 114, 182, 0.3)" : "#F9D8E8",
    }),
    [isDark, tokens.surfaceBorder, tokens.surfaceElevated],
  );

  // Primary navigation & view state
  const [activeTab, setActiveTab] = useState<HomeworkTab>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [defaultDueDays, setDefaultDueDays] = useState<number>(2);
  const [autoNotifyParents, setAutoNotifyParents] = useState<boolean>(true);

  // Filters
  const [selectedClassKey, setSelectedClassKey] = useState<string>("ALL");
  const [selectedSubject, setSelectedSubject] = useState<string>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeFilter>("all");
  const [pickerModal, setPickerModal] = useState<
    "class" | "subject" | "range" | "createClass" | "createSubject" | "submissionHw" | null
  >(null);

  // Calendar state
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
  });
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<string | null>(null);

  // Action sheet & delete confirm
  const [actionHw, setActionHw] = useState<TeacherHomeworkAssignmentSummary | null>(null);
  const [confirmDeleteHw, setConfirmDeleteHw] = useState<TeacherHomeworkAssignmentSummary | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  // Create form state
  const [createClassKey, setCreateClassKey] = useState<string>("");
  const [createSubject, setCreateSubject] = useState<string>("");
  const [customSubjectInput, setCustomSubjectInput] = useState<string>("");
  const [createTitle, setCreateTitle] = useState<string>("");
  const [createAssignDate, setCreateAssignDate] = useState<string>(todayIso);
  const [createDueDate, setCreateDueDate] = useState<string>(() => addDaysIso(todayIso, 2));
  const [createRemarks, setCreateRemarks] = useState<string>("");
  const [instructionsSelection, setInstructionsSelection] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [editorFullscreen, setEditorFullscreen] = useState<boolean>(false);
  const [createSubmissionType, setCreateSubmissionType] =
    useState<TeacherHomeworkSubmissionType>("FILE");
  const [createTargetMode, setCreateTargetMode] = useState<TeacherHomeworkTargetMode>("ALL");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [createAttachments, setCreateAttachments] = useState<TeacherHomeworkAttachmentItem[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState<boolean>(false);
  const [savingDraft, setSavingDraft] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);
  const [studentSheetOpen, setStudentSheetOpen] = useState<boolean>(false);
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>("");
  const [confirmPublishOpen, setConfirmPublishOpen] = useState<boolean>(false);
  const [linkModalOpen, setLinkModalOpen] = useState<boolean>(false);
  const [linkLabelInput, setLinkLabelInput] = useState<string>("");
  const [linkUrlInput, setLinkUrlInput] = useState<string>("https://");
  const [attachLinkModalOpen, setAttachLinkModalOpen] = useState<boolean>(false);
  const [attachLinkName, setAttachLinkName] = useState<string>("");
  const [attachLinkUrl, setAttachLinkUrl] = useState<string>("https://");
  const [createErrors, setCreateErrors] = useState<{
    title?: string;
    instructions?: string;
    date?: string;
    students?: string;
  }>({});

  // Submissions tab state
  const [selectedHwKey, setSelectedHwKey] = useState<string>("");
  const [subViewMode, setSubViewMode] = useState<SubmissionViewMode>("student");
  const [subHwSort, setSubHwSort] = useState<"due" | "rate">("due");
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionFilter>("all");
  const [subTypeFilter, setSubTypeFilter] = useState<"ALL" | TeacherHomeworkSubmissionType>("ALL");
  const [subSortBy, setSubSortBy] = useState<SubmissionSortBy>("roll");
  const [subCurrentPage, setSubCurrentPage] = useState<number>(1);
  const [customRangeStart, setCustomRangeStart] = useState<string>(() => addDaysIso(todayIso, -30));
  const [customRangeEnd, setCustomRangeEnd] = useState<string>(todayIso);
  const [submissionSearch, setSubmissionSearch] = useState<string>("");
  const [updatingSubIds, setUpdatingSubIds] = useState<Record<string, boolean>>({});
  const [bulkBusy, setBulkBusy] = useState<boolean>(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState<boolean>(false);
  const [draftSubStatus, setDraftSubStatus] = useState<SubmissionFilter>("all");
  const [draftSubType, setDraftSubType] = useState<"ALL" | TeacherHomeworkSubmissionType>("ALL");
  const [draftSubSort, setDraftSubSort] = useState<SubmissionSortBy>("roll");
  const [detailSubmissionItem, setDetailSubmissionItem] =
    useState<TeacherHomeworkSubmissionItem | null>(null);
  const [evalRemarksInput, setEvalRemarksInput] = useState<string>("");
  const [evaluatingDetail, setEvaluatingDetail] = useState<boolean>(false);
  const [reminderTarget, setReminderTarget] = useState<TeacherHomeworkSubmissionItem | null>(null);
  const [sendingReminder, setSendingReminder] = useState<boolean>(false);
  const [remindedIds, setRemindedIds] = useState<Record<string, boolean>>({});

  // Homework SaaS Settings state & modals
  const [hwSettings, setHwSettings] = useState<TeacherHomeworkSettingsState>(DEFAULT_HW_SETTINGS);
  const [settingsPickerKey, setSettingsPickerKey] = useState<SettingsPickerKey | null>(null);
  const [settingsPickerDraft, setSettingsPickerDraft] = useState<string[]>([]);
  const [cutoffModalOpen, setCutoffModalOpen] = useState<boolean>(false);
  const [cutoffDraftInput, setCutoffDraftInput] = useState<string>("23:59");
  const [cacheModalOpen, setCacheModalOpen] = useState<boolean>(false);
  const [syncingSettingsData, setSyncingSettingsData] = useState<boolean>(false);

  // Toast feedback
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const tabMotion = useSmoothKeyTransition(activeTab, 4);

  const showToast = (text: string, ok = true) => {
    setToast({ ok, text });
  };

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    let active = true;
    void readSecureValue(HW_PREFS_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as HomeworkPrefs;
        if (parsed.viewMode === "list" || parsed.viewMode === "calendar") {
          setViewMode(parsed.viewMode);
        }
        if (parsed.pageSize === 5 || parsed.pageSize === 10 || parsed.pageSize === 20) {
          setPageSize(parsed.pageSize);
        }
        if (
          parsed.defaultDueDays === 1 ||
          parsed.defaultDueDays === 2 ||
          parsed.defaultDueDays === 3
        ) {
          setDefaultDueDays(parsed.defaultDueDays);
          setCreateDueDate(addDaysIso(todayIso, parsed.defaultDueDays));
        }
        if (typeof parsed.autoNotifyParents === "boolean") {
          setAutoNotifyParents(parsed.autoNotifyParents);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [todayIso]);

  const updateHomeworkPrefs = (patch: HomeworkPrefs) => {
    const next: HomeworkPrefs = {
      viewMode,
      pageSize,
      defaultDueDays,
      autoNotifyParents,
      ...patch,
    };
    void writeSecureValue(HW_PREFS_KEY, JSON.stringify(next)).catch(() => undefined);
  };

  useEffect(() => {
    let active = true;
    void readSecureValue(HW_SETTINGS_STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Partial<TeacherHomeworkSettingsState>;
        setHwSettings((prev) => ({ ...prev, ...parsed }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Honor deep-link params from teacher-home / teacher-academics / teacher-subjects
  useEffect(() => {
    if (
      params.tab === "all" ||
      params.tab === "create" ||
      params.tab === "submissions" ||
      params.tab === "settings"
    ) {
      setActiveTab(params.tab);
    }
    if (params.section) {
      setSelectedClassKey(params.section);
      setCreateClassKey(params.section);
    }
    if (params.subject) {
      setSelectedSubject(params.subject);
      setCreateSubject(params.subject);
    }
  }, [params.section, params.subject, params.tab]);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 25_000,
  });

  const portal = portalQuery.data;

  useEffect(() => {
    if (portal?.homeworkSettings) {
      setHwSettings(portal.homeworkSettings);
      void writeSecureValue(
        HW_SETTINGS_STORAGE_KEY,
        JSON.stringify(portal.homeworkSettings),
      ).catch(() => undefined);
    }
  }, [portal?.homeworkSettings]);

  const classAssignments = useMemo(() => portal?.classAssignments ?? [], [portal?.classAssignments]);
  const rosterStudents = useMemo(() => portal?.rosterStudents ?? [], [portal?.rosterStudents]);
  const allHomework = useMemo(() => portal?.homeworkAssignments ?? [], [portal?.homeworkAssignments]);

  // Unique class-section options derived strictly from real teacher assignments & roster
  const classOptions = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        className: string;
        sectionName: string;
        label: string;
        studentCount: number;
        subjects: string[];
      }
    >();
    for (const a of classAssignments) {
      const sec = a.sectionName || "A";
      const key = `${a.className}::${sec}`;
      const existing = map.get(key) ?? {
        key,
        className: a.className,
        sectionName: sec,
        label: formatClassLabel(a.className, sec),
        studentCount: 0,
        subjects: [],
      };
      if (a.subjectName && !existing.subjects.includes(a.subjectName)) {
        existing.subjects.push(a.subjectName);
      }
      map.set(key, existing);
    }
    for (const s of rosterStudents) {
      const sec = s.sectionName || "A";
      const key = `${s.className}::${sec}`;
      const existing = map.get(key) ?? {
        key,
        className: s.className,
        sectionName: sec,
        label: formatClassLabel(s.className, sec),
        studentCount: 0,
        subjects: [],
      };
      existing.studentCount += 1;
      map.set(key, existing);
    }
    if (map.size === 0) {
      for (const rawCls of portal?.teacher?.assignedClasses ?? []) {
        const parts = rawCls
          .split(/[-–·]/)
          .map((p) => p.trim())
          .filter(Boolean);
        const className = parts[0] ?? rawCls;
        const sec = parts[1] ?? "A";
        const key = `${className}::${sec}`;
        const existing = map.get(key) ?? {
          key,
          className,
          sectionName: sec,
          label: formatClassLabel(className, sec),
          studentCount: 0,
          subjects: (portal?.teacher?.subjects ?? []).filter(
            (sub) => sub && sub.toLowerCase() !== "class teacher",
          ),
        };
        map.set(key, existing);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [
    classAssignments,
    portal?.teacher?.assignedClasses,
    portal?.teacher?.subjects,
    rosterStudents,
  ]);

  // Unique subject options derived from assignments & existing homework
  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of classAssignments) {
      if (a.subjectName?.trim()) set.add(a.subjectName.trim());
    }
    for (const hw of allHomework) {
      if (hw.subject?.trim()) set.add(hw.subject.trim());
    }
    for (const sub of portal?.teacher?.subjects ?? []) {
      const trimmed = sub?.trim();
      if (trimmed && trimmed.toLowerCase() !== "class teacher") {
        set.add(trimmed);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allHomework, classAssignments, portal?.teacher?.subjects]);

  useEffect(() => {
    if (!createClassKey && classOptions.length > 0) {
      setCreateClassKey(classOptions[0]!.key);
    }
  }, [classOptions, createClassKey]);

  const activeCreateClass =
    classOptions.find((c) => c.key === createClassKey) ?? classOptions[0] ?? null;

  const createClassStudents = useMemo(() => {
    if (!activeCreateClass) return [];
    const targetCls = activeCreateClass.className.trim().toLowerCase();
    const targetSec = (activeCreateClass.sectionName || "A").trim().toLowerCase();
    return rosterStudents.filter(
      (s) =>
        s.className.trim().toLowerCase() === targetCls &&
        (s.sectionName || "A").trim().toLowerCase() === targetSec,
    );
  }, [activeCreateClass, rosterStudents]);

  const allCreateStudentCount = Math.max(
    activeCreateClass?.studentCount ?? 0,
    createClassStudents.length,
  );

  const filteredCreateStudents = useMemo(() => {
    const q = studentSearchQuery.trim().toLowerCase();
    if (!q) return createClassStudents;
    return createClassStudents.filter(
      (s) =>
        s.studentName.toLowerCase().includes(q) ||
        (s.rollNumber ?? "").toLowerCase().includes(q) ||
        s.admissionNumber.toLowerCase().includes(q),
    );
  }, [createClassStudents, studentSearchQuery]);

  const savedDrafts = useMemo(() => portal?.homeworkDrafts ?? [], [portal?.homeworkDrafts]);

  useEffect(() => {
    if (!createSubject) {
      const firstSub = activeCreateClass?.subjects[0] ?? subjectOptions[0] ?? "";
      if (firstSub) setCreateSubject(firstSub);
    }
  }, [activeCreateClass, createSubject, subjectOptions]);

  // Filtered homework list
  const filteredHomework = useMemo(() => {
    return allHomework.filter((hw) => {
      if (selectedClassKey !== "ALL") {
        const key = `${hw.className}::${hw.sectionName || "A"}`;
        if (key !== selectedClassKey) return false;
      }
      if (selectedSubject !== "ALL") {
        if (hw.subject.trim().toLowerCase() !== selectedSubject.trim().toLowerCase()) return false;
      }
      if (!matchesDateRange(hw.dueDate, dateRange, customRangeStart, customRangeEnd)) return false;
      return true;
    });
  }, [
    allHomework,
    customRangeEnd,
    customRangeStart,
    dateRange,
    selectedClassKey,
    selectedSubject,
  ]);

  useEffect(() => {
    setCurrentPage(1);
    setSubCurrentPage(1);
  }, [
    customRangeEnd,
    customRangeStart,
    dateRange,
    pageSize,
    selectedClassKey,
    selectedSubject,
    submissionFilter,
    subTypeFilter,
    subSortBy,
    submissionSearch,
    selectedHwKey,
  ]);

  // Live summary metrics
  const summaryStats = useMemo(() => {
    let totalStudentAssignments = 0;
    let totalSubmittedStudents = 0;
    for (const hw of filteredHomework) {
      totalStudentAssignments += hw.totalStudents;
      totalSubmittedStudents += hw.submittedCount;
    }
    return {
      totalHomework: filteredHomework.length,
      assigned: totalStudentAssignments,
      submitted: totalSubmittedStudents,
      pending: Math.max(0, totalStudentAssignments - totalSubmittedStudents),
    };
  }, [filteredHomework]);

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredHomework.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageItems = filteredHomework.slice(pageStart, pageStart + pageSize);

  const visiblePageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(safePage - 1, totalPages - 2));
    const end = Math.min(totalPages, start + 2);
    const out: number[] = [];
    for (let p = start; p <= end; p += 1) out.push(p);
    return out;
  }, [safePage, totalPages]);

  // Calendar grid computation
  const calendarDays = useMemo(() => {
    const firstDay = new Date(Date.UTC(calendarMonth.year, calendarMonth.month, 1));
    const daysInMonth = new Date(
      Date.UTC(calendarMonth.year, calendarMonth.month + 1, 0),
    ).getUTCDate();
    const leadingBlanks = firstDay.getUTCDay();
    const dueMap = new Map<string, TeacherHomeworkAssignmentSummary[]>();
    for (const hw of filteredHomework) {
      if (!isIsoDate(hw.dueDate)) continue;
      const list = dueMap.get(hw.dueDate) ?? [];
      list.push(hw);
      dueMap.set(hw.dueDate, list);
    }
    const cells: Array<{
      iso: string | null;
      day: number | null;
      items: TeacherHomeworkAssignmentSummary[];
    }> = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ iso: null, day: null, items: [] });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${calendarMonth.year}-${String(calendarMonth.month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, day: d, items: dueMap.get(iso) ?? [] });
    }
    return { cells, dueMap };
  }, [calendarMonth, filteredHomework]);

  const selectedDayHomework = selectedCalendarDay
    ? calendarDays.dueMap.get(selectedCalendarDay) ?? []
    : [];

  // Active homework & filtered submissions for Submissions tab
  const subHomeworkPool = filteredHomework.length > 0 ? filteredHomework : allHomework;

  const activeSubmissionHw = useMemo(() => {
    if (subHomeworkPool.length === 0) return null;
    return subHomeworkPool.find((h) => hwKey(h) === selectedHwKey) ?? subHomeworkPool[0]!;
  }, [selectedHwKey, subHomeworkPool]);

  const sortedSummaryHomework = useMemo(() => {
    const list = [...filteredHomework];
    return list.sort((a, b) => {
      if (subHwSort === "rate") {
        const ra = a.totalStudents > 0 ? a.submittedCount / a.totalStudents : 0;
        const rb = b.totalStudents > 0 ? b.submittedCount / b.totalStudents : 0;
        return rb - ra;
      }
      return b.dueDate.localeCompare(a.dueDate);
    });
  }, [filteredHomework, subHwSort]);

  const activeSubmissions: TeacherHomeworkSubmissionItem[] = useMemo(() => {
    const raw = activeSubmissionHw?.submissions ?? [];
    const hwSubType: TeacherHomeworkSubmissionType = activeSubmissionHw?.submissionType ?? "FILE";
    if (subTypeFilter !== "ALL" && hwSubType !== subTypeFilter) {
      return [];
    }
    const q = submissionSearch.trim().toLowerCase();
    const list = raw.filter((s) => {
      const late = isSubmissionLate(s, activeSubmissionHw);
      if (submissionFilter === "submitted" && s.status !== "SUBMITTED") return false;
      if (submissionFilter === "pending" && s.status === "SUBMITTED") return false;
      if (submissionFilter === "late" && !late) return false;
      if (!q) return true;
      return (
        s.studentName.toLowerCase().includes(q) ||
        (s.rollNumber ?? "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (subSortBy === "name") {
        return a.studentName.localeCompare(b.studentName);
      }
      if (subSortBy === "date") {
        const ta = a.status === "SUBMITTED" && a.updatedAt ? a.updatedAt : "";
        const tb = b.status === "SUBMITTED" && b.updatedAt ? b.updatedAt : "";
        if (ta !== tb) return tb.localeCompare(ta);
        return a.studentName.localeCompare(b.studentName);
      }
      const ra = Number.parseInt(a.rollNumber ?? "", 10);
      const rb = Number.parseInt(b.rollNumber ?? "", 10);
      if (Number.isFinite(ra) && Number.isFinite(rb) && ra !== rb) {
        return ra - rb;
      }
      return a.studentName.localeCompare(b.studentName);
    });
  }, [
    activeSubmissionHw,
    subSortBy,
    subTypeFilter,
    submissionFilter,
    submissionSearch,
  ]);

  const subPageSize = pageSize;
  const subTotalPages = Math.max(1, Math.ceil(activeSubmissions.length / subPageSize));
  const subSafePage = Math.min(subCurrentPage, subTotalPages);
  const subPageStart = (subSafePage - 1) * subPageSize;
  const subPageItems = activeSubmissions.slice(subPageStart, subPageStart + subPageSize);

  const subVisiblePageNumbers = useMemo(() => {
    const maxButtons = Math.min(5, subTotalPages);
    const start = Math.max(1, Math.min(subSafePage - 2, subTotalPages - maxButtons + 1));
    const out: number[] = [];
    for (let p = start; p < start + maxButtons; p += 1) out.push(p);
    return out;
  }, [subSafePage, subTotalPages]);

  const subSummaryMetrics = useMemo(() => {
    if (subViewMode === "homework") {
      const total = filteredHomework.reduce((acc, h) => acc + h.totalStudents, 0);
      const submitted = filteredHomework.reduce((acc, h) => acc + h.submittedCount, 0);
      const pending = Math.max(0, total - submitted);
      const rate = total > 0 ? ((submitted / total) * 100).toFixed(1) : "0.0";
      return { total, submitted, pending, rate };
    }
    const total = activeSubmissionHw?.totalStudents ?? 0;
    const submitted = activeSubmissionHw?.submittedCount ?? 0;
    const pending = Math.max(0, total - submitted);
    const rate = total > 0 ? ((submitted / total) * 100).toFixed(1) : "0.0";
    return { total, submitted, pending, rate };
  }, [activeSubmissionHw, filteredHomework, subViewMode]);

  const submissionProgress = useMemo(() => {
    if (!activeSubmissionHw || activeSubmissionHw.totalStudents === 0) return 0;
    return Math.min(
      100,
      Math.round((activeSubmissionHw.submittedCount / activeSubmissionHw.totalStudents) * 100),
    );
  }, [activeSubmissionHw]);

  // Filter labels
  const activeClassFilterLabel =
    selectedClassKey === "ALL"
      ? t("teacher.hwAllClasses")
      : classOptions.find((c) => c.key === selectedClassKey)?.label ?? selectedClassKey;

  const activeSubjectFilterLabel =
    selectedSubject === "ALL" ? t("teacher.hwAllSubjects") : selectedSubject;

  const dateRangeLabel =
    dateRange === "today"
      ? "Today"
      : dateRange === "yesterday"
        ? "Yesterday"
        : dateRange === "week"
          ? t("teacher.hwThisWeek")
          : dateRange === "last7"
            ? "Last 7 Days"
            : dateRange === "month"
              ? t("teacher.hwThisMonth")
              : dateRange === "last_month"
                ? t("teacher.hwLastMonth")
                : dateRange === "custom"
                  ? "Custom Range"
                  : t("teacher.hwAllTime");

  // Actions
  const applyInstructionsFormat = (
    cmd: "bold" | "italic" | "underline" | "bullet" | "numbered" | "alignLeft",
  ) => {
    const text = createRemarks;
    const start = Math.max(0, Math.min(instructionsSelection.start, text.length));
    const end = Math.max(start, Math.min(instructionsSelection.end, text.length));
    const selected = text.slice(start, end);

    let replacement = selected;
    if (cmd === "bold") {
      replacement = selected ? `**${selected}**` : "**bold text**";
    } else if (cmd === "italic") {
      replacement = selected ? `_${selected}_` : "_italic text_";
    } else if (cmd === "underline") {
      replacement = selected ? `__${selected}__` : "__underlined text__";
    } else if (cmd === "bullet") {
      replacement = selected
        ? selected
            .split("\n")
            .map((line) => (line.startsWith("• ") ? line : `• ${line}`))
            .join("\n")
        : `${start > 0 && text[start - 1] !== "\n" ? "\n" : ""}• `;
    } else if (cmd === "numbered") {
      replacement = selected
        ? selected
            .split("\n")
            .map((line, i) => `${i + 1}. ${line.replace(/^\d+\.\s*/, "")}`)
            .join("\n")
        : `${start > 0 && text[start - 1] !== "\n" ? "\n" : ""}1. `;
    } else if (cmd === "alignLeft") {
      replacement = selected
        ? selected
            .split("\n")
            .map((l) => l.trimStart())
            .join("\n")
        : text;
      if (!selected) {
        setCreateRemarks(
          text
            .split("\n")
            .map((l) => l.trimStart())
            .join("\n"),
        );
        return;
      }
    }

    const nextText = `${text.slice(0, start)}${replacement}${text.slice(end)}`;
    setCreateRemarks(nextText);
    setCreateErrors((prev) => ({ ...prev, instructions: undefined }));
  };

  const handleInsertReferenceLink = () => {
    const cleanUrl = linkUrlInput.trim();
    if (!/^https?:\/\/\S+$/i.test(cleanUrl)) {
      showToast("Enter a valid http:// or https:// URL", false);
      return;
    }
    const label = linkLabelInput.trim() || cleanUrl;
    const tokenText = `[${label}](${cleanUrl})`;
    const text = createRemarks;
    const pos = Math.max(0, Math.min(instructionsSelection.end, text.length));
    const sep = pos > 0 && !/\s$/.test(text.slice(0, pos)) ? " " : "";
    const nextText = `${text.slice(0, pos)}${sep}${tokenText}${text.slice(pos)}`;
    setCreateRemarks(nextText);
    setCreateErrors((prev) => ({ ...prev, instructions: undefined }));
    setLinkLabelInput("");
    setLinkUrlInput("https://");
    setLinkModalOpen(false);
  };

  const handleUploadFilesClick = () => {
    const maxFiles = Math.max(1, hwSettings.maxFilesPerSubmission || 5);
    const maxBytes = Math.min(MAX_ATTACHMENT_BYTES, (hwSettings.maxFileSizeMb || 10) * 1024 * 1024);
    if (createAttachments.length >= maxFiles) {
      showToast(`Maximum ${maxFiles} attachment(s) per homework`, false);
      return;
    }
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.accept = ".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.txt,.md";
      input.onchange = () => {
        const picked = Array.from(input.files ?? []);
        input.remove();
        if (picked.length === 0) return;
        void (async () => {
          setUploadingAttachment(true);
          try {
            const remainingSlots = Math.max(0, maxFiles - createAttachments.length);
            for (const file of picked.slice(0, remainingSlots)) {
              if (file.size > maxBytes) {
                showToast(
                  `${file.name} exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit`,
                  false,
                );
                continue;
              }
              const formData = new FormData();
              formData.append("file", file);
              const res = await getClient().uploadHomeworkAttachment(formData);
              setCreateAttachments((prev) => [...prev, res.uploaded]);
              showToast(`Uploaded ${res.uploaded.name}`);
            }
          } catch (err) {
            showToast(err instanceof Error ? err.message : t("common.retry"), false);
          } finally {
            setUploadingAttachment(false);
          }
        })();
      };
      input.click();
      return;
    }
    setAttachLinkModalOpen(true);
  };

  const handleAddReferenceAttachment = () => {
    const name = attachLinkName.trim();
    const url = attachLinkUrl.trim();
    if (!name) {
      showToast("Enter an attachment label or filename", false);
      return;
    }
    if (!/^https?:\/\/\S+$/i.test(url)) {
      showToast("Enter a valid http:// or https:// reference URL", false);
      return;
    }
    setCreateAttachments((prev) => [
      ...prev.slice(0, 4),
      {
        id: `link-${Date.now()}`,
        name,
        mimeType: "text/uri-list",
        sizeBytes: null,
        sizeLabel: "External Link",
        storageKey: null,
        externalUrl: url,
      },
    ]);
    setAttachLinkName("");
    setAttachLinkUrl("https://");
    setAttachLinkModalOpen(false);
    showToast(`Attached ${name}`);
  };

  const handleLoadDraft = (draft: TeacherHomeworkDraftItem) => {
    setActiveDraftId(draft.id);
    setCreateClassKey(`${draft.className}::${draft.sectionName || "A"}`);
    setCreateSubject(draft.subject);
    setCreateTitle(draft.title);
    setCreateRemarks(draft.instructions);
    setCreateAssignDate(draft.assignedOn);
    setCreateDueDate(draft.dueDate);
    setCreateSubmissionType(draft.submissionType);
    setCreateTargetMode(draft.targetMode);
    setSelectedStudentIds(draft.targetStudentIds ?? []);
    setCreateAttachments(draft.attachments ?? []);
    setCreateErrors({});
    showToast(`Loaded draft "${draft.title || "Untitled"}"`);
  };

  const handleDeleteDraft = async (draftId: string) => {
    try {
      await sendTeacherAction(
        { action: "DELETE_HOMEWORK_DRAFT", draftId },
        false,
      );
      if (activeDraftId === draftId) setActiveDraftId(null);
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast("Draft removed");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    }
  };

  const handleSaveDraft = async () => {
    if (!activeCreateClass) {
      showToast(t("teacher.hwSelectClassFirst"), false);
      return;
    }
    setSavingDraft(true);
    try {
      const res = await sendTeacherAction({
        action: "SAVE_HOMEWORK_DRAFT",
        id: activeDraftId,
        className: activeCreateClass.className,
        sectionName: activeCreateClass.sectionName,
        subject: createSubject.trim(),
        title: createTitle.trim(),
        instructions: createRemarks,
        assignedOn: isIsoDate(createAssignDate) ? createAssignDate : todayIso,
        dueDate: isIsoDate(createDueDate) ? createDueDate : addDaysIso(todayIso, defaultDueDays),
        submissionType: createSubmissionType,
        targetMode: createTargetMode,
        targetStudentIds: selectedStudentIds,
        attachments: createAttachments,
      });
      const savedDraft = res.response?.draft as TeacherHomeworkDraftItem | undefined;
      if (savedDraft?.id) setActiveDraftId(savedDraft.id);
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      showToast(`Saved "${createTitle.trim() || "Untitled Homework"}" as draft`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSavingDraft(false);
    }
  };

  const validateCreateDates = (assignVal: string, dueVal: string): boolean => {
    if (!isIsoDate(assignVal) || !isIsoDate(dueVal)) {
      setCreateErrors((prev) => ({ ...prev, date: "Use YYYY-MM-DD format for Assign & Due dates." }));
      return false;
    }
    if (dueVal < assignVal) {
      setCreateErrors((prev) => ({
        ...prev,
        date: "Due Date cannot be earlier than Assign Date.",
      }));
      return false;
    }
    setCreateErrors((prev) => ({ ...prev, date: undefined }));
    return true;
  };

  const handlePreSubmitHomework = () => {
    const cleanTitle = createTitle.trim();
    const cleanSubject = createSubject.trim();
    const cleanInstructions = createRemarks.trim();
    const nextErrors: typeof createErrors = {};
    let valid = true;

    if (!activeCreateClass) {
      showToast(t("teacher.hwSelectClassFirst"), false);
      return;
    }
    if (cleanSubject.length < 1) {
      showToast(t("teacher.hwSubjectRequired"), false);
      return;
    }
    if (cleanTitle.length < 2) {
      nextErrors.title = "Please enter a homework title (min 2 chars).";
      valid = false;
    }
    if (cleanInstructions.length < 1) {
      nextErrors.instructions = "Please provide homework instructions.";
      valid = false;
    }
    if (!isIsoDate(createAssignDate) || !isIsoDate(createDueDate)) {
      nextErrors.date = "Use YYYY-MM-DD format for Assign & Due dates.";
      valid = false;
    } else if (createDueDate < createAssignDate) {
      nextErrors.date = "Due Date cannot be earlier than Assign Date.";
      valid = false;
    }
    if (createTargetMode === "SELECTED" && selectedStudentIds.length === 0) {
      nextErrors.students = "Select at least one student or switch to All Students.";
      valid = false;
    }

    setCreateErrors(nextErrors);
    if (!valid) {
      showToast("Please complete all required fields", false);
      return;
    }
    setConfirmPublishOpen(true);
  };

  const handleCreateHomework = async () => {
    if (!activeCreateClass) return;
    const cleanTitle = createTitle.trim();
    const cleanSubject = createSubject.trim();
    const cleanInstructions = createRemarks.trim();
    setConfirmPublishOpen(false);

    setCreating(true);
    try {
      const result = await sendTeacherAction({
        action: "ASSIGN_CLASS_HOMEWORK",
        className: activeCreateClass.className,
        sectionName: activeCreateClass.sectionName,
        subject: cleanSubject,
        title: cleanTitle,
        assignedOn: createAssignDate,
        dueDate: createDueDate,
        remarks: cleanInstructions.slice(0, 240) || null,
        instructions: cleanInstructions || null,
        submissionType: createSubmissionType,
        targetMode: createTargetMode,
        targetStudentIds: createTargetMode === "SELECTED" ? selectedStudentIds : [],
        attachments: createAttachments,
        draftId: activeDraftId,
      });

      if (result.queued) {
        showToast(t("teacher.hwQueuedOffline"));
      } else {
        const hwRes = result.response?.homework as { assignedCount?: number } | undefined;
        const count =
          hwRes?.assignedCount ??
          (createTargetMode === "SELECTED" ? selectedStudentIds.length : allCreateStudentCount);
        showToast(t("teacher.homeworkAssignedMsg", { count }));
      }
      setCreateTitle("");
      setCreateRemarks("");
      setCreateAssignDate(todayIso);
      setCreateDueDate(addDaysIso(todayIso, defaultDueDays));
      setCreateSubmissionType("FILE");
      setCreateTargetMode("ALL");
      setSelectedStudentIds([]);
      setCreateAttachments([]);
      setActiveDraftId(null);
      setCreateErrors({});
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      setActiveTab("all");
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleSubmission = async (item: TeacherHomeworkSubmissionItem) => {
    const nextStatus: "PENDING" | "SUBMITTED" =
      item.status === "SUBMITTED" ? "PENDING" : "SUBMITTED";
    setUpdatingSubIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const res = await sendTeacherAction({
        action: "UPDATE_HOMEWORK_SUBMISSION_STATUS",
        homeworkIds: [item.id],
        status: nextStatus,
      });
      if (res.queued) {
        showToast(t("teacher.hwQueuedOffline"));
      } else {
        showToast(
          nextStatus === "SUBMITTED"
            ? `${item.studentName} marked submitted`
            : `${item.studentName} marked pending`,
        );
      }
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setUpdatingSubIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  const handleSaveSubmissionEvaluation = async (
    item: TeacherHomeworkSubmissionItem,
    nextStatus: "PENDING" | "SUBMITTED",
    remarks?: string | null,
  ) => {
    setEvaluatingDetail(true);
    try {
      const res = await sendTeacherAction({
        action: "UPDATE_HOMEWORK_SUBMISSION_STATUS",
        homeworkIds: [item.id],
        status: nextStatus,
        remarks: remarks?.trim() || null,
      });
      setDetailSubmissionItem(null);
      showToast(
        res.queued
          ? t("teacher.hwQueuedOffline")
          : `Saved evaluation for ${item.studentName}`,
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setEvaluatingDetail(false);
    }
  };

  const handleConfirmSendReminder = async () => {
    if (!reminderTarget || !activeSubmissionHw) return;
    setSendingReminder(true);
    const target = reminderTarget;
    const hwTitle = activeSubmissionHw.title;
    try {
      const res = await sendTeacherAction(
        {
          action: "SEND_HOMEWORK_REMINDER",
          homeworkId: target.id,
          studentId: target.studentId,
          homeworkTitle: hwTitle,
          message: `Reminder: Your homework submission for ${hwTitle} is pending. Please submit it before the due date.`,
        },
        false,
      );
      setRemindedIds((prev) => ({ ...prev, [target.id]: true }));
      setReminderTarget(null);
      const count = (res.response?.recipientCount as number | undefined) ?? 0;
      showToast(
        count > 0
          ? `Reminder sent to ${target.studentName}`
          : `Reminder logged for ${target.studentName}`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setSendingReminder(false);
    }
  };

  const handleDownloadSubmissionAsset = async (item: TeacherHomeworkSubmissionItem) => {
    const firstAtt = activeSubmissionHw?.attachments?.[0];
    if (firstAtt?.storageKey) {
      const url = getClient().resolveHomeworkAttachmentDownloadUrl(firstAtt.storageKey);
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.open(url, "_blank");
      } else {
        await Linking.openURL(url).catch(() => undefined);
      }
      showToast(`Opening ${firstAtt.name}`);
      return;
    }
    if (firstAtt?.externalUrl) {
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.open(firstAtt.externalUrl, "_blank");
      } else {
        await Linking.openURL(firstAtt.externalUrl).catch(() => undefined);
      }
      showToast(`Opening ${firstAtt.name}`);
      return;
    }

    const summary = [
      `Student: ${item.studentName}${item.rollNumber ? ` (Roll ${item.rollNumber})` : ""}`,
      `Homework: ${activeSubmissionHw?.title ?? ""}`,
      `Subject: ${activeSubmissionHw?.subject ?? ""}`,
      `Status: ${item.status}`,
      item.updatedAt ? `Updated: ${item.updatedAt}` : "",
      item.remarks ? `Remarks: ${item.remarks}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    if (Platform.OS === "web" && typeof document !== "undefined") {
      const blob = new Blob([summary], { type: "text/plain;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${item.studentName.replace(/\s+/g, "_")}_submission.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Downloaded ${item.studentName} submission summary`);
      return;
    }
    await Share.share({ message: summary, title: `${item.studentName} Submission` }).catch(
      () => undefined,
    );
  };

  const handleExportSubmissions = async (kind: "excel" | "pdf") => {
    if (!activeSubmissionHw || activeSubmissions.length === 0) {
      showToast(t("teacher.hwNothingToExport"), false);
      return;
    }
    const scopeName = `${activeSubmissionHw.title} · ${formatClassLabel(activeSubmissionHw.className, activeSubmissionHw.sectionName)}`;
    if (kind === "excel") {
      const header = ["Roll", "Student Name", "Status", "Submitted At", "Remarks"];
      const csv = [
        header.map(csvCell).join(","),
        ...activeSubmissions.map((s) =>
          [
            s.rollNumber ?? "",
            s.studentName,
            isSubmissionLate(s, activeSubmissionHw) ? "Late" : s.status,
            s.status === "SUBMITTED" && s.updatedAt ? s.updatedAt : "",
            s.remarks ?? "",
          ]
            .map(csvCell)
            .join(","),
        ),
      ].join("\n");
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `homework-submissions-${todayIso}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`Downloaded CSV submissions for ${activeSubmissionHw.title}`);
        return;
      }
      await Share.share({ message: csv, title: `Submissions (${scopeName})` }).catch(
        () => undefined,
      );
      showToast(`Prepared submissions export for ${activeSubmissionHw.title}`);
      return;
    }

    const tableRows = activeSubmissions
      .map(
        (s) => `
          <tr>
            <td>${escapeHtml(s.rollNumber || "—")}</td>
            <td>${escapeHtml(s.studentName)}</td>
            <td>${escapeHtml(isSubmissionLate(s, activeSubmissionHw) ? "Late" : s.status)}</td>
            <td>${escapeHtml(s.status === "SUBMITTED" && s.updatedAt ? s.updatedAt.slice(0, 16).replace("T", " ") : "—")}</td>
            <td>${escapeHtml(s.remarks ?? "")}</td>
          </tr>`,
      )
      .join("");
    const htmlDoc = `<!doctype html><html><head><meta charset="utf-8"/><title>Homework Submissions</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#17172E}h1{margin:0 0 4px}p{margin:0 0 16px;color:#686B85}table{width:100%;border-collapse:collapse}th,td{border:1px solid #E5E7F5;padding:8px;text-align:left;font-size:13px}th{background:#F1ECFF}</style>
      </head><body><h1>${escapeHtml(school?.name || "ScholoNix")} — Homework Submissions</h1>
      <p>${escapeHtml(scopeName)} · Due ${escapeHtml(formatDisplayDate(activeSubmissionHw.dueDate))}</p>
      <table><thead><tr><th>Roll</th><th>Student</th><th>Status</th><th>Timestamp</th><th>Remarks</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`;

    if (Platform.OS === "web" && typeof window !== "undefined") {
      const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank");
      if (win) {
        win.addEventListener("load", () => {
          win.print();
        });
      }
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      showToast(`Prepared PDF submissions report for ${activeSubmissionHw.title}`);
      return;
    }

    const summaryText = activeSubmissions
      .map(
        (s) =>
          `${s.rollNumber ? `#${s.rollNumber} ` : ""}${s.studentName}: ${s.status}${s.remarks ? ` (${s.remarks})` : ""}`,
      )
      .join("\n");
    await Share.share({
      message: `${school?.name || "ScholoNix"} Submissions (${scopeName})\n\n${summaryText}`,
      title: "Homework Submissions",
    }).catch(() => undefined);
    showToast(`Prepared PDF submissions report for ${activeSubmissionHw.title}`);
  };

  const handleMarkAllSubmitted = async () => {
    if (!activeSubmissionHw?.submissions) return;
    const pendingIds = activeSubmissionHw.submissions
      .filter((s) => s.status !== "SUBMITTED")
      .map((s) => s.id);
    if (pendingIds.length === 0) {
      showToast(t("teacher.hwAllAlreadySubmitted"));
      return;
    }
    setBulkBusy(true);
    try {
      const res = await sendTeacherAction({
        action: "UPDATE_HOMEWORK_SUBMISSION_STATUS",
        homeworkIds: pendingIds,
        status: "SUBMITTED",
      });
      showToast(
        res.queued
          ? t("teacher.hwQueuedOffline")
          : `Marked ${pendingIds.length} students submitted`,
      );
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDeleteHomework = async (hw: TeacherHomeworkAssignmentSummary) => {
    setDeleting(true);
    try {
      const res = await sendTeacherAction(
        {
          action: "DELETE_CLASS_HOMEWORK",
          className: hw.className,
          sectionName: hw.sectionName,
          subject: hw.subject,
          title: hw.title,
          assignedOn: hw.assignedOn,
          dueDate: hw.dueDate,
        },
        false,
      );
      setConfirmDeleteHw(null);
      setActionHw(null);
      showToast(res.queued ? t("teacher.hwQueuedOffline") : `Deleted "${hw.title}"`);
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (kind: "excel" | "pdf") => {
    const scopeName = `${activeClassFilterLabel} · ${activeSubjectFilterLabel}`;
    const rows = filteredHomework;
    if (rows.length === 0) {
      showToast(t("teacher.hwNothingToExport"), false);
      return;
    }

    if (kind === "excel") {
      const header = [
        "Title",
        "Class",
        "Section",
        "Subject",
        "Assigned On",
        "Due Date",
        "Total Students",
        "Submitted",
        "Pending",
        "Instructions",
      ];
      const csv = [
        header.map(csvCell).join(","),
        ...rows.map((h) =>
          [
            h.title,
            h.className,
            h.sectionName,
            h.subject,
            h.assignedOn,
            h.dueDate,
            h.totalStudents,
            h.submittedCount,
            Math.max(0, h.totalStudents - h.submittedCount),
            h.remarks ?? "",
          ]
            .map(csvCell)
            .join(","),
        ),
      ].join("\n");

      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `homework-report-${todayIso}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(t("teacher.hwExportedCsv", { scope: scopeName }));
        return;
      }
      await Share.share({ message: csv, title: `Homework Report (${scopeName})` }).catch(
        () => undefined,
      );
      showToast(t("teacher.hwExportedCsv", { scope: scopeName }));
      return;
    }

    const tableRows = rows
      .map(
        (h) => `
          <tr>
            <td>${escapeHtml(h.title)}</td>
            <td>${escapeHtml(formatClassLabel(h.className, h.sectionName))}</td>
            <td>${escapeHtml(h.subject)}</td>
            <td>${escapeHtml(formatDisplayDate(h.dueDate))}</td>
            <td>${h.submittedCount} / ${h.totalStudents}</td>
            <td>${Math.max(0, h.totalStudents - h.submittedCount)}</td>
          </tr>`,
      )
      .join("");
    const htmlDoc = `<!doctype html><html><head><meta charset="utf-8"/><title>Homework Report</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#17172E}h1{margin:0 0 4px}p{margin:0 0 16px;color:#686B85}table{width:100%;border-collapse:collapse}th,td{border:1px solid #E5E7F5;padding:8px;text-align:left;font-size:13px}th{background:#F1ECFF}</style>
      </head><body><h1>${escapeHtml(school?.name || "ScholoNix")} — Homework Report</h1>
      <p>${escapeHtml(scopeName)} · ${escapeHtml(dateRangeLabel)} · Generated ${escapeHtml(formatDisplayDate(todayIso))}</p>
      <table><thead><tr><th>Title</th><th>Class</th><th>Subject</th><th>Due</th><th>Submitted</th><th>Pending</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`;

    if (Platform.OS === "web" && typeof window !== "undefined") {
      const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank");
      if (win) {
        win.addEventListener("load", () => {
          win.print();
        });
      }
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      showToast(t("teacher.hwExportedPdf", { scope: scopeName }));
      return;
    }

    const summaryText = rows
      .map(
        (h) =>
          `${h.title} (${formatClassLabel(h.className, h.sectionName)} · ${h.subject}) — Due ${formatDisplayDate(h.dueDate)} | ${h.submittedCount}/${h.totalStudents} submitted`,
      )
      .join("\n");
    await Share.share({
      message: `${school?.name || "ScholoNix"} Homework Report (${scopeName})\n\n${summaryText}`,
      title: "Homework Report",
    }).catch(() => undefined);
    showToast(t("teacher.hwExportedPdf", { scope: scopeName }));
  };

  const exportActions = [
    {
      kind: "excel" as const,
      label: t("teacher.hwExportExcel"),
      formatBadge: "CSV / Excel",
      icon: Download,
      iconColor: tokens.success,
      metaColor: tokens.successTintText,
      cardBg: kpiColors.exportExcelBg,
      cardBorder: kpiColors.exportExcelBorder,
      badgeBg: isDark ? "rgba(52, 211, 153, 0.18)" : "rgba(11, 130, 91, 0.12)",
      badgeBorder: isDark ? "rgba(52, 211, 153, 0.34)" : "rgba(11, 130, 91, 0.22)",
    },
    {
      kind: "pdf" as const,
      label: t("teacher.hwExportPdf"),
      formatBadge: "Printable PDF",
      icon: FileText,
      iconColor: tokens.pink,
      metaColor: tokens.pinkTintText,
      cardBg: kpiColors.exportPdfBg,
      cardBorder: kpiColors.exportPdfBorder,
      badgeBg: isDark ? "rgba(244, 114, 182, 0.18)" : "rgba(236, 72, 153, 0.12)",
      badgeBorder: isDark ? "rgba(244, 114, 182, 0.34)" : "rgba(236, 72, 153, 0.22)",
    },
  ];

  const renderExportActions = (mode: "all" | "submissions" = "all") => {
    const excelLabel =
      mode === "submissions" ? "Download Submissions (Excel)" : t("teacher.hwExportExcel");
    const pdfLabel =
      mode === "submissions" ? "Download Submissions (PDF)" : t("teacher.hwExportPdf");
    const items = exportActions.map((it) => ({
      ...it,
      label: it.kind === "excel" ? excelLabel : pdfLabel,
    }));
    const onRunExport = (kind: "excel" | "pdf") =>
      mode === "submissions" ? handleExportSubmissions(kind) : handleExport(kind);

    return (
      <View style={styles.exportRow}>
        {items.map((item) => {
          const IconComp = item.icon;
          return (
            <View key={item.kind} style={styles.exportSlot}>
              <AnimatedScaleTile
                accessibilityLabel={item.label}
                onPress={() => void onRunExport(item.kind)}
                style={[
                  styles.exportCard,
                  {
                    backgroundColor: item.cardBg,
                    borderColor: item.cardBorder,
                    paddingHorizontal: isCompact ? 10 : 12,
                    gap: isCompact ? 8 : 10,
                  },
                ]}
              >
                <View
                  style={[
                    styles.exportIconBadge,
                    {
                      backgroundColor: item.badgeBg,
                      borderColor: item.badgeBorder,
                    },
                  ]}
                >
                  <IconComp size={18} color={item.iconColor} />
                </View>
                <View style={styles.exportTextCol}>
                  <Text
                    style={[styles.exportLabel, { color: tokens.textPrimary }]}
                    numberOfLines={2}
                  >
                    {item.label}
                  </Text>
                  <Text
                    style={[styles.exportMeta, { color: item.metaColor }]}
                    numberOfLines={1}
                  >
                    {item.formatBadge}
                  </Text>
                </View>
              </AnimatedScaleTile>
            </View>
          );
        })}
      </View>
    );
  };

  // Exact tab order & concise labels from the attached HTML mockup
  const tabItems: Array<{ key: HomeworkTab; label: string; flex: number; showCreateIcon?: boolean }> = [
    { key: "all", label: t("teacher.hwTabAll"), flex: 1.25 },
    { key: "create", label: t("teacher.hwTabCreate"), flex: 0.95, showCreateIcon: true },
    { key: "submissions", label: t("teacher.hwTabSubmissions"), flex: 1.1 },
    { key: "settings", label: t("teacher.hwTabSettings"), flex: 0.9 },
  ];

  const saveHwSettingsUpdate = async (
    patch: Partial<TeacherHomeworkSettingsState>,
    toastMsg = "Setting updated",
  ) => {
    const next: TeacherHomeworkSettingsState = {
      ...hwSettings,
      ...patch,
    };
    setHwSettings(next);
    if (typeof patch.assignNotify === "boolean") {
      setAutoNotifyParents(patch.assignNotify);
      updateHomeworkPrefs({ autoNotifyParents: patch.assignNotify });
    }
    void writeSecureValue(HW_SETTINGS_STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
    showToast(toastMsg);
    try {
      await sendTeacherAction({
        action: "SAVE_HOMEWORK_SETTINGS",
        creationPermission: next.creationPermission,
        editAssigned: next.editAssigned,
        cutoffTime: next.cutoffTime,
        autoLock: next.autoLock,
        allowedSubmissionTypes: next.allowedSubmissionTypes,
        allowedFileTypes: next.allowedFileTypes,
        maxFileSizeMb: next.maxFileSizeMb,
        maxFilesPerSubmission: next.maxFilesPerSubmission,
        assignNotify: next.assignNotify,
        submitNotify: next.submitNotify,
        reminderLead: next.reminderLead,
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("common.retry"), false);
    }
  };

  const openSettingsPicker = (key: SettingsPickerKey) => {
    let initial: string[] = [];
    if (key === "subTypes") initial = subTypesToLabels(hwSettings.allowedSubmissionTypes);
    else if (key === "fileTypes") initial = [...hwSettings.allowedFileTypes];
    else if (key === "maxSize") initial = [`${hwSettings.maxFileSizeMb} MB`];
    else if (key === "maxFiles") {
      initial = [
        `${hwSettings.maxFilesPerSubmission} ${hwSettings.maxFilesPerSubmission === 1 ? "File" : "Files"}`,
      ];
    } else if (key === "reminder") initial = [hwSettings.reminderLead];

    setSettingsPickerDraft(initial);
    setSettingsPickerKey(key);
  };

  const handleSaveSettingsPicker = () => {
    if (!settingsPickerKey || settingsPickerDraft.length === 0) {
      setSettingsPickerKey(null);
      return;
    }
    const cfg = SETTINGS_PICKER_OPTIONS[settingsPickerKey];
    if (settingsPickerKey === "subTypes") {
      const nextTypes = labelsToSubTypes(settingsPickerDraft);
      if (!nextTypes.includes(createSubmissionType)) {
        setCreateSubmissionType(nextTypes[0]!);
      }
      void saveHwSettingsUpdate({ allowedSubmissionTypes: nextTypes }, `${cfg.title} saved`);
    } else if (settingsPickerKey === "fileTypes") {
      void saveHwSettingsUpdate({ allowedFileTypes: [...settingsPickerDraft] }, `${cfg.title} saved`);
    } else if (settingsPickerKey === "maxSize") {
      const num = Number.parseInt(settingsPickerDraft[0] ?? "10", 10) || 10;
      void saveHwSettingsUpdate({ maxFileSizeMb: num }, `${cfg.title} saved`);
    } else if (settingsPickerKey === "maxFiles") {
      const num = Number.parseInt(settingsPickerDraft[0] ?? "5", 10) || 5;
      void saveHwSettingsUpdate({ maxFilesPerSubmission: num }, `${cfg.title} saved`);
    } else if (settingsPickerKey === "reminder") {
      void saveHwSettingsUpdate(
        { reminderLead: settingsPickerDraft[0] ?? "1 Day Before" },
        `${cfg.title} saved`,
      );
    }
    setSettingsPickerKey(null);
  };

  const handleSaveCutoffTime = () => {
    const clean = cutoffDraftInput.trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clean)) {
      showToast("Enter time in 24h HH:MM format (e.g. 23:59)", false);
      return;
    }
    setCutoffModalOpen(false);
    void saveHwSettingsUpdate({ cutoffTime: clean }, "Submission cut-off time updated");
  };

  const handleSyncHomeworkServer = async () => {
    setSyncingSettingsData(true);
    try {
      await portalQuery.refetch();
      showToast("Homework data synced with server");
    } catch {
      showToast(t("common.retry"), false);
    } finally {
      setSyncingSettingsData(false);
    }
  };

  const handleClearLocalHomeworkCache = async () => {
    setCacheModalOpen(false);
    await Promise.all([
      deleteSecureValue(HW_PREFS_KEY).catch(() => undefined),
      deleteSecureValue(HW_SETTINGS_STORAGE_KEY).catch(() => undefined),
    ]);
    setCreateAttachments([]);
    showToast("Local homework cache cleared");
  };

  const renderSettingToggle = (
    checked: boolean,
    label: string,
    onToggle: (next: boolean) => void,
  ) => (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onToggle(!checked)}
      style={webNoOutline}
    >
      {checked ? (
        <LinearGradient
          colors={ACTIVE_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.hwToggleTrack}
        >
          <View style={[styles.hwToggleKnob, styles.hwToggleKnobOn]} />
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.hwToggleTrack,
            { backgroundColor: isDark ? tokens.surfaceBorder : "#E5E7F5" },
          ]}
        >
          <View style={styles.hwToggleKnob} />
        </View>
      )}
    </Pressable>
  );

  // Clean compact hero matching the HTML mockup (no crowded subtitle!)
  const hero = (
    <TeacherPageHeroHeader
      title={
        activeTab === "create"
          ? t("teacher.hwCreateCta")
          : activeTab === "submissions"
            ? "Homework Submissions"
            : activeTab === "settings"
              ? "Homework Settings"
              : t("teacher.hwPageTitle")
      }
      icon={
        activeTab === "create" ? (
          <FilePlus2 size={24} color="#FFFFFF" />
        ) : activeTab === "settings" ? (
          <Settings size={24} color="#FFFFFF" />
        ) : (
          <BookOpen size={24} color="#FFFFFF" />
        )
      }
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(driver)/teacher-home" as Href);
        }
      }}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <ScreenScaffold
        hero={hero}
        overlapOffset={-18}
        refreshing={portalQuery.isRefetching}
        onRefresh={() => void portalQuery.refetch()}
        contentBottomPadding={120}
      >
        <View
          style={[
            styles.contentOuter,
            {
              maxWidth: contentMaxWidth,
            },
          ]}
        >
          {!isOnline ? <OfflineBanner /> : null}
          {portalQuery.isError ? (
            <ErrorBanner
              message={
                portalQuery.error instanceof Error
                  ? portalQuery.error.message
                  : t("common.retry")
              }
              onRetry={() => void portalQuery.refetch()}
            />
          ) : null}

          {/* 4-Tab Segmented Navigation Pill — fits all 4 tabs cleanly in 1 row */}
          <StaggeredSection index={0}>
            <View
              accessibilityRole="tablist"
              style={[
                styles.tabsCard,
                {
                  backgroundColor: surfaceCardBg,
                  borderColor: subtleBorder,
                },
              ]}
            >
              {tabItems.map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setActiveTab(tab.key)}
                    style={({ pressed }) => [
                      styles.tabTouch,
                      { flex: tab.flex, opacity: pressed ? 0.86 : 1 },
                      webNoOutline,
                    ]}
                  >
                    {active ? (
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.tabPillActive}
                      >
                        {tab.showCreateIcon ? (
                          <PlusSquare size={14} color="#FFFFFF" />
                        ) : null}
                        <Text
                          style={[
                            styles.tabTextActive,
                            { fontSize: isCompact ? 11 : 12 },
                          ]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.82}
                        >
                          {tab.label}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.tabPillIdle}>
                        {tab.showCreateIcon ? (
                          <PlusSquare size={14} color={tokens.primary} />
                        ) : null}
                        <Text
                          style={[
                            styles.tabTextIdle,
                            {
                              color: tokens.textPrimary,
                              fontSize: isCompact ? 11 : 12,
                            },
                          ]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.82}
                        >
                          {tab.label}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </StaggeredSection>

          <Animated.View style={[tabMotion, { gap: 12 }]}>
            {/* ================ TAB 1: ALL HOMEWORK ================ */}
            {activeTab === "all" ? (
              <>
                {/* 3-Column Filter Pills (exact HTML mockup rhythm) */}
                <View style={styles.filterRow}>
                  <Pressable
                    onPress={() => setPickerModal("class")}
                    style={({ pressed }) => [
                      styles.filterChip,
                      webNoOutline,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <GraduationCap size={14} color={tokens.primary} />
                    <Text
                      style={[
                        styles.filterText,
                        { color: tokens.textPrimary, fontSize: isCompact ? 11 : 12 },
                      ]}
                      numberOfLines={1}
                    >
                      {activeClassFilterLabel}
                    </Text>
                    <ChevronDown size={14} color={tokens.textMuted} />
                  </Pressable>

                  <Pressable
                    onPress={() => setPickerModal("subject")}
                    style={({ pressed }) => [
                      styles.filterChip,
                      webNoOutline,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <BookOpen size={14} color={tokens.primary} />
                    <Text
                      style={[
                        styles.filterText,
                        { color: tokens.textPrimary, fontSize: isCompact ? 11 : 12 },
                      ]}
                      numberOfLines={1}
                    >
                      {activeSubjectFilterLabel}
                    </Text>
                    <ChevronDown size={14} color={tokens.textMuted} />
                  </Pressable>

                  <Pressable
                    onPress={() => setPickerModal("range")}
                    style={({ pressed }) => [
                      styles.filterChip,
                      webNoOutline,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <CalendarIcon size={14} color={tokens.primary} />
                    <Text
                      style={[
                        styles.filterText,
                        { color: tokens.textPrimary, fontSize: isCompact ? 11 : 12 },
                      ]}
                      numberOfLines={1}
                    >
                      {dateRangeLabel}
                    </Text>
                    <ChevronDown size={14} color={tokens.textMuted} />
                  </Pressable>
                </View>

                {/* 4 Equal-Width Summary KPI Cards */}
                <View style={styles.summaryGrid}>
                  <View
                    style={[
                      styles.summaryCard,
                      {
                        backgroundColor: kpiColors.totalBg,
                        borderColor: kpiColors.totalBorder,
                      },
                    ]}
                  >
                    <FileText size={20} color={tokens.primary} />
                    <Text style={[styles.summaryNum, { color: tokens.textPrimary }]}>
                      {summaryStats.totalHomework}
                    </Text>
                    <Text
                      style={[styles.summaryLabel, { color: tokens.textMuted }]}
                      numberOfLines={2}
                    >
                      {t("teacher.hwTotal")}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.summaryCard,
                      {
                        backgroundColor: kpiColors.assignedBg,
                        borderColor: kpiColors.assignedBorder,
                      },
                    ]}
                  >
                    <Send size={20} color={tokens.electricBlue} />
                    <Text style={[styles.summaryNum, { color: tokens.textPrimary }]}>
                      {summaryStats.assigned}
                    </Text>
                    <Text
                      style={[styles.summaryLabel, { color: tokens.textMuted }]}
                      numberOfLines={2}
                    >
                      {t("teacher.hwAssigned")}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.summaryCard,
                      {
                        backgroundColor: kpiColors.submittedBg,
                        borderColor: kpiColors.submittedBorder,
                      },
                    ]}
                  >
                    <CheckCircle2 size={20} color={tokens.success} />
                    <Text style={[styles.summaryNum, { color: tokens.textPrimary }]}>
                      {summaryStats.submitted}
                    </Text>
                    <Text
                      style={[styles.summaryLabel, { color: tokens.textMuted }]}
                      numberOfLines={2}
                    >
                      {t("teacher.hwSubmitted")}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.summaryCard,
                      {
                        backgroundColor: kpiColors.pendingBg,
                        borderColor: kpiColors.pendingBorder,
                      },
                    ]}
                  >
                    <Clock size={20} color={tokens.warning} />
                    <Text style={[styles.summaryNum, { color: tokens.textPrimary }]}>
                      {summaryStats.pending}
                    </Text>
                    <Text
                      style={[styles.summaryLabel, { color: tokens.textMuted }]}
                      numberOfLines={2}
                    >
                      {t("teacher.hwPending")}
                    </Text>
                  </View>
                </View>

                {/* Homework List Card */}
                <View
                  style={[
                    styles.mainCard,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                    },
                  ]}
                >
                  <View
                    style={[styles.cardHeader, { borderBottomColor: subtleBorder }]}
                  >
                    <View style={styles.cardHeaderTitleRow}>
                      <FileText size={20} color={tokens.primary} />
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {t("teacher.hwListHeading")}
                      </Text>
                    </View>

                    {/* List / Calendar Icon Toggle */}
                    <View
                      style={[
                        styles.viewToggleWrap,
                        {
                          backgroundColor: isDark ? tokens.lavenderBg : "#F1ECFF",
                          borderColor: subtleBorder,
                        },
                      ]}
                    >
                      <Pressable
                        onPress={() => setViewMode("list")}
                        accessibilityRole="button"
                        accessibilityLabel="List view"
                        accessibilityState={{ selected: viewMode === "list" }}
                        style={webNoOutline}
                      >
                        {viewMode === "list" ? (
                          <LinearGradient
                            colors={ACTIVE_GRADIENT}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.toggleBtnActive}
                          >
                            <List size={16} color="#FFFFFF" />
                          </LinearGradient>
                        ) : (
                          <View style={styles.toggleBtnIdle}>
                            <List size={16} color={tokens.primary} />
                          </View>
                        )}
                      </Pressable>

                      <Pressable
                        onPress={() => setViewMode("calendar")}
                        accessibilityRole="button"
                        accessibilityLabel="Calendar view"
                        accessibilityState={{ selected: viewMode === "calendar" }}
                        style={webNoOutline}
                      >
                        {viewMode === "calendar" ? (
                          <LinearGradient
                            colors={ACTIVE_GRADIENT}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.toggleBtnActive}
                          >
                            <CalendarIcon size={15} color="#FFFFFF" />
                          </LinearGradient>
                        ) : (
                          <View style={styles.toggleBtnIdle}>
                            <CalendarIcon size={15} color={tokens.primary} />
                          </View>
                        )}
                      </Pressable>
                    </View>
                  </View>

                  {viewMode === "list" ? (
                    <>
                      {pageItems.length === 0 ? (
                        <View style={styles.emptyWrap}>
                          <View
                            style={[
                              styles.emptyIconCircle,
                              { backgroundColor: tokens.lavenderBg },
                            ]}
                          >
                            <BookOpen size={26} color={tokens.primary} />
                          </View>
                          <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                            {t("teacher.noHomeworkYet")}
                          </Text>
                          <Text style={[styles.emptySub, { color: tokens.textMuted }]}>
                            {t("teacher.hwEmptyHint")}
                          </Text>
                          <View style={{ marginTop: 4, minWidth: 180 }}>
                            <PrimaryButton
                              label={t("teacher.hwCreateCta")}
                              onPress={() => setActiveTab("create")}
                            />
                          </View>
                        </View>
                      ) : (
                        <View>
                          {pageItems.map((hw, idx) => {
                            const visual = getSubjectTileVisual(hw.subject, idx, tokens);
                            const pendingCount = Math.max(0, hw.totalStudents - hw.submittedCount);
                            const isLast = idx === pageItems.length - 1;
                            return (
                              <Pressable
                                key={hwKey(hw)}
                                onPress={() => {
                                  setSelectedHwKey(hwKey(hw));
                                  setActiveTab("submissions");
                                }}
                                style={({ pressed }) => [
                                  styles.hwRow,
                                  webNoOutline,
                                  {
                                    paddingHorizontal: isCompact ? 10 : 14,
                                    opacity: pressed ? 0.78 : 1,
                                  },
                                  !isLast && {
                                    borderBottomWidth: StyleSheet.hairlineWidth,
                                    borderBottomColor: subtleBorder,
                                  },
                                ]}
                              >
                                <View style={styles.hwRowLeft}>
                                  <View
                                    style={[
                                      styles.subjectTile,
                                      { backgroundColor: visual.bg },
                                    ]}
                                  >
                                    {visual.icon}
                                  </View>
                                  <View style={{ flex: 1, minWidth: 0 }}>
                                    <Text
                                      style={[
                                        styles.hwTitle,
                                        {
                                          color: tokens.textPrimary,
                                          fontSize: isCompact ? 12.5 : 13.5,
                                        },
                                      ]}
                                      numberOfLines={1}
                                    >
                                      {hw.title}
                                    </Text>
                                    <Text
                                      style={[
                                        styles.hwMeta,
                                        { color: tokens.textMuted },
                                      ]}
                                      numberOfLines={1}
                                    >
                                      {formatClassLabel(hw.className, hw.sectionName)} · Due:{" "}
                                      {formatDisplayDate(hw.dueDate)}
                                    </Text>
                                  </View>
                                </View>

                                <View
                                  style={[
                                    styles.hwRowRight,
                                    isWide && { gap: 10 },
                                  ]}
                                >
                                  <View
                                    style={[
                                      styles.pillStack,
                                      isWide && styles.pillStackWide,
                                    ]}
                                  >
                                    <View
                                      style={[
                                        styles.statusPill,
                                        { backgroundColor: tokens.successTintBg },
                                      ]}
                                    >
                                      <Check size={11} color={tokens.successTintText} />
                                      <Text
                                        style={[
                                          styles.statusPillText,
                                          {
                                            color: tokens.successTintText,
                                            fontSize: isCompact ? 10 : 11,
                                          },
                                        ]}
                                        numberOfLines={1}
                                      >
                                        {hw.submittedCount} {t("teacher.hwSubmittedShort")}
                                      </Text>
                                    </View>
                                    <View
                                      style={[
                                        styles.statusPill,
                                        { backgroundColor: tokens.pinkTintBg },
                                      ]}
                                    >
                                      <Clock size={11} color={tokens.pinkTintText} />
                                      <Text
                                        style={[
                                          styles.statusPillText,
                                          {
                                            color: tokens.pinkTintText,
                                            fontSize: isCompact ? 10 : 11,
                                          },
                                        ]}
                                        numberOfLines={1}
                                      >
                                        {pendingCount} {t("teacher.hwPendingShort")}
                                      </Text>
                                    </View>
                                  </View>

                                  <Pressable
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Actions for ${hw.title}`}
                                    onPress={() => setActionHw(hw)}
                                    style={({ pressed }) => [
                                      styles.moreBtn,
                                      webNoOutline,
                                      pressed && { backgroundColor: tokens.lavenderBg },
                                    ]}
                                  >
                                    <MoreHorizontal size={18} color={tokens.textMuted} />
                                  </Pressable>
                                </View>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}

                      {/* Pagination Footer */}
                      {filteredHomework.length > 0 ? (
                        <View
                          style={[
                            styles.paginationBar,
                            { borderTopColor: subtleBorder },
                          ]}
                        >
                          <Text
                            style={[
                              styles.paginationInfo,
                              { color: tokens.textMuted },
                            ]}
                          >
                            {t("teacher.hwShowingRange", {
                              from: pageStart + 1,
                              to: Math.min(pageStart + pageItems.length, filteredHomework.length),
                              total: filteredHomework.length,
                            })}
                          </Text>

                          <View style={styles.pageBtnRow}>
                            <Pressable
                              disabled={safePage <= 1}
                              onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                              accessibilityRole="button"
                              accessibilityLabel="Previous page"
                              style={[
                                styles.pageBtn,
                                webNoOutline,
                                {
                                  borderColor: subtleBorder,
                                  backgroundColor: surfaceCardBg,
                                  opacity: safePage <= 1 ? 0.4 : 1,
                                },
                              ]}
                            >
                              <ChevronLeft size={16} color={tokens.textMuted} />
                            </Pressable>

                            {visiblePageNumbers.map((p) => {
                              const isActive = p === safePage;
                              return (
                                <Pressable
                                  key={p}
                                  onPress={() => setCurrentPage(p)}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: isActive }}
                                  style={[
                                    styles.pageBtn,
                                    webNoOutline,
                                    isActive
                                      ? {
                                          backgroundColor: "#6815F5",
                                          borderColor: "#6815F5",
                                        }
                                      : {
                                          borderColor: subtleBorder,
                                          backgroundColor: surfaceCardBg,
                                        },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.pageBtnText,
                                      {
                                        color: isActive ? "#FFFFFF" : tokens.textPrimary,
                                      },
                                    ]}
                                  >
                                    {p}
                                  </Text>
                                </Pressable>
                              );
                            })}

                            <Pressable
                              disabled={safePage >= totalPages}
                              onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                              accessibilityRole="button"
                              accessibilityLabel="Next page"
                              style={[
                                styles.pageBtn,
                                webNoOutline,
                                {
                                  borderColor: subtleBorder,
                                  backgroundColor: surfaceCardBg,
                                  opacity: safePage >= totalPages ? 0.4 : 1,
                                },
                              ]}
                            >
                              <ChevronRight size={16} color={tokens.textMuted} />
                            </Pressable>
                          </View>
                        </View>
                      ) : null}
                    </>
                  ) : (
                    /* Calendar View */
                    <View style={styles.calendarWrap}>
                      <View style={styles.calendarHeader}>
                        <Pressable
                          hitSlop={8}
                          onPress={() =>
                            setCalendarMonth((prev) =>
                              prev.month === 0
                                ? { year: prev.year - 1, month: 11 }
                                : { year: prev.year, month: prev.month - 1 },
                            )
                          }
                          style={[styles.calNavBtn, webNoOutline, { borderColor: subtleBorder }]}
                        >
                          <ChevronLeft size={16} color={tokens.primary} />
                        </Pressable>
                        <Text style={[styles.calTitle, { color: tokens.textPrimary }]}>
                          {MONTH_NAMES[calendarMonth.month]} {calendarMonth.year} Deadlines
                        </Text>
                        <Pressable
                          hitSlop={8}
                          onPress={() =>
                            setCalendarMonth((prev) =>
                              prev.month === 11
                                ? { year: prev.year + 1, month: 0 }
                                : { year: prev.year, month: prev.month + 1 },
                            )
                          }
                          style={[styles.calNavBtn, webNoOutline, { borderColor: subtleBorder }]}
                        >
                          <ChevronRight size={16} color={tokens.primary} />
                        </Pressable>
                      </View>

                      <View style={styles.weekdayRow}>
                        {["S", "M", "T", "W", "T", "F", "S"].map((wd, idx) => (
                          <Text
                            key={`${wd}-${idx}`}
                            style={[styles.weekdayText, { color: tokens.textMuted }]}
                          >
                            {wd}
                          </Text>
                        ))}
                      </View>

                      <View style={styles.calendarGrid}>
                        {calendarDays.cells.map((cell, idx) => {
                          if (!cell.iso || !cell.day) {
                            return <View key={`blank-${idx}`} style={styles.calCell} />;
                          }
                          const hasItems = cell.items.length > 0;
                          const isSelected = selectedCalendarDay === cell.iso;
                          return (
                            <Pressable
                              key={cell.iso}
                              disabled={!hasItems}
                              onPress={() => setSelectedCalendarDay(cell.iso)}
                              style={[
                                styles.calCell,
                                webNoOutline,
                                hasItems && {
                                  backgroundColor: isSelected
                                    ? "#6815F5"
                                    : tokens.lavenderBg,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.calDayNum,
                                  {
                                    color: isSelected
                                      ? "#FFFFFF"
                                      : hasItems
                                        ? tokens.textPrimary
                                        : tokens.textMuted,
                                    opacity: hasItems ? 1 : 0.42,
                                  },
                                ]}
                              >
                                {cell.day}
                              </Text>
                              {hasItems ? (
                                <View
                                  style={[
                                    styles.calDot,
                                    {
                                      backgroundColor: isSelected
                                        ? "#FFFFFF"
                                        : tokens.primary,
                                    },
                                  ]}
                                />
                              ) : null}
                            </Pressable>
                          );
                        })}
                      </View>

                      {selectedCalendarDay && selectedDayHomework.length > 0 ? (
                        <View
                          style={[
                            styles.calDetailBox,
                            {
                              backgroundColor: tokens.lavenderBg,
                              borderColor: subtleBorder,
                            },
                          ]}
                        >
                          <Text style={[styles.calDetailTitle, { color: tokens.textPrimary }]}>
                            {formatDisplayDate(selectedCalendarDay)} ({selectedDayHomework.length})
                          </Text>
                          {selectedDayHomework.map((hw) => (
                            <Pressable
                              key={hwKey(hw)}
                              onPress={() => {
                                setSelectedHwKey(hwKey(hw));
                                setActiveTab("submissions");
                              }}
                              style={styles.calDetailRow}
                            >
                              <Text
                                style={[styles.calDetailItem, { color: tokens.textPrimary }]}
                                numberOfLines={1}
                              >
                                {hw.title} · {hw.subject}
                              </Text>
                              <Text style={[styles.calDetailMeta, { color: tokens.primary }]}>
                                {hw.submittedCount}/{hw.totalStudents}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : (
                        <Text style={[styles.calHint, { color: tokens.textMuted }]}>
                          {t("teacher.hwCalendarHint")}
                        </Text>
                      )}
                    </View>
                  )}
                </View>

                {/* Bottom Export Action Cards (2 Equal-Width matching HTML mockup) */}
                {renderExportActions()}
              </>
            ) : null}

            {/* ================ TAB 2: CREATE HOMEWORK ================ */}
            {activeTab === "create" ? (
              <View style={{ gap: 12 }}>
                {/* Saved SaaS Drafts Strip */}
                {savedDrafts.length > 0 ? (
                  <View
                    style={[
                      styles.mainCard,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                        padding: SPACING.md,
                        gap: 8,
                      },
                    ]}
                  >
                    <View style={styles.sectionHeadingRow}>
                      <View style={styles.cardHeaderTitleRow}>
                        <Bookmark size={15} color={tokens.primary} />
                        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                          Saved Drafts ({savedDrafts.length})
                        </Text>
                      </View>
                      {activeDraftId ? (
                        <Text style={[styles.hwMeta, { color: tokens.primary }]}>
                          Editing draft
                        </Text>
                      ) : null}
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        {savedDrafts.map((draft) => {
                          const isLoaded = activeDraftId === draft.id;
                          return (
                            <View
                              key={draft.id}
                              style={[
                                styles.draftChip,
                                {
                                  backgroundColor: isLoaded
                                    ? isDark
                                      ? "rgba(112, 40, 228, 0.28)"
                                      : tokens.lavenderBg
                                    : isDark
                                      ? tokens.surfaceElevated
                                      : "#F7F8FF",
                                  borderColor: isLoaded ? "#6815F5" : subtleBorder,
                                },
                              ]}
                            >
                              <Pressable
                                onPress={() => handleLoadDraft(draft)}
                                style={[webNoOutline, { flexShrink: 1 }]}
                              >
                                <Text
                                  style={[styles.draftTitle, { color: tokens.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {draft.title || "Untitled"}
                                </Text>
                                <Text
                                  style={[styles.draftMeta, { color: tokens.textMuted }]}
                                  numberOfLines={1}
                                >
                                  {formatClassLabel(draft.className, draft.sectionName)} ·{" "}
                                  {draft.subject || "Subject"}
                                </Text>
                              </Pressable>
                              <Pressable
                                hitSlop={8}
                                onPress={() => void handleDeleteDraft(draft.id)}
                                accessibilityLabel="Delete draft"
                                style={webNoOutline}
                              >
                                <X size={14} color={tokens.textMuted} />
                              </Pressable>
                            </View>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>
                ) : null}

                {/* Creation Permission Paused Notice */}
                {!hwSettings.creationPermission ? (
                  <View
                    style={[
                      styles.subSettingsBox,
                      {
                        backgroundColor: tokens.warningTintBg,
                        borderColor: tokens.warning,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      },
                    ]}
                  >
                    <Text style={[styles.hwMeta, { color: tokens.warningTintText, flex: 1 }]}>
                      Homework creation is paused in Homework Settings.
                    </Text>
                    <Pressable
                      onPress={() => setActiveTab("settings")}
                      style={webNoOutline}
                    >
                      <Text style={[styles.inlineLinkText, { color: tokens.primary }]}>
                        Enable
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                {/* Main Create Form Card */}
                <View
                  style={[
                    styles.mainCard,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      padding: SPACING.lg,
                      gap: SPACING.md,
                    },
                  ]}
                >
                  {/* 2-Column Class & Section + Subject */}
                  <View style={styles.createTwoColRow}>
                    <View style={[styles.fieldGroup, { flex: 1, minWidth: 0 }]}>
                      <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                        {t("teacher.hwClassLabel")}{" "}
                        <Text style={{ color: tokens.pink }}>*</Text>
                      </Text>
                      <Pressable
                        onPress={() => setPickerModal("createClass")}
                        style={[
                          styles.selectInputRich,
                          webNoOutline,
                          {
                            backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                            borderColor: subtleBorder,
                          },
                        ]}
                      >
                        <GraduationCap size={15} color={tokens.primary} />
                        <Text
                          style={[styles.selectInputText, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {activeCreateClass
                            ? activeCreateClass.label
                            : t("teacher.hwSelectClassFirst")}
                        </Text>
                        <ChevronDown size={15} color={tokens.textMuted} />
                      </Pressable>
                    </View>

                    <View style={[styles.fieldGroup, { flex: 1, minWidth: 0 }]}>
                      <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                        {t("teacher.hwSubjectLabel")}{" "}
                        <Text style={{ color: tokens.pink }}>*</Text>
                      </Text>
                      <Pressable
                        onPress={() => setPickerModal("createSubject")}
                        style={[
                          styles.selectInputRich,
                          webNoOutline,
                          {
                            backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                            borderColor: subtleBorder,
                          },
                        ]}
                      >
                        <BookOpen size={15} color={tokens.primary} />
                        <Text
                          style={[
                            styles.selectInputText,
                            {
                              color: createSubject.trim()
                                ? tokens.textPrimary
                                : tokens.textMuted,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {createSubject.trim() || "Select Subject"}
                        </Text>
                        <ChevronDown size={15} color={tokens.textMuted} />
                      </Pressable>
                    </View>
                  </View>

                  {/* Homework Title */}
                  <View style={styles.fieldGroup}>
                    <View style={styles.labelWithIcon}>
                      <FileText size={15} color={tokens.primary} />
                      <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                        {t("teacher.hwTitleLabel")}{" "}
                        <Text style={{ color: tokens.pink }}>*</Text>
                      </Text>
                    </View>
                    <TextInput
                      value={createTitle}
                      onChangeText={(val) => {
                        setCreateTitle(val);
                        if (val.trim().length >= 2) {
                          setCreateErrors((prev) => ({ ...prev, title: undefined }));
                        }
                      }}
                      placeholder="e.g. Algebra – Exercise 3.2"
                      placeholderTextColor={tokens.textMuted}
                      style={[
                        styles.textInput,
                        webNoOutline,
                        {
                          backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                          borderColor: createErrors.title ? tokens.pink : subtleBorder,
                          color: tokens.textPrimary,
                        },
                      ]}
                    />
                    {createErrors.title ? (
                      <Text style={[styles.inlineErrorText, { color: tokens.pink }]}>
                        {createErrors.title}
                      </Text>
                    ) : null}
                  </View>

                  {/* Instructions / Description Rich Toolbar Editor */}
                  <View style={styles.fieldGroup}>
                    <View style={styles.sectionHeadingRow}>
                      <View style={styles.labelWithIcon}>
                        <Edit3 size={15} color={tokens.primary} />
                        <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                          Instructions / Description{" "}
                          <Text style={{ color: tokens.pink }}>*</Text>
                        </Text>
                      </View>
                      <Text style={[styles.charCounterText, { color: tokens.textMuted }]}>
                        {createRemarks.trim().length} chars
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.rteContainer,
                        {
                          backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                          borderColor: createErrors.instructions ? tokens.pink : subtleBorder,
                        },
                      ]}
                    >
                      {/* Formatting Toolbar */}
                      <View
                        style={[
                          styles.rteToolbar,
                          {
                            backgroundColor: isDark
                              ? "rgba(112, 40, 228, 0.16)"
                              : "rgba(241, 236, 255, 0.65)",
                            borderBottomColor: subtleBorder,
                          },
                        ]}
                      >
                        <View style={styles.rteGroup}>
                          {(
                            [
                              { cmd: "bold" as const, icon: Bold, label: "Bold" },
                              { cmd: "italic" as const, icon: Italic, label: "Italic" },
                              { cmd: "underline" as const, icon: Underline, label: "Underline" },
                              { cmd: "bullet" as const, icon: List, label: "Bulleted list" },
                              { cmd: "numbered" as const, icon: ListOrdered, label: "Numbered list" },
                              { cmd: "alignLeft" as const, icon: AlignLeft, label: "Align left" },
                            ] as const
                          ).map((tool) => {
                            const ToolIcon = tool.icon;
                            return (
                              <Pressable
                                key={tool.cmd}
                                accessibilityLabel={tool.label}
                                onPress={() => applyInstructionsFormat(tool.cmd)}
                                style={({ pressed }) => [
                                  styles.rteBtn,
                                  webNoOutline,
                                  {
                                    backgroundColor: pressed
                                      ? tokens.lavenderBg
                                      : "transparent",
                                  },
                                ]}
                              >
                                <ToolIcon size={15} color={tokens.textPrimary} />
                              </Pressable>
                            );
                          })}
                          <View
                            style={[styles.rteDivider, { backgroundColor: subtleBorder }]}
                          />
                          <Pressable
                            accessibilityLabel="Insert link"
                            onPress={() => setLinkModalOpen(true)}
                            style={[styles.rteBtn, webNoOutline]}
                          >
                            <LinkIcon size={15} color={tokens.textPrimary} />
                          </Pressable>
                          <Pressable
                            accessibilityLabel="Insert image"
                            onPress={() =>
                              showToast("Use Attachments below to include reference images")
                            }
                            style={[styles.rteBtn, webNoOutline]}
                          >
                            <ImageIcon size={15} color={tokens.textPrimary} />
                          </Pressable>
                        </View>

                        <Pressable
                          accessibilityLabel="Toggle fullscreen editor"
                          onPress={() => setEditorFullscreen((prev) => !prev)}
                          style={[styles.rteBtn, webNoOutline]}
                        >
                          {editorFullscreen ? (
                            <Minimize2 size={15} color={tokens.primary} />
                          ) : (
                            <Maximize2 size={15} color={tokens.textMuted} />
                          )}
                        </Pressable>
                      </View>

                      <TextInput
                        value={createRemarks}
                        onChangeText={(val) => {
                          setCreateRemarks(val);
                          if (val.trim().length > 0) {
                            setCreateErrors((prev) => ({
                              ...prev,
                              instructions: undefined,
                            }));
                          }
                        }}
                        onSelectionChange={(e) => setInstructionsSelection(e.nativeEvent.selection)}
                        placeholder="Write homework details, instructions, or reference notes..."
                        placeholderTextColor={tokens.textMuted}
                        multiline
                        style={[
                          styles.rteInput,
                          webNoOutline,
                          {
                            color: tokens.textPrimary,
                            minHeight: editorFullscreen ? 210 : 96,
                          },
                        ]}
                      />
                    </View>
                    {createErrors.instructions ? (
                      <Text style={[styles.inlineErrorText, { color: tokens.pink }]}>
                        {createErrors.instructions}
                      </Text>
                    ) : null}
                  </View>

                  {/* Assign Date & Due Date */}
                  <View style={styles.fieldGroup}>
                    <View style={styles.createTwoColRow}>
                      <View style={[styles.fieldGroup, { flex: 1, minWidth: 0 }]}>
                        <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                          Assign Date <Text style={{ color: tokens.pink }}>*</Text>
                        </Text>
                        <View
                          style={[
                            styles.dateInputWrap,
                            {
                              backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                              borderColor: createErrors.date ? tokens.pink : subtleBorder,
                            },
                          ]}
                        >
                          <CalendarIcon size={15} color={tokens.primary} />
                          <TextInput
                            value={createAssignDate}
                            onChangeText={(val) => {
                              setCreateAssignDate(val);
                              validateCreateDates(val, createDueDate);
                            }}
                            placeholder="YYYY-MM-DD"
                            placeholderTextColor={tokens.textMuted}
                            style={[styles.dateInputText, webNoOutline, { color: tokens.textPrimary }]}
                          />
                        </View>
                      </View>

                      <View style={[styles.fieldGroup, { flex: 1, minWidth: 0 }]}>
                        <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                          Due Date <Text style={{ color: tokens.pink }}>*</Text>
                        </Text>
                        <View
                          style={[
                            styles.dateInputWrap,
                            {
                              backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                              borderColor: createErrors.date ? tokens.pink : subtleBorder,
                            },
                          ]}
                        >
                          <CalendarIcon size={15} color={tokens.primary} />
                          <TextInput
                            value={createDueDate}
                            onChangeText={(val) => {
                              setCreateDueDate(val);
                              validateCreateDates(createAssignDate, val);
                            }}
                            placeholder="YYYY-MM-DD"
                            placeholderTextColor={tokens.textMuted}
                            style={[styles.dateInputText, webNoOutline, { color: tokens.textPrimary }]}
                          />
                        </View>
                      </View>
                    </View>

                    {createErrors.date ? (
                      <Text style={[styles.inlineErrorText, { color: tokens.pink }]}>
                        {createErrors.date}
                      </Text>
                    ) : null}

                    <View style={styles.quickChipRow}>
                      {[
                        { label: "Tomorrow", days: 1 },
                        { label: "+2 Days", days: 2 },
                        { label: "+3 Days", days: 3 },
                        { label: "Next Week", days: 7 },
                      ].map((preset) => {
                        const baseIso = isIsoDate(createAssignDate) ? createAssignDate : todayIso;
                        const target = addDaysIso(baseIso, preset.days);
                        const active = createDueDate === target;
                        return (
                          <Pressable
                            key={preset.label}
                            onPress={() => {
                              setCreateDueDate(target);
                              validateCreateDates(createAssignDate, target);
                            }}
                            style={[
                              styles.presetChip,
                              webNoOutline,
                              {
                                backgroundColor: active ? "#6815F5" : tokens.lavenderBg,
                                borderColor: active ? "#6815F5" : subtleBorder,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.presetChipText,
                                { color: active ? "#FFFFFF" : tokens.primary },
                              ]}
                            >
                              {preset.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Submission Type Radio Cards */}
                  <View style={styles.fieldGroup}>
                    <View style={styles.labelWithIcon}>
                      <Upload size={15} color={tokens.primary} />
                      <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                        Submission Type <Text style={{ color: tokens.pink }}>*</Text>
                      </Text>
                    </View>

                    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
                      {(
                        [
                          {
                            type: "FILE" as const,
                            title: "File Submission",
                            subtitle: "Upload PDF, DOC, or image files",
                            icon: Upload,
                          },
                          {
                            type: "LINK" as const,
                            title: "Link Submission",
                            subtitle: "Submit a Google Drive or web link",
                            icon: LinkIcon,
                          },
                          {
                            type: "TEXT" as const,
                            title: "Text Submission",
                            subtitle: "Write and submit answers online",
                            icon: Edit3,
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = createSubmissionType === opt.type;
                        const OptIcon = opt.icon;
                        return (
                          <Pressable
                            key={opt.type}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: selected }}
                            onPress={() => setCreateSubmissionType(opt.type)}
                            style={[
                              styles.subTypeCard,
                              webNoOutline,
                              {
                                borderWidth: selected ? 2 : 1,
                                borderColor: selected ? "#6815F5" : subtleBorder,
                                backgroundColor: selected
                                  ? isDark
                                    ? "rgba(112, 40, 228, 0.22)"
                                    : "rgba(241, 236, 255, 0.7)"
                                  : isDark
                                    ? tokens.surfaceElevated
                                    : "#F7F8FF",
                              },
                            ]}
                          >
                            <View style={styles.subTypeLeft}>
                              <View
                                style={[
                                  styles.subTypeIconBox,
                                  {
                                    backgroundColor: selected ? "#6815F5" : tokens.lavenderBg,
                                  },
                                ]}
                              >
                                <OptIcon
                                  size={17}
                                  color={selected ? "#FFFFFF" : tokens.primary}
                                />
                              </View>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text
                                  style={[styles.subTypeTitle, { color: tokens.textPrimary }]}
                                >
                                  {opt.title}
                                </Text>
                                <Text
                                  style={[styles.subTypeSub, { color: tokens.textMuted }]}
                                  numberOfLines={1}
                                >
                                  {opt.subtitle}
                                </Text>
                              </View>
                            </View>
                            <View
                              style={[
                                styles.radioOuter,
                                { borderColor: selected ? "#6815F5" : subtleBorder },
                              ]}
                            >
                              {selected ? <View style={styles.radioInner} /> : null}
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View
                      style={[
                        styles.subSettingsBox,
                        {
                          backgroundColor: isDark
                            ? "rgba(112, 40, 228, 0.14)"
                            : "rgba(241, 236, 255, 0.45)",
                          borderColor: subtleBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.hwMeta, { color: tokens.textPrimary }]}>
                        {SUBMISSION_SETTINGS_TEXT[createSubmissionType]}
                      </Text>
                    </View>
                  </View>

                  {/* Attachments (Optional) */}
                  <View style={styles.fieldGroup}>
                    <View style={styles.sectionHeadingRow}>
                      <View style={styles.labelWithIcon}>
                        <Paperclip size={15} color={tokens.primary} />
                        <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                          Attachments{" "}
                          <Text style={{ color: tokens.textMuted, fontWeight: "500" }}>
                            (Optional)
                          </Text>
                        </Text>
                      </View>
                      <Text style={[styles.charCounterText, { color: tokens.textMuted }]}>
                        {createAttachments.length}{" "}
                        {createAttachments.length === 1 ? "file" : "files"}
                      </Text>
                    </View>

                    <Pressable
                      disabled={uploadingAttachment}
                      onPress={handleUploadFilesClick}
                      style={({ pressed }) => [
                        styles.uploadDropzone,
                        webNoOutline,
                        {
                          backgroundColor: isDark
                            ? "rgba(112, 40, 228, 0.12)"
                            : "rgba(241, 236, 255, 0.35)",
                          borderColor: isDark
                            ? "rgba(167, 139, 250, 0.45)"
                            : "rgba(112, 40, 228, 0.4)",
                          opacity: pressed || uploadingAttachment ? 0.8 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.uploadIconCircle,
                          { backgroundColor: tokens.lavenderBg },
                        ]}
                      >
                        <CloudUpload size={22} color={tokens.primary} />
                      </View>
                      <Text style={[styles.subTypeTitle, { color: tokens.textPrimary }]}>
                        {uploadingAttachment ? "Uploading file..." : "Upload Files"}
                      </Text>
                      <Text style={[styles.hwMeta, { color: tokens.textMuted, textAlign: "center" }]}>
                        {Platform.OS === "web"
                          ? "Tap to browse files (uploaded directly to ScholoNix cloud)"
                          : "Tap to attach a reference file URL"}
                      </Text>
                      <Text
                        style={[
                          styles.hwMeta,
                          { color: tokens.textMuted, textAlign: "center", fontSize: 11 },
                        ]}
                      >
                        Supported: PDF, DOC, DOCX, PPT, JPG, PNG (Max 10 MB each)
                      </Text>
                    </Pressable>

                    {Platform.OS === "web" ? (
                      <Pressable
                        onPress={() => setAttachLinkModalOpen(true)}
                        style={[styles.inlineLinkAction, webNoOutline]}
                      >
                        <LinkIcon size={13} color={tokens.primary} />
                        <Text style={[styles.inlineLinkText, { color: tokens.primary }]}>
                          Or attach a reference URL
                        </Text>
                      </Pressable>
                    ) : null}

                    {createAttachments.length > 0 ? (
                      <View style={{ gap: 6, marginTop: 4 }}>
                        {createAttachments.map((file, idx) => (
                          <View
                            key={`${file.id}-${idx}`}
                            style={[
                              styles.attachmentRow,
                              {
                                backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                                borderColor: subtleBorder,
                              },
                            ]}
                          >
                            <View style={styles.subTypeLeft}>
                              <FileText size={17} color={tokens.primary} />
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text
                                  style={[styles.draftTitle, { color: tokens.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {file.name}
                                </Text>
                                <Text style={[styles.draftMeta, { color: tokens.textMuted }]}>
                                  {file.sizeLabel ??
                                    (file.sizeBytes
                                      ? formatFileSizeLabel(file.sizeBytes)
                                      : "Attached")}
                                </Text>
                              </View>
                            </View>
                            <Pressable
                              hitSlop={8}
                              accessibilityLabel={`Remove ${file.name}`}
                              onPress={() =>
                                setCreateAttachments((prev) => prev.filter((_, i) => i !== idx))
                              }
                              style={[styles.removeAttachBtn, webNoOutline]}
                            >
                              <X size={15} color={tokens.pink} />
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>

                  {/* Assign To */}
                  <View style={styles.fieldGroup}>
                    <View style={styles.labelWithIcon}>
                      <Users size={15} color={tokens.primary} />
                      <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                        Assign To <Text style={{ color: tokens.pink }}>*</Text>
                      </Text>
                    </View>

                    <View accessibilityRole="radiogroup" style={styles.createTwoColRow}>
                      {(
                        [
                          {
                            mode: "ALL" as const,
                            label: `All Students (${allCreateStudentCount})`,
                          },
                          {
                            mode: "SELECTED" as const,
                            label:
                              createTargetMode === "SELECTED" && selectedStudentIds.length > 0
                                ? `Selected (${selectedStudentIds.length})`
                                : "Select Students",
                          },
                        ] as const
                      ).map((opt) => {
                        const active = createTargetMode === opt.mode;
                        return (
                          <Pressable
                            key={opt.mode}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: active }}
                            onPress={() => {
                              setCreateTargetMode(opt.mode);
                              setCreateErrors((prev) => ({ ...prev, students: undefined }));
                              if (opt.mode === "SELECTED") {
                                setStudentSheetOpen(true);
                              }
                            }}
                            style={[
                              styles.assignTargetBtn,
                              webNoOutline,
                              {
                                borderWidth: active ? 2 : 1,
                                borderColor: active ? "#6815F5" : subtleBorder,
                                backgroundColor: active
                                  ? isDark
                                    ? "rgba(112, 40, 228, 0.24)"
                                    : "rgba(241, 236, 255, 0.75)"
                                  : isDark
                                    ? tokens.surfaceElevated
                                    : "#F7F8FF",
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.assignTargetDot,
                                active
                                  ? { backgroundColor: "#6815F5", borderWidth: 0 }
                                  : { borderColor: tokens.textMuted, borderWidth: 1.5 },
                              ]}
                            />
                            <Text
                              style={[styles.assignTargetText, { color: tokens.textPrimary }]}
                              numberOfLines={1}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {createErrors.students ? (
                      <Text style={[styles.inlineErrorText, { color: tokens.pink }]}>
                        {createErrors.students}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {/* Bottom 2-Column Action Buttons: Save as Draft + Assign Homework */}
                <View style={styles.createTwoColRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AnimatedScaleTile
                      disabled={savingDraft || creating}
                      onPress={() => void handleSaveDraft()}
                      style={[
                        styles.draftActionBtn,
                        {
                          backgroundColor: surfaceCardBg,
                          borderColor: isDark
                            ? "rgba(167, 139, 250, 0.45)"
                            : "rgba(112, 40, 228, 0.35)",
                          opacity: savingDraft ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Bookmark size={17} color={tokens.primary} />
                      <Text
                        style={[styles.draftActionText, { color: tokens.primary }]}
                        numberOfLines={1}
                      >
                        {savingDraft ? "Saving..." : "Save as Draft"}
                      </Text>
                    </AnimatedScaleTile>
                  </View>

                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AnimatedScaleTile
                      disabled={creating}
                      onPress={handlePreSubmitHomework}
                      style={[
                        styles.assignActionWrap,
                        { opacity: creating ? 0.75 : 1 },
                      ]}
                    >
                      <LinearGradient
                        colors={ACTIVE_GRADIENT}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.assignActionBtn}
                      >
                        <Send size={17} color="#FFFFFF" />
                        <Text style={styles.assignActionText} numberOfLines={1}>
                          {creating ? t("teacher.hwAssigning") : "Assign Homework"}
                        </Text>
                      </LinearGradient>
                    </AnimatedScaleTile>
                  </View>
                </View>
              </View>
            ) : null}

            {/* ================ TAB 3: SUBMISSIONS ================ */}
            {activeTab === "submissions" ? (
              <View style={{ gap: 12 }}>
                {/* 3-Column Class, Subject & Date Range Filters */}
                <View style={styles.filterRow}>
                  <Pressable
                    onPress={() => setPickerModal("class")}
                    style={({ pressed }) => [
                      styles.filterChip,
                      webNoOutline,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <GraduationCap size={14} color={tokens.primary} />
                    <Text
                      style={[
                        styles.filterText,
                        { color: tokens.textPrimary, fontSize: isCompact ? 11 : 12 },
                      ]}
                      numberOfLines={1}
                    >
                      {activeClassFilterLabel}
                    </Text>
                    <ChevronDown size={14} color={tokens.textMuted} />
                  </Pressable>

                  <Pressable
                    onPress={() => setPickerModal("subject")}
                    style={({ pressed }) => [
                      styles.filterChip,
                      webNoOutline,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <BookOpen size={14} color={tokens.primary} />
                    <Text
                      style={[
                        styles.filterText,
                        { color: tokens.textPrimary, fontSize: isCompact ? 11 : 12 },
                      ]}
                      numberOfLines={1}
                    >
                      {activeSubjectFilterLabel}
                    </Text>
                    <ChevronDown size={14} color={tokens.textMuted} />
                  </Pressable>

                  <Pressable
                    onPress={() => setPickerModal("range")}
                    style={({ pressed }) => [
                      styles.filterChip,
                      webNoOutline,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <CalendarIcon size={14} color={tokens.primary} />
                    <Text
                      style={[
                        styles.filterText,
                        { color: tokens.textPrimary, fontSize: isCompact ? 11 : 12 },
                      ]}
                      numberOfLines={1}
                    >
                      {dateRangeLabel}
                    </Text>
                    <ChevronDown size={14} color={tokens.textMuted} />
                  </Pressable>
                </View>

                {/* Custom Date Range Panel when Custom Range selected */}
                {dateRange === "custom" ? (
                  <View
                    style={[
                      styles.mainCard,
                      styles.createTwoColRow,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                        padding: SPACING.sm,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                        Start Date
                      </Text>
                      <TextInput
                        value={customRangeStart}
                        onChangeText={setCustomRangeStart}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.textInput,
                          webNoOutline,
                          {
                            paddingVertical: 6,
                            backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                            borderColor: subtleBorder,
                            color: tokens.textPrimary,
                          },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                        End Date
                      </Text>
                      <TextInput
                        value={customRangeEnd}
                        onChangeText={setCustomRangeEnd}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.textInput,
                          webNoOutline,
                          {
                            paddingVertical: 6,
                            backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                            borderColor: subtleBorder,
                            color: tokens.textPrimary,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ) : null}

                {/* 4 Equal-Width Submission Summary KPI Cards */}
                <View style={styles.summaryGrid}>
                  {(
                    [
                      {
                        label: "Total Students",
                        value: String(subSummaryMetrics.total),
                        bg: kpiColors.totalBg,
                        border: kpiColors.totalBorder,
                        icon: <Users size={18} color={tokens.primary} />,
                      },
                      {
                        label: "Submitted",
                        value: String(subSummaryMetrics.submitted),
                        bg: kpiColors.submittedBg,
                        border: kpiColors.submittedBorder,
                        icon: <CheckCircle2 size={18} color={tokens.success} />,
                      },
                      {
                        label: "Pending",
                        value: String(subSummaryMetrics.pending),
                        bg: kpiColors.exportPdfBg,
                        border: kpiColors.exportPdfBorder,
                        icon: <Clock size={18} color={tokens.pink} />,
                      },
                      {
                        label: "Submission Rate",
                        value: `${subSummaryMetrics.rate}%`,
                        bg: kpiColors.assignedBg,
                        border: kpiColors.assignedBorder,
                        icon: <BarChart3 size={18} color={tokens.electricBlue} />,
                      },
                    ] as const
                  ).map((kpi) => (
                    <View
                      key={kpi.label}
                      style={[
                        styles.summaryCard,
                        {
                          backgroundColor: kpi.bg,
                          borderColor: kpi.border,
                        },
                      ]}
                    >
                      {kpi.icon}
                      <Text
                        style={[
                          styles.summaryNum,
                          {
                            color: tokens.textPrimary,
                            fontSize: isCompact ? 16 : 19,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {kpi.value}
                      </Text>
                      <Text
                        style={[styles.summaryLabel, { color: tokens.textMuted, fontSize: 10 }]}
                        numberOfLines={2}
                      >
                        {kpi.label}
                      </Text>
                    </View>
                  ))}
                </View>

                {allHomework.length === 0 ? (
                  <View
                    style={[
                      styles.mainCard,
                      styles.emptyWrap,
                      {
                        backgroundColor: surfaceCardBg,
                        borderColor: subtleBorder,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.emptyIconCircle,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <CheckCircle2 size={26} color={tokens.primary} />
                    </View>
                    <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                      {t("teacher.noHomeworkYet")}
                    </Text>
                    <View style={{ marginTop: 4, minWidth: 180 }}>
                      <PrimaryButton
                        label={t("teacher.hwCreateCta")}
                        onPress={() => setActiveTab("create")}
                      />
                    </View>
                  </View>
                ) : (
                  <>
                    {/* Submission Details Container */}
                    <View
                      style={[
                        styles.mainCard,
                        {
                          backgroundColor: surfaceCardBg,
                          borderColor: subtleBorder,
                          padding: SPACING.md,
                          gap: SPACING.md,
                        },
                      ]}
                    >
                      {/* Header + By Student / By Homework Toggle */}
                      <View style={styles.subDetailsHeader}>
                        <View style={styles.labelWithIcon}>
                          <CheckCircle2 size={17} color={tokens.primary} />
                          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                            Submission Details
                          </Text>
                        </View>

                        <View
                          style={[
                            styles.viewToggleGroup,
                            {
                              backgroundColor: isDark ? tokens.surfaceElevated : "#F1ECFF",
                              borderColor: subtleBorder,
                            },
                          ]}
                        >
                          {(
                            [
                              { key: "student" as const, label: "By Student", icon: Users },
                              { key: "homework" as const, label: "By Homework", icon: BookOpen },
                            ] as const
                          ).map((modeOpt) => {
                            const active = subViewMode === modeOpt.key;
                            const ModeIcon = modeOpt.icon;
                            return (
                              <Pressable
                                key={modeOpt.key}
                                onPress={() => setSubViewMode(modeOpt.key)}
                                style={[
                                  styles.subViewBtn,
                                  webNoOutline,
                                  active && { backgroundColor: "#6815F5" },
                                ]}
                              >
                                <ModeIcon
                                  size={12}
                                  color={active ? "#FFFFFF" : tokens.primary}
                                />
                                <Text
                                  style={[
                                    styles.subViewBtnText,
                                    { color: active ? "#FFFFFF" : tokens.textPrimary },
                                  ]}
                                >
                                  {modeOpt.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>

                      {subViewMode === "student" ? (
                        <View style={{ gap: 12 }}>
                          {/* Homework Selector */}
                          <View style={{ gap: 5 }}>
                            <View style={styles.sectionHeadingRow}>
                              <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                                Homework <Text style={{ color: tokens.pink }}>*</Text>
                              </Text>
                              {activeSubmissionHw ? (
                                <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                                  Due {formatDisplayDate(activeSubmissionHw.dueDate)} ·{" "}
                                  {activeSubmissionHw.totalStudents} Assigned
                                </Text>
                              ) : null}
                            </View>
                            <Pressable
                              onPress={() => setPickerModal("submissionHw")}
                              style={[
                                styles.selectInput,
                                webNoOutline,
                                {
                                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                                  borderColor: subtleBorder,
                                },
                              ]}
                            >
                              <Text
                                style={[styles.hwTitle, { color: tokens.textPrimary, flex: 1 }]}
                                numberOfLines={1}
                              >
                                {activeSubmissionHw?.title ?? "Select Homework"}
                              </Text>
                              <ChevronDown size={17} color={tokens.textMuted} />
                            </Pressable>
                          </View>

                          {/* Search Bar + Filter Trigger + Quick Bulk Action */}
                          <View style={styles.inlineInputRow}>
                            <View
                              style={[
                                styles.searchWrap,
                                {
                                  flex: 1,
                                  borderRadius: RADII.pill,
                                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                                  borderColor: subtleBorder,
                                },
                              ]}
                            >
                              <Search size={15} color={tokens.textMuted} />
                              <TextInput
                                value={submissionSearch}
                                onChangeText={setSubmissionSearch}
                                placeholder="Search student by name or roll number..."
                                placeholderTextColor={tokens.textMuted}
                                style={[
                                  styles.searchInput,
                                  webNoOutline,
                                  { color: tokens.textPrimary },
                                ]}
                              />
                              {submissionSearch ? (
                                <Pressable
                                  onPress={() => setSubmissionSearch("")}
                                  style={webNoOutline}
                                >
                                  <X size={15} color={tokens.textMuted} />
                                </Pressable>
                              ) : null}
                            </View>

                            <Pressable
                              accessibilityLabel="Filter submissions"
                              onPress={() => {
                                setDraftSubStatus(submissionFilter);
                                setDraftSubType(subTypeFilter);
                                setDraftSubSort(subSortBy);
                                setFilterSheetOpen(true);
                              }}
                              style={[
                                styles.filterCircleBtn,
                                webNoOutline,
                                {
                                  backgroundColor: tokens.lavenderBg,
                                  borderColor: subtleBorder,
                                },
                              ]}
                            >
                              <Filter size={16} color={tokens.primary} />
                              {submissionFilter !== "all" || subTypeFilter !== "ALL" ? (
                                <View style={styles.filterActiveDot} />
                              ) : null}
                            </Pressable>
                          </View>

                          {/* Progress + Bulk Mark All Submitted Row */}
                          <View style={styles.subToolbar}>
                            <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                              {submissionProgress}% submitted ({activeSubmissionHw?.submittedCount ?? 0}/
                              {activeSubmissionHw?.totalStudents ?? 0})
                            </Text>
                            <Pressable
                              disabled={bulkBusy}
                              onPress={() => void handleMarkAllSubmitted()}
                              style={[
                                styles.bulkBtn,
                                webNoOutline,
                                {
                                  backgroundColor: tokens.successTintBg,
                                  opacity: bulkBusy ? 0.6 : 1,
                                },
                              ]}
                            >
                              <CheckCircle2 size={13} color={tokens.successTintText} />
                              <Text
                                style={[
                                  styles.bulkBtnText,
                                  { color: tokens.successTintText },
                                ]}
                              >
                                {t("teacher.hwMarkAllSubmitted")}
                              </Text>
                            </Pressable>
                          </View>

                          {/* Responsive Student Submission Table */}
                          {activeSubmissions.length === 0 ? (
                            <View style={styles.emptyWrap}>
                              <View
                                style={[
                                  styles.emptyIconCircle,
                                  { backgroundColor: tokens.lavenderBg },
                                ]}
                              >
                                <SearchX size={22} color={tokens.primary} />
                              </View>
                              <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                                No matching submissions
                              </Text>
                              <Text style={[styles.emptySub, { color: tokens.textMuted }]}>
                                Try adjusting your search or status filters.
                              </Text>
                            </View>
                          ) : (
                            <>
                              <View style={{ gap: 0 }}>
                                {/* Table Header */}
                                <View
                                  style={[
                                    styles.subTableHeader,
                                    { borderBottomColor: subtleBorder },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.subTh,
                                      { width: 22, color: tokens.textMuted },
                                    ]}
                                  >
                                    #
                                  </Text>
                                  <Text
                                    style={[
                                      styles.subTh,
                                      { flex: 1.5, color: tokens.textMuted },
                                    ]}
                                  >
                                    Student
                                  </Text>
                                  <Text
                                    style={[
                                      styles.subTh,
                                      { width: 34, color: tokens.textMuted },
                                    ]}
                                  >
                                    Roll
                                  </Text>
                                  <Text
                                    style={[
                                      styles.subTh,
                                      { width: 86, color: tokens.textMuted },
                                    ]}
                                  >
                                    Status
                                  </Text>
                                  {!isCompact ? (
                                    <Text
                                      style={[
                                        styles.subTh,
                                        { width: 64, color: tokens.textMuted },
                                      ]}
                                    >
                                      Submitted
                                    </Text>
                                  ) : null}
                                  <Text
                                    style={[
                                      styles.subTh,
                                      { width: 58, textAlign: "right", color: tokens.textMuted },
                                    ]}
                                  >
                                    Action
                                  </Text>
                                </View>

                                {/* Table Rows */}
                                {subPageItems.map((sub, idx) => {
                                  const isSubmitted = sub.status === "SUBMITTED";
                                  const isLate = isSubmissionLate(sub, activeSubmissionHw);
                                  const busy = Boolean(updatingSubIds[sub.id]);
                                  const { dateLine, timeLine } = isSubmitted
                                    ? formatShortDayTime(sub.updatedAt)
                                    : { dateLine: "—", timeLine: "" };
                                  const isLast = idx === subPageItems.length - 1;
                                  const rowNum = subPageStart + idx + 1;

                                  return (
                                    <View
                                      key={sub.id}
                                      style={[
                                        styles.subTableRow,
                                        !isLast && {
                                          borderBottomWidth: StyleSheet.hairlineWidth,
                                          borderBottomColor: subtleBorder,
                                        },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.subIndexCell,
                                          { width: 22, color: tokens.textMuted },
                                        ]}
                                      >
                                        {rowNum}
                                      </Text>

                                      <Pressable
                                        onPress={() => {
                                          setEvalRemarksInput(sub.remarks ?? "");
                                          setDetailSubmissionItem(sub);
                                        }}
                                        style={[styles.subStudentCell, webNoOutline]}
                                      >
                                        <View
                                          style={[
                                            styles.subMiniAvatar,
                                            {
                                              backgroundColor: isSubmitted
                                                ? tokens.successTintBg
                                                : tokens.lavenderBg,
                                            },
                                          ]}
                                        >
                                          <Text
                                            style={[
                                              styles.subMiniAvatarText,
                                              {
                                                color: isSubmitted
                                                  ? tokens.successTintText
                                                  : tokens.primary,
                                              },
                                            ]}
                                          >
                                            {sub.studentName.trim().slice(0, 2).toUpperCase()}
                                          </Text>
                                        </View>
                                        <Text
                                          style={[styles.subNameText, { color: tokens.textPrimary }]}
                                          numberOfLines={2}
                                        >
                                          {sub.studentName}
                                        </Text>
                                      </Pressable>

                                      <Text
                                        style={[
                                          styles.subRollCell,
                                          { width: 34, color: tokens.textPrimary },
                                        ]}
                                        numberOfLines={1}
                                      >
                                        {sub.rollNumber || "—"}
                                      </Text>

                                      <View style={{ width: 86 }}>
                                        <Pressable
                                          disabled={busy}
                                          onPress={() => void handleToggleSubmission(sub)}
                                          style={[
                                            styles.subStatusBadge,
                                            webNoOutline,
                                            {
                                              backgroundColor: isLate
                                                ? tokens.warningTintBg
                                                : isSubmitted
                                                  ? tokens.successTintBg
                                                  : tokens.pinkTintBg,
                                              opacity: busy ? 0.55 : 1,
                                            },
                                          ]}
                                        >
                                          {isLate ? (
                                            <AlertTriangle
                                              size={11}
                                              color={tokens.warningTintText}
                                            />
                                          ) : isSubmitted ? (
                                            <CheckCircle2
                                              size={11}
                                              color={tokens.successTintText}
                                            />
                                          ) : (
                                            <Clock size={11} color={tokens.pinkTintText} />
                                          )}
                                          <Text
                                            style={[
                                              styles.subStatusText,
                                              {
                                                color: isLate
                                                  ? tokens.warningTintText
                                                  : isSubmitted
                                                    ? tokens.successTintText
                                                    : tokens.pinkTintText,
                                              },
                                            ]}
                                            numberOfLines={1}
                                          >
                                            {isLate
                                              ? "Late"
                                              : isSubmitted
                                                ? t("teacher.hwSubmittedShort")
                                                : t("teacher.hwPendingShort")}
                                          </Text>
                                        </Pressable>
                                      </View>

                                      {!isCompact ? (
                                        <View style={{ width: 64 }}>
                                          <Text
                                            style={[styles.subDateText, { color: tokens.textMuted }]}
                                            numberOfLines={1}
                                          >
                                            {dateLine}
                                          </Text>
                                          {timeLine ? (
                                            <Text
                                              style={[
                                                styles.subDateText,
                                                { color: tokens.textMuted },
                                              ]}
                                              numberOfLines={1}
                                            >
                                              {timeLine}
                                            </Text>
                                          ) : null}
                                        </View>
                                      ) : null}

                                      <View style={styles.subActionCell}>
                                        {isSubmitted ? (
                                          <>
                                            <Pressable
                                              accessibilityLabel={`View ${sub.studentName} submission`}
                                              onPress={() => {
                                                setEvalRemarksInput(sub.remarks ?? "");
                                                setDetailSubmissionItem(sub);
                                              }}
                                              style={[
                                                styles.subActionCircle,
                                                webNoOutline,
                                                { backgroundColor: tokens.lavenderBg },
                                              ]}
                                            >
                                              <Eye size={12} color={tokens.primary} />
                                            </Pressable>
                                            <Pressable
                                              accessibilityLabel={`Download ${sub.studentName} submission`}
                                              onPress={() =>
                                                void handleDownloadSubmissionAsset(sub)
                                              }
                                              style={[
                                                styles.subActionCircle,
                                                webNoOutline,
                                                { backgroundColor: tokens.lavenderBg },
                                              ]}
                                            >
                                              <Download size={12} color={tokens.primary} />
                                            </Pressable>
                                          </>
                                        ) : (
                                          <Pressable
                                            accessibilityLabel={`Send reminder to ${sub.studentName}`}
                                            onPress={() => {
                                              if (remindedIds[sub.id]) {
                                                showToast(
                                                  `Reminder already sent to ${sub.studentName}`,
                                                );
                                                return;
                                              }
                                              setReminderTarget(sub);
                                            }}
                                            style={[
                                              styles.subActionCircle,
                                              webNoOutline,
                                              { backgroundColor: tokens.lavenderBg },
                                            ]}
                                          >
                                            <Send size={12} color={tokens.primary} />
                                          </Pressable>
                                        )}
                                      </View>
                                    </View>
                                  );
                                })}
                              </View>

                              {/* Pagination Bar */}
                              <View
                                style={[
                                  styles.paginationBar,
                                  { borderTopColor: subtleBorder },
                                ]}
                              >
                                <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                                  Showing {subPageStart + 1} –{" "}
                                  {Math.min(
                                    subPageStart + subPageItems.length,
                                    activeSubmissions.length,
                                  )}{" "}
                                  of {activeSubmissions.length} students
                                </Text>
                                <View style={styles.pageBtnRow}>
                                  <Pressable
                                    disabled={subSafePage <= 1}
                                    onPress={() =>
                                      setSubCurrentPage((p) => Math.max(1, p - 1))
                                    }
                                    style={[
                                      styles.pageBtn,
                                      webNoOutline,
                                      {
                                        borderColor: subtleBorder,
                                        backgroundColor: isDark
                                          ? tokens.surfaceElevated
                                          : "#F7F8FF",
                                        opacity: subSafePage <= 1 ? 0.4 : 1,
                                      },
                                    ]}
                                  >
                                    <ChevronLeft size={14} color={tokens.textPrimary} />
                                  </Pressable>
                                  {subVisiblePageNumbers.map((pg) => {
                                    const active = pg === subSafePage;
                                    return (
                                      <Pressable
                                        key={pg}
                                        onPress={() => setSubCurrentPage(pg)}
                                        style={[
                                          styles.pageBtn,
                                          webNoOutline,
                                          {
                                            backgroundColor: active
                                              ? "#6815F5"
                                              : isDark
                                                ? tokens.surfaceElevated
                                                : "#F7F8FF",
                                            borderColor: active ? "#6815F5" : subtleBorder,
                                          },
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.pageBtnText,
                                            {
                                              color: active
                                                ? "#FFFFFF"
                                                : tokens.textPrimary,
                                            },
                                          ]}
                                        >
                                          {pg}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                  <Pressable
                                    disabled={subSafePage >= subTotalPages}
                                    onPress={() =>
                                      setSubCurrentPage((p) =>
                                        Math.min(subTotalPages, p + 1),
                                      )
                                    }
                                    style={[
                                      styles.pageBtn,
                                      webNoOutline,
                                      {
                                        borderColor: subtleBorder,
                                        backgroundColor: isDark
                                          ? tokens.surfaceElevated
                                          : "#F7F8FF",
                                        opacity: subSafePage >= subTotalPages ? 0.4 : 1,
                                      },
                                    ]}
                                  >
                                    <ChevronRight size={14} color={tokens.textPrimary} />
                                  </Pressable>
                                </View>
                              </View>
                            </>
                          )}
                        </View>
                      ) : (
                        /* By Homework Summary View */
                        <View style={{ gap: 10 }}>
                          <View style={styles.sectionHeadingRow}>
                            <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                              Tap a homework to inspect student records
                            </Text>
                            <Pressable
                              onPress={() =>
                                setSubHwSort((prev) => (prev === "due" ? "rate" : "due"))
                              }
                              style={[
                                styles.hwSortPill,
                                webNoOutline,
                                {
                                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                                  borderColor: subtleBorder,
                                },
                              ]}
                            >
                              <Text style={[styles.hwMeta, { color: tokens.textPrimary }]}>
                                {subHwSort === "due" ? "Sort: Due Date" : "Sort: Rate"}
                              </Text>
                            </Pressable>
                          </View>

                          {sortedSummaryHomework.map((hw) => {
                            const pending = Math.max(0, hw.totalStudents - hw.submittedCount);
                            const pct =
                              hw.totalStudents > 0
                                ? Math.round((hw.submittedCount / hw.totalStudents) * 100)
                                : 0;
                            return (
                              <Pressable
                                key={hwKey(hw)}
                                onPress={() => {
                                  setSelectedHwKey(hwKey(hw));
                                  setSubViewMode("student");
                                  setSubCurrentPage(1);
                                }}
                                style={({ pressed }) => [
                                  styles.byHwCard,
                                  webNoOutline,
                                  {
                                    backgroundColor: isDark
                                      ? tokens.surfaceElevated
                                      : "#F7F8FF",
                                    borderColor: subtleBorder,
                                    opacity: pressed ? 0.88 : 1,
                                  },
                                ]}
                              >
                                <View style={styles.sectionHeadingRow}>
                                  <View style={{ flex: 1, minWidth: 0 }}>
                                    <Text
                                      style={[styles.hwTitle, { color: tokens.textPrimary }]}
                                      numberOfLines={1}
                                    >
                                      {hw.title}
                                    </Text>
                                    <Text
                                      style={[styles.hwMeta, { color: tokens.textMuted }]}
                                      numberOfLines={1}
                                    >
                                      {formatClassLabel(hw.className, hw.sectionName)} ·{" "}
                                      {hw.subject} · Due {formatDisplayDate(hw.dueDate)}
                                    </Text>
                                  </View>
                                  <ChevronRight size={16} color={tokens.textMuted} />
                                </View>

                                <View style={styles.byHwMetaRow}>
                                  <Text style={[styles.hwMeta, { color: tokens.success }]}>
                                    Submitted: {hw.submittedCount}/{hw.totalStudents}
                                  </Text>
                                  <Text style={[styles.hwMeta, { color: tokens.pink }]}>
                                    Pending: {pending}
                                  </Text>
                                  <Text style={[styles.progressPct, { color: tokens.primary }]}>
                                    {pct}%
                                  </Text>
                                </View>

                                <View
                                  style={[
                                    styles.progressTrack,
                                    { backgroundColor: subtleBorder },
                                  ]}
                                >
                                  <LinearGradient
                                    colors={["#6815F5", "#1535D9"]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={[styles.progressFill, { width: `${pct}%` }]}
                                  />
                                </View>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}
                    </View>

                    {/* Bottom Export Action Cards */}
                    {renderExportActions("submissions")}
                  </>
                )}
              </View>
            ) : null}

            {/* ================ TAB 4: SETTINGS ================ */}
            {activeTab === "settings" ? (
              <View style={{ gap: 12 }}>
                {/* Card 1: Homework Configuration */}
                <View
                  style={[
                    styles.mainCard,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      paddingHorizontal: SPACING.md,
                      paddingTop: SPACING.md,
                      paddingBottom: 4,
                    },
                  ]}
                >
                  <View style={[styles.settingsCardHeader, { borderBottomColor: subtleBorder }]}>
                    <Sliders size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Homework Configuration
                    </Text>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <FileText size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Homework Creation Permission
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Allow teachers to create and assign homework
                        </Text>
                      </View>
                    </View>
                    {renderSettingToggle(
                      hwSettings.creationPermission,
                      "Toggle Homework Creation Permission",
                      (v) => void saveHwSettingsUpdate({ creationPermission: v }),
                    )}
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Edit3 size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Edit Assigned Homework
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Allow editing of homework after assignment
                        </Text>
                      </View>
                    </View>
                    {renderSettingToggle(
                      hwSettings.editAssigned,
                      "Toggle Edit Assigned Homework",
                      (v) => void saveHwSettingsUpdate({ editAssigned: v }),
                    )}
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Clock size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Submission Cut-off Time
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Set the last time for students to submit homework
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => {
                        setCutoffDraftInput(hwSettings.cutoffTime);
                        setCutoffModalOpen(true);
                      }}
                      style={[
                        styles.settingsValuePill,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <Text style={[styles.settingsValuePillText, { color: tokens.primary }]}>
                        {formatTime24To12(hwSettings.cutoffTime)}
                      </Text>
                      <ChevronRight size={14} color={tokens.primary} />
                    </Pressable>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomWidth: 0 }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Lock size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Auto Lock Homework
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Automatically lock homework after the due date
                        </Text>
                      </View>
                    </View>
                    {renderSettingToggle(
                      hwSettings.autoLock,
                      "Toggle Auto Lock Homework",
                      (v) => void saveHwSettingsUpdate({ autoLock: v }),
                    )}
                  </View>
                </View>

                {/* Card 2: Submission Rules */}
                <View
                  style={[
                    styles.mainCard,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      paddingHorizontal: SPACING.md,
                      paddingTop: SPACING.md,
                      paddingBottom: 4,
                    },
                  ]}
                >
                  <View style={[styles.settingsCardHeader, { borderBottomColor: subtleBorder }]}>
                    <Users size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Submission Rules
                    </Text>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <CloudUpload size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Allowed Submission Types
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Choose the submission methods for students
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => openSettingsPicker("subTypes")}
                      style={[
                        styles.settingsValuePill,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <Text
                        style={[styles.settingsValuePillText, { color: tokens.primary }]}
                        numberOfLines={1}
                      >
                        {subTypesToLabels(hwSettings.allowedSubmissionTypes).join(", ")}
                      </Text>
                      <ChevronRight size={14} color={tokens.primary} />
                    </Pressable>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <FileText size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Allowed File Types
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Set the file types students can upload
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => openSettingsPicker("fileTypes")}
                      style={[
                        styles.settingsValuePill,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg, maxWidth: 145 },
                      ]}
                    >
                      <Text
                        style={[styles.settingsValuePillText, { color: tokens.primary }]}
                        numberOfLines={1}
                      >
                        {hwSettings.allowedFileTypes.join(", ")}
                      </Text>
                      <ChevronRight size={14} color={tokens.primary} />
                    </Pressable>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Layers size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Maximum File Size
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Set the maximum size per uploaded file
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => openSettingsPicker("maxSize")}
                      style={[
                        styles.settingsValuePill,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <Text style={[styles.settingsValuePillText, { color: tokens.primary }]}>
                        {hwSettings.maxFileSizeMb} MB
                      </Text>
                      <ChevronRight size={14} color={tokens.primary} />
                    </Pressable>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomWidth: 0 }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Copy size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Maximum Files per Submission
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Limit the number of files a student can upload
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => openSettingsPicker("maxFiles")}
                      style={[
                        styles.settingsValuePill,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <Text style={[styles.settingsValuePillText, { color: tokens.primary }]}>
                        {hwSettings.maxFilesPerSubmission}{" "}
                        {hwSettings.maxFilesPerSubmission === 1 ? "File" : "Files"}
                      </Text>
                      <ChevronRight size={14} color={tokens.primary} />
                    </Pressable>
                  </View>
                </View>

                {/* Card 3: Notifications */}
                <View
                  style={[
                    styles.mainCard,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      paddingHorizontal: SPACING.md,
                      paddingTop: SPACING.md,
                      paddingBottom: 4,
                    },
                  ]}
                >
                  <View style={[styles.settingsCardHeader, { borderBottomColor: subtleBorder }]}>
                    <Bell size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Notifications
                    </Text>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Bell size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Homework Assignment Notification
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Notify students and parents when homework is assigned
                        </Text>
                      </View>
                    </View>
                    {renderSettingToggle(
                      hwSettings.assignNotify,
                      "Toggle Homework Assignment Notification",
                      (v) => void saveHwSettingsUpdate({ assignNotify: v }),
                    )}
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <MailCheck size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Submission Received Notification
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Notify when a student submits homework
                        </Text>
                      </View>
                    </View>
                    {renderSettingToggle(
                      hwSettings.submitNotify,
                      "Toggle Submission Received Notification",
                      (v) => void saveHwSettingsUpdate({ submitNotify: v }),
                    )}
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomWidth: 0 }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <CalendarPlus size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Due Date Reminder
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Send reminder before the homework due date
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => openSettingsPicker("reminder")}
                      style={[
                        styles.settingsValuePill,
                        webNoOutline,
                        { backgroundColor: tokens.lavenderBg },
                      ]}
                    >
                      <Text style={[styles.settingsValuePillText, { color: tokens.primary }]}>
                        {hwSettings.reminderLead}
                      </Text>
                      <ChevronRight size={14} color={tokens.primary} />
                    </Pressable>
                  </View>
                </View>

                {/* Card 4: Data & Reports */}
                <View
                  style={[
                    styles.mainCard,
                    {
                      backgroundColor: surfaceCardBg,
                      borderColor: subtleBorder,
                      paddingHorizontal: SPACING.md,
                      paddingTop: SPACING.md,
                      paddingBottom: 4,
                    },
                  ]}
                >
                  <View style={[styles.settingsCardHeader, { borderBottomColor: subtleBorder }]}>
                    <RefreshCw size={18} color={tokens.primary} />
                    <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                      Data &amp; Reports
                    </Text>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomColor: subtleBorder }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <BarChart3 size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Sync Homework Data
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Sync latest homework and submission records with server
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      disabled={syncingSettingsData}
                      onPress={() => void handleSyncHomeworkServer()}
                      style={[
                        styles.settingsOutlineBtn,
                        webNoOutline,
                        {
                          backgroundColor: surfaceCardBg,
                          borderColor: isDark
                            ? "rgba(167, 139, 250, 0.45)"
                            : "rgba(112, 40, 228, 0.4)",
                          opacity: syncingSettingsData ? 0.6 : 1,
                        },
                      ]}
                    >
                      <RefreshCw size={14} color={tokens.primary} />
                      <Text style={[styles.settingsValuePillText, { color: tokens.primary }]}>
                        {syncingSettingsData ? "Syncing..." : "Sync Now"}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={[styles.settingsItemRow, { borderBottomWidth: 0 }]}>
                    <View style={styles.settingsItemLeft}>
                      <View style={[styles.settingsIconBox, { backgroundColor: tokens.lavenderBg }]}>
                        <Download size={18} color={tokens.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.hwTitle, { color: tokens.textPrimary }]}>
                          Clear Local Cache
                        </Text>
                        <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                          Remove temporary homework files from this device
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => setCacheModalOpen(true)}
                      style={[
                        styles.settingsOutlineBtn,
                        webNoOutline,
                        {
                          backgroundColor: surfaceCardBg,
                          borderColor: isDark
                            ? "rgba(167, 139, 250, 0.45)"
                            : "rgba(112, 40, 228, 0.4)",
                        },
                      ]}
                    >
                      <Trash2 size={14} color={tokens.primary} />
                      <Text style={[styles.settingsValuePillText, { color: tokens.primary }]}>
                        Clear Cache
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ) : null}
          </Animated.View>
        </View>
      </ScreenScaffold>

      {/* Generic Selection Picker Modal */}
      <Modal
        visible={pickerModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerModal(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setPickerModal(null)}>
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                maxWidth: 440,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {pickerModal === "class" || pickerModal === "createClass"
                  ? "Select Class"
                  : pickerModal === "subject" || pickerModal === "createSubject"
                    ? "Select Subject"
                    : pickerModal === "range"
                      ? "Select Date Range"
                      : "Select Homework"}
              </Text>
              <Pressable onPress={() => setPickerModal(null)} style={webNoOutline}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 320 }}>
              {pickerModal === "class" ? (
                <>
                  <Pressable
                    onPress={() => {
                      setSelectedClassKey("ALL");
                      setPickerModal(null);
                    }}
                    style={[styles.modalOption, webNoOutline, { borderBottomColor: subtleBorder }]}
                  >
                    <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                      {t("teacher.hwAllClasses")}
                    </Text>
                    {selectedClassKey === "ALL" ? (
                      <Check size={16} color={tokens.primary} />
                    ) : null}
                  </Pressable>
                  {classOptions.map((opt) => (
                    <Pressable
                      key={opt.key}
                      onPress={() => {
                        setSelectedClassKey(opt.key);
                        setPickerModal(null);
                      }}
                      style={[styles.modalOption, webNoOutline, { borderBottomColor: subtleBorder }]}
                    >
                      <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                        {opt.label}
                      </Text>
                      {selectedClassKey === opt.key ? (
                        <Check size={16} color={tokens.primary} />
                      ) : null}
                    </Pressable>
                  ))}
                </>
              ) : null}

              {pickerModal === "createClass"
                ? classOptions.map((opt) => (
                    <Pressable
                      key={opt.key}
                      onPress={() => {
                        setCreateClassKey(opt.key);
                        if (opt.subjects[0]) setCreateSubject(opt.subjects[0]);
                        setSelectedStudentIds([]);
                        setPickerModal(null);
                      }}
                      style={[styles.modalOption, webNoOutline, { borderBottomColor: subtleBorder }]}
                    >
                      <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                        {opt.label} ({opt.studentCount} students)
                      </Text>
                      {activeCreateClass?.key === opt.key ? (
                        <Check size={16} color={tokens.primary} />
                      ) : null}
                    </Pressable>
                  ))
                : null}

              {pickerModal === "subject" ? (
                <>
                  <Pressable
                    onPress={() => {
                      setSelectedSubject("ALL");
                      setPickerModal(null);
                    }}
                    style={[styles.modalOption, webNoOutline, { borderBottomColor: subtleBorder }]}
                  >
                    <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                      {t("teacher.hwAllSubjects")}
                    </Text>
                    {selectedSubject === "ALL" ? (
                      <Check size={16} color={tokens.primary} />
                    ) : null}
                  </Pressable>
                  {subjectOptions.map((sub) => (
                    <Pressable
                      key={sub}
                      onPress={() => {
                        setSelectedSubject(sub);
                        setPickerModal(null);
                      }}
                      style={[styles.modalOption, webNoOutline, { borderBottomColor: subtleBorder }]}
                    >
                      <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                        {sub}
                      </Text>
                      {selectedSubject === sub ? (
                        <Check size={16} color={tokens.primary} />
                      ) : null}
                    </Pressable>
                  ))}
                </>
              ) : null}

              {pickerModal === "createSubject" ? (
                <>
                  {subjectOptions.map((sub) => (
                    <Pressable
                      key={sub}
                      onPress={() => {
                        setCreateSubject(sub);
                        setPickerModal(null);
                      }}
                      style={[styles.modalOption, webNoOutline, { borderBottomColor: subtleBorder }]}
                    >
                      <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                        {sub}
                      </Text>
                      {createSubject === sub ? (
                        <Check size={16} color={tokens.primary} />
                      ) : null}
                    </Pressable>
                  ))}
                  <View style={{ paddingTop: 10, gap: 8 }}>
                    <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                      Or enter custom subject
                    </Text>
                    <View style={styles.inlineInputRow}>
                      <TextInput
                        value={customSubjectInput}
                        onChangeText={setCustomSubjectInput}
                        placeholder="e.g. Computer Science"
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.textInput,
                          webNoOutline,
                          {
                            flex: 1,
                            backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                            borderColor: subtleBorder,
                            color: tokens.textPrimary,
                          },
                        ]}
                      />
                      <PrimaryButton
                        label="Apply"
                        onPress={() => {
                          if (customSubjectInput.trim()) {
                            setCreateSubject(customSubjectInput.trim());
                            setCustomSubjectInput("");
                            setPickerModal(null);
                          }
                        }}
                      />
                    </View>
                  </View>
                </>
              ) : null}

              {pickerModal === "range"
                ? (
                    activeTab === "submissions"
                      ? ([
                          { key: "today", label: "Today" },
                          { key: "yesterday", label: "Yesterday" },
                          { key: "week", label: t("teacher.hwThisWeek") },
                          { key: "last7", label: "Last 7 Days" },
                          { key: "month", label: t("teacher.hwThisMonth") },
                          { key: "last_month", label: t("teacher.hwLastMonth") },
                          { key: "custom", label: "Custom Range" },
                          { key: "all", label: t("teacher.hwAllTime") },
                        ] as Array<{ key: DateRangeFilter; label: string }>)
                      : ([
                          { key: "all", label: t("teacher.hwAllTime") },
                          { key: "week", label: t("teacher.hwThisWeek") },
                          { key: "month", label: t("teacher.hwThisMonth") },
                          { key: "last_month", label: t("teacher.hwLastMonth") },
                        ] as Array<{ key: DateRangeFilter; label: string }>)
                  ).map((opt) => (
                    <Pressable
                      key={opt.key}
                      onPress={() => {
                        setDateRange(opt.key);
                        setPickerModal(null);
                      }}
                      style={[styles.modalOption, webNoOutline, { borderBottomColor: subtleBorder }]}
                    >
                      <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                        {opt.label}
                      </Text>
                      {dateRange === opt.key ? (
                        <Check size={16} color={tokens.primary} />
                      ) : null}
                    </Pressable>
                  ))
                : null}

              {pickerModal === "submissionHw"
                ? subHomeworkPool.map((hw) => {
                    const k = hwKey(hw);
                    const isSel = activeSubmissionHw && hwKey(activeSubmissionHw) === k;
                    return (
                      <Pressable
                        key={k}
                        onPress={() => {
                          setSelectedHwKey(k);
                          setPickerModal(null);
                        }}
                        style={[styles.modalOption, webNoOutline, { borderBottomColor: subtleBorder }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.modalOptText, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {hw.title}
                          </Text>
                          <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                            {formatClassLabel(hw.className, hw.sectionName)} · {hw.subject} ·{" "}
                            {hw.submittedCount}/{hw.totalStudents}
                          </Text>
                        </View>
                        {isSel ? <Check size={16} color={tokens.primary} /> : null}
                      </Pressable>
                    );
                  })
                : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Homework Row Actions Sheet */}
      <Modal
        visible={Boolean(actionHw)}
        transparent
        animationType="fade"
        onRequestClose={() => setActionHw(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setActionHw(null)}>
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                gap: SPACING.sm,
                maxWidth: 420,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {actionHw?.title}
                </Text>
                {actionHw ? (
                  <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                    {formatClassLabel(actionHw.className, actionHw.sectionName)} ·{" "}
                    {actionHw.subject} · Due {formatDisplayDate(actionHw.dueDate)}
                  </Text>
                ) : null}
              </View>
              <Pressable onPress={() => setActionHw(null)} style={webNoOutline}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <PrimaryButton
              label={t("teacher.hwViewSubmissions")}
              onPress={() => {
                if (actionHw) {
                  setSelectedHwKey(hwKey(actionHw));
                  setActiveTab("submissions");
                }
                setActionHw(null);
              }}
            />

            <PrimaryButton
              label={t("teacher.hwShareSummary")}
              variant="secondary"
              onPress={() => {
                const hw = actionHw;
                setActionHw(null);
                if (hw) {
                  void Share.share({
                    message: `${hw.title}\nClass: ${formatClassLabel(hw.className, hw.sectionName)} · ${hw.subject}\nDue: ${formatDisplayDate(hw.dueDate)}\nSubmitted: ${hw.submittedCount}/${hw.totalStudents}${hw.remarks ? `\nNotes: ${hw.remarks}` : ""}`,
                  }).catch(() => undefined);
                }
              }}
            />

            <Pressable
              onPress={() => {
                if (actionHw) {
                  setConfirmDeleteHw(actionHw);
                  setActionHw(null);
                }
              }}
              style={[styles.deleteRowBtn, webNoOutline, { backgroundColor: tokens.pinkTintBg }]}
            >
              <Trash2 size={16} color={tokens.pinkTintText} />
              <Text style={[styles.deleteRowText, { color: tokens.pinkTintText }]}>
                {t("teacher.hwDelete")}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Filter Submissions Bottom Sheet */}
      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { justifyContent: "flex-end", paddingHorizontal: 0 }]}
          onPress={() => setFilterSheetOpen(false)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                maxWidth: 480,
                width: "100%",
                alignSelf: "center",
                gap: SPACING.md,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Filter Submissions
              </Text>
              <Pressable
                onPress={() => setFilterSheetOpen(false)}
                accessibilityLabel="Close filters"
                style={[
                  styles.sheetCloseCircle,
                  webNoOutline,
                  { backgroundColor: tokens.lavenderBg },
                ]}
              >
                <X size={17} color={tokens.primary} />
              </Pressable>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                Submission Status
              </Text>
              <View style={styles.fourPillGrid}>
                {(
                  [
                    { key: "all" as const, label: "All" },
                    { key: "submitted" as const, label: "Submitted" },
                    { key: "pending" as const, label: "Pending" },
                    { key: "late" as const, label: "Late" },
                  ] as const
                ).map((opt) => {
                  const active = draftSubStatus === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setDraftSubStatus(opt.key)}
                      style={[
                        styles.filterModalPill,
                        webNoOutline,
                        {
                          backgroundColor: active
                            ? "#6815F5"
                            : isDark
                              ? tokens.surfaceElevated
                              : "#F7F8FF",
                          borderColor: active ? "#6815F5" : subtleBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterModalPillText,
                          { color: active ? "#FFFFFF" : tokens.textPrimary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                Submission Type
              </Text>
              <View style={styles.fourPillGrid}>
                {(
                  [
                    { key: "ALL" as const, label: "All" },
                    { key: "FILE" as const, label: "File" },
                    { key: "LINK" as const, label: "Link" },
                    { key: "TEXT" as const, label: "Text" },
                  ] as const
                ).map((opt) => {
                  const active = draftSubType === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setDraftSubType(opt.key)}
                      style={[
                        styles.filterModalPill,
                        webNoOutline,
                        {
                          backgroundColor: active
                            ? "#6815F5"
                            : isDark
                              ? tokens.surfaceElevated
                              : "#F7F8FF",
                          borderColor: active ? "#6815F5" : subtleBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterModalPillText,
                          { color: active ? "#FFFFFF" : tokens.textPrimary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                Sort By
              </Text>
              <View style={{ gap: 6 }}>
                {(
                  [
                    { key: "roll" as const, label: "Roll Number (Ascending)" },
                    { key: "name" as const, label: "Student Name (A–Z)" },
                    { key: "date" as const, label: "Submission Date (Newest)" },
                  ] as const
                ).map((opt) => {
                  const active = draftSubSort === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setDraftSubSort(opt.key)}
                      style={[
                        styles.sortOptionRow,
                        webNoOutline,
                        {
                          backgroundColor: active
                            ? tokens.lavenderBg
                            : isDark
                              ? tokens.surfaceElevated
                              : "#F7F8FF",
                          borderColor: active ? "#6815F5" : subtleBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.modalOptText, { color: tokens.textPrimary }]}>
                        {opt.label}
                      </Text>
                      {active ? <Check size={15} color={tokens.primary} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.createTwoColRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Reset"
                  variant="secondary"
                  onPress={() => {
                    setDraftSubStatus("all");
                    setDraftSubType("ALL");
                    setDraftSubSort("roll");
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Apply Filters"
                  onPress={() => {
                    setSubmissionFilter(draftSubStatus);
                    setSubTypeFilter(draftSubType);
                    setSubSortBy(draftSubSort);
                    setFilterSheetOpen(false);
                  }}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* View Submission Details Bottom Sheet */}
      <Modal
        visible={Boolean(detailSubmissionItem)}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailSubmissionItem(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { justifyContent: "flex-end", paddingHorizontal: 0 }]}
          onPress={() => setDetailSubmissionItem(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                maxWidth: 480,
                width: "100%",
                alignSelf: "center",
                gap: SPACING.md,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.subTypeLeft}>
                <View
                  style={[styles.avatarBadge, { backgroundColor: tokens.lavenderBg }]}
                >
                  <Text style={[styles.avatarText, { color: tokens.primary }]}>
                    {(detailSubmissionItem?.studentName ?? "S")
                      .trim()
                      .slice(0, 2)
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[styles.cardTitle, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {detailSubmissionItem?.studentName}
                  </Text>
                  <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                    {detailSubmissionItem?.rollNumber
                      ? `Roll No. ${detailSubmissionItem.rollNumber}`
                      : "Student"}{" "}
                    ·{" "}
                    {activeSubmissionHw
                      ? formatClassLabel(
                          activeSubmissionHw.className,
                          activeSubmissionHw.sectionName,
                        )
                      : ""}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setDetailSubmissionItem(null)}
                accessibilityLabel="Close submission details"
                style={[
                  styles.sheetCloseCircle,
                  webNoOutline,
                  { backgroundColor: tokens.lavenderBg },
                ]}
              >
                <X size={17} color={tokens.primary} />
              </Pressable>
            </View>

            <View
              style={[
                styles.detailInfoBox,
                {
                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                  borderColor: subtleBorder,
                },
              ]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>Homework</Text>
                <Text
                  style={[styles.subTypeTitle, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {activeSubmissionHw?.title}
                </Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>Updated On</Text>
                <Text
                  style={[styles.subTypeTitle, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {detailSubmissionItem?.updatedAt
                    ? `${formatShortDayTime(detailSubmissionItem.updatedAt).dateLine}, ${formatShortDayTime(detailSubmissionItem.updatedAt).timeLine}`
                    : "Pending"}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.detailAttachmentCard,
                {
                  backgroundColor: isDark
                    ? "rgba(112, 40, 228, 0.16)"
                    : "rgba(241, 236, 255, 0.55)",
                  borderColor: isDark
                    ? "rgba(167, 139, 250, 0.35)"
                    : "rgba(112, 40, 228, 0.28)",
                },
              ]}
            >
              <View style={styles.subTypeLeft}>
                <View
                  style={[styles.subTypeIconBox, { backgroundColor: "#6815F5" }]}
                >
                  <FileText size={17} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[styles.subTypeTitle, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {activeSubmissionHw?.attachments?.[0]?.name ??
                      `${detailSubmissionItem?.studentName.replace(/\s+/g, "_") ?? "Student"}_Submission.txt`}
                  </Text>
                  <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                    {activeSubmissionHw?.submissionType ?? "FILE"} ·{" "}
                    {detailSubmissionItem?.status === "SUBMITTED" ? "Submitted" : "Pending"}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => {
                  if (detailSubmissionItem) {
                    void handleDownloadSubmissionAsset(detailSubmissionItem);
                  }
                }}
                style={[styles.detailDlBtn, webNoOutline]}
              >
                <Text style={styles.detailDlBtnText}>Download</Text>
              </Pressable>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.fieldLabelRich, { color: tokens.textPrimary }]}>
                Evaluation Status &amp; Remarks
              </Text>
              <TextInput
                value={evalRemarksInput}
                onChangeText={setEvalRemarksInput}
                placeholder="Add teacher review notes or evaluation feedback..."
                placeholderTextColor={tokens.textMuted}
                multiline
                style={[
                  styles.textArea,
                  webNoOutline,
                  {
                    minHeight: 68,
                    backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                    borderColor: subtleBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={styles.createTwoColRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={
                    detailSubmissionItem?.status === "SUBMITTED"
                      ? "Mark Pending"
                      : "Mark Submitted"
                  }
                  variant="secondary"
                  loading={evaluatingDetail}
                  disabled={evaluatingDetail}
                  onPress={() => {
                    if (detailSubmissionItem) {
                      void handleSaveSubmissionEvaluation(
                        detailSubmissionItem,
                        detailSubmissionItem.status === "SUBMITTED"
                          ? "PENDING"
                          : "SUBMITTED",
                        evalRemarksInput,
                      );
                    }
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={evaluatingDetail ? "Saving..." : "Save Review"}
                  loading={evaluatingDetail}
                  disabled={evaluatingDetail}
                  onPress={() => {
                    if (detailSubmissionItem) {
                      void handleSaveSubmissionEvaluation(
                        detailSubmissionItem,
                        "SUBMITTED",
                        evalRemarksInput,
                      );
                    }
                  }}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Send Reminder Confirmation Dialog */}
      <Modal
        visible={Boolean(reminderTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setReminderTarget(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setReminderTarget(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                gap: SPACING.md,
                maxWidth: 400,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <View style={styles.subTypeLeft}>
              <View
                style={[styles.uploadIconCircle, { backgroundColor: tokens.pinkTintBg }]}
              >
                <Bell size={18} color={tokens.pink} />
              </View>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Send Reminder?
              </Text>
            </View>
            <Text style={[styles.hwMeta, { color: tokens.textMuted, lineHeight: 19 }]}>
              Send to {reminderTarget?.studentName}
              {reminderTarget?.rollNumber ? ` (Roll ${reminderTarget.rollNumber})` : ""}:
              &ldquo;Reminder: Your homework submission for {activeSubmissionHw?.title} is
              pending. Please submit it before the due date.&rdquo;
            </Text>
            <View style={styles.createTwoColRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setReminderTarget(null)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={sendingReminder ? "Sending..." : "Send Reminder"}
                  loading={sendingReminder}
                  disabled={sendingReminder}
                  onPress={() => void handleConfirmSendReminder()}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Select Students Bottom Sheet Modal */}
      <Modal
        visible={studentSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setStudentSheetOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { justifyContent: "flex-end", paddingHorizontal: 0 }]}
          onPress={() => setStudentSheetOpen(false)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                maxWidth: 480,
                width: "100%",
                alignSelf: "center",
                gap: SPACING.md,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Select Students
                </Text>
                <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                  {activeCreateClass?.label ?? "Class"} · Choose recipients
                </Text>
              </View>
              <Pressable
                onPress={() => setStudentSheetOpen(false)}
                accessibilityLabel="Close student selector"
                style={[
                  styles.sheetCloseCircle,
                  webNoOutline,
                  { backgroundColor: tokens.lavenderBg },
                ]}
              >
                <X size={17} color={tokens.primary} />
              </Pressable>
            </View>

            <View style={styles.inlineInputRow}>
              <View
                style={[
                  styles.searchWrap,
                  {
                    flex: 1,
                    backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                    borderColor: subtleBorder,
                  },
                ]}
              >
                <Search size={15} color={tokens.textMuted} />
                <TextInput
                  value={studentSearchQuery}
                  onChangeText={setStudentSearchQuery}
                  placeholder="Search student name or roll..."
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
                />
              </View>
              <Pressable
                onPress={() => {
                  if (
                    createClassStudents.length > 0 &&
                    selectedStudentIds.length === createClassStudents.length
                  ) {
                    setSelectedStudentIds([]);
                  } else {
                    setSelectedStudentIds(createClassStudents.map((s) => s.studentId));
                    setCreateErrors((prev) => ({ ...prev, students: undefined }));
                  }
                }}
                style={[
                  styles.sheetToggleAllBtn,
                  webNoOutline,
                  { backgroundColor: tokens.lavenderBg },
                ]}
              >
                <Text style={[styles.sheetToggleAllText, { color: tokens.primary }]}>
                  {createClassStudents.length > 0 &&
                  selectedStudentIds.length === createClassStudents.length
                    ? "Clear All"
                    : "Select All"}
                </Text>
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 280 }}>
              {filteredCreateStudents.length === 0 ? (
                <View style={{ paddingVertical: 24, alignItems: "center" }}>
                  <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                    No students found in {activeCreateClass?.label ?? "this class"}.
                  </Text>
                </View>
              ) : (
                filteredCreateStudents.map((stu) => {
                  const checked = selectedStudentIds.includes(stu.studentId);
                  return (
                    <Pressable
                      key={stu.studentId}
                      onPress={() => {
                        setSelectedStudentIds((prev) =>
                          prev.includes(stu.studentId)
                            ? prev.filter((id) => id !== stu.studentId)
                            : [...prev, stu.studentId],
                        );
                        setCreateErrors((prev) => ({ ...prev, students: undefined }));
                      }}
                      style={[
                        styles.modalOption,
                        webNoOutline,
                        { borderBottomColor: subtleBorder },
                      ]}
                    >
                      <View style={styles.subTypeLeft}>
                        <View
                          style={[
                            styles.avatarBadge,
                            { backgroundColor: tokens.lavenderBg },
                          ]}
                        >
                          <Text style={[styles.avatarText, { color: tokens.primary }]}>
                            {stu.studentName.trim().slice(0, 2).toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[styles.subTypeTitle, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {stu.studentName}
                          </Text>
                          <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
                            {stu.rollNumber
                              ? `Roll ${stu.rollNumber}`
                              : `Adm ${stu.admissionNumber}`}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.checkboxSquare,
                          {
                            backgroundColor: checked ? "#6815F5" : "transparent",
                            borderColor: checked ? "#6815F5" : subtleBorder,
                          },
                        ]}
                      >
                        {checked ? <Check size={13} color="#FFFFFF" /> : null}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>

            <View
              style={[
                styles.sheetFooter,
                { borderTopColor: subtleBorder },
              ]}
            >
              <Text style={[styles.charCounterText, { color: tokens.textMuted }]}>
                {selectedStudentIds.length} selected
              </Text>
              <PrimaryButton
                label="Done"
                onPress={() => setStudentSheetOpen(false)}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Publish Confirmation Dialog */}
      <Modal
        visible={confirmPublishOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmPublishOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setConfirmPublishOpen(false)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                gap: SPACING.md,
                maxWidth: 400,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <View style={styles.subTypeLeft}>
              <View
                style={[styles.uploadIconCircle, { backgroundColor: tokens.lavenderBg }]}
              >
                <Send size={18} color={tokens.primary} />
              </View>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Assign Homework?
              </Text>
            </View>
            <Text style={[styles.hwMeta, { color: tokens.textMuted, lineHeight: 19 }]}>
              Assign &ldquo;{createTitle.trim()}&rdquo; ({createSubject.trim()}) to{" "}
              {createTargetMode === "ALL"
                ? `All ${allCreateStudentCount} students in ${activeCreateClass?.label ?? ""}`
                : `${selectedStudentIds.length} selected students in ${activeCreateClass?.label ?? ""}`}
              , due {formatDisplayDate(createDueDate)}?
            </Text>
            <View style={styles.createTwoColRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setConfirmPublishOpen(false)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={creating ? t("teacher.hwAssigning") : "Confirm & Assign"}
                  loading={creating}
                  disabled={creating}
                  onPress={() => void handleCreateHomework()}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Insert Reference Link Modal */}
      <Modal
        visible={linkModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setLinkModalOpen(false)}>
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                gap: SPACING.md,
                maxWidth: 400,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Insert Reference Link
              </Text>
              <Pressable onPress={() => setLinkModalOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <TextInput
              value={linkLabelInput}
              onChangeText={setLinkLabelInput}
              placeholder="Link label (optional)"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.textInput,
                webNoOutline,
                {
                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                  borderColor: subtleBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={linkUrlInput}
              onChangeText={setLinkUrlInput}
              placeholder="https://..."
              placeholderTextColor={tokens.textMuted}
              autoCapitalize="none"
              style={[
                styles.textInput,
                webNoOutline,
                {
                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                  borderColor: subtleBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <PrimaryButton label="Insert Link" onPress={handleInsertReferenceLink} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Attach External Reference Link Modal */}
      <Modal
        visible={attachLinkModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAttachLinkModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setAttachLinkModalOpen(false)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                gap: SPACING.md,
                maxWidth: 400,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Attach Reference File Link
              </Text>
              <Pressable
                onPress={() => setAttachLinkModalOpen(false)}
                style={webNoOutline}
              >
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <TextInput
              value={attachLinkName}
              onChangeText={setAttachLinkName}
              placeholder="Document name (e.g. Algebra Worksheet PDF)"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.textInput,
                webNoOutline,
                {
                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                  borderColor: subtleBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={attachLinkUrl}
              onChangeText={setAttachLinkUrl}
              placeholder="https://drive.google.com/..."
              placeholderTextColor={tokens.textMuted}
              autoCapitalize="none"
              style={[
                styles.textInput,
                webNoOutline,
                {
                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                  borderColor: subtleBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <PrimaryButton label="Attach Reference" onPress={handleAddReferenceAttachment} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Settings Option Picker Bottom Sheet */}
      <Modal
        visible={settingsPickerKey !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsPickerKey(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { justifyContent: "flex-end", paddingHorizontal: 0 }]}
          onPress={() => setSettingsPickerKey(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                maxWidth: 480,
                width: "100%",
                alignSelf: "center",
                gap: SPACING.md,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {settingsPickerKey ? SETTINGS_PICKER_OPTIONS[settingsPickerKey].title : "Select"}
              </Text>
              <Pressable
                onPress={() => setSettingsPickerKey(null)}
                accessibilityLabel="Close selector"
                style={[
                  styles.sheetCloseCircle,
                  webNoOutline,
                  { backgroundColor: tokens.lavenderBg },
                ]}
              >
                <X size={17} color={tokens.primary} />
              </Pressable>
            </View>

            <View style={{ gap: 6 }}>
              {settingsPickerKey
                ? SETTINGS_PICKER_OPTIONS[settingsPickerKey].options.map((opt) => {
                    const cfg = SETTINGS_PICKER_OPTIONS[settingsPickerKey];
                    const active = settingsPickerDraft.includes(opt);
                    return (
                      <Pressable
                        key={opt}
                        onPress={() => {
                          if (cfg.multi) {
                            setSettingsPickerDraft((prev) => {
                              if (prev.includes(opt)) {
                                return prev.length > 1 ? prev.filter((x) => x !== opt) : prev;
                              }
                              return [...prev, opt];
                            });
                          } else {
                            setSettingsPickerDraft([opt]);
                          }
                        }}
                        style={[
                          styles.sortOptionRow,
                          webNoOutline,
                          {
                            backgroundColor: active
                              ? tokens.lavenderBg
                              : isDark
                                ? tokens.surfaceElevated
                                : "#F7F8FF",
                            borderColor: active ? "#6815F5" : subtleBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.modalOptText,
                            { color: active ? tokens.primary : tokens.textPrimary },
                          ]}
                        >
                          {opt}
                        </Text>
                        <View
                          style={[
                            cfg.multi ? styles.checkboxSquare : styles.radioOuter,
                            {
                              backgroundColor: cfg.multi && active ? "#6815F5" : "transparent",
                              borderColor: active ? "#6815F5" : subtleBorder,
                            },
                          ]}
                        >
                          {active ? (
                            cfg.multi ? (
                              <Check size={13} color="#FFFFFF" />
                            ) : (
                              <View style={styles.radioInner} />
                            )
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })
                : null}
            </View>

            <PrimaryButton label="Save Setting" onPress={handleSaveSettingsPicker} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Submission Cut-off Time Modal */}
      <Modal
        visible={cutoffModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCutoffModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setCutoffModalOpen(false)}>
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                gap: SPACING.md,
                maxWidth: 360,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              Submission Cut-off Time
            </Text>
            <TextInput
              value={cutoffDraftInput}
              onChangeText={setCutoffDraftInput}
              placeholder="23:59"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.textInput,
                webNoOutline,
                {
                  backgroundColor: isDark ? tokens.surfaceElevated : "#F7F8FF",
                  borderColor: subtleBorder,
                  color: tokens.textPrimary,
                  fontVariant: ["tabular-nums"],
                },
              ]}
            />
            <View style={styles.quickChipRow}>
              {["17:00", "18:00", "21:00", "23:59"].map((preset) => {
                const active = cutoffDraftInput === preset;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => setCutoffDraftInput(preset)}
                    style={[
                      styles.presetChip,
                      webNoOutline,
                      {
                        backgroundColor: active ? "#6815F5" : tokens.lavenderBg,
                        borderColor: active ? "#6815F5" : subtleBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        { color: active ? "#FFFFFF" : tokens.primary },
                      ]}
                    >
                      {formatTime24To12(preset)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.createTwoColRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setCutoffModalOpen(false)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Save Time" onPress={handleSaveCutoffTime} />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Clear Local Cache Confirmation Dialog */}
      <Modal
        visible={cacheModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCacheModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setCacheModalOpen(false)}>
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                gap: SPACING.md,
                maxWidth: 360,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <View style={styles.subTypeLeft}>
              <View style={[styles.uploadIconCircle, { backgroundColor: tokens.lavenderBg }]}>
                <Trash2 size={18} color={tokens.primary} />
              </View>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Clear Local Cache?
              </Text>
            </View>
            <Text style={[styles.hwMeta, { color: tokens.textMuted, lineHeight: 19 }]}>
              This removes temporary cached homework attachments from your device. Server records
              remain untouched.
            </Text>
            <View style={styles.createTwoColRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setCacheModalOpen(false)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Clear Cache"
                  onPress={() => void handleClearLocalHomeworkCache()}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        visible={Boolean(confirmDeleteHw)}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDeleteHw(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setConfirmDeleteHw(null)}>
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalSheet,
              {
                backgroundColor: surfaceCardBg,
                borderColor: subtleBorder,
                gap: SPACING.md,
                maxWidth: 420,
                width: "100%",
                alignSelf: "center",
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              {t("teacher.hwConfirmDeleteTitle")}
            </Text>
            <Text style={[styles.hwMeta, { color: tokens.textMuted }]}>
              Remove &ldquo;{confirmDeleteHw?.title}&rdquo; for{" "}
              {confirmDeleteHw?.totalStudents ?? 0} students? This cannot be undone.
            </Text>
            <View style={styles.exportRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setConfirmDeleteHw(null)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={deleting ? "Deleting..." : "Delete"}
                  onPress={() => {
                    if (confirmDeleteHw) void handleDeleteHomework(confirmDeleteHw);
                  }}
                  loading={deleting}
                  disabled={deleting}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Lightweight Toast */}
      {toast ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.toastPill,
            { backgroundColor: toast.ok ? tokens.textPrimary : "#991B1B" },
          ]}
        >
          <Text style={styles.toastText}>{toast.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contentOuter: {
    width: "100%",
    alignSelf: "center",
    gap: 12,
  },
  tabsCard: {
    position: "relative",
    zIndex: 30,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1,
    padding: 4,
    gap: 2,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  tabTouch: {
    minWidth: 0,
  },
  tabPillActive: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 9,
    borderRadius: 16,
  },
  tabPillIdle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 5,
    paddingVertical: 9,
    borderRadius: 16,
  },
  tabTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  tabTextIdle: {
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  filterChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 8,
    minHeight: 38,
    minWidth: 0,
    shadowColor: "#080B63",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  filterText: {
    flex: 1,
    fontWeight: "600",
  },
  summaryGrid: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 6,
  },
  summaryCard: {
    flex: 1,
    minHeight: 92,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 4,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    shadowColor: "#080B63",
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  summaryNum: {
    fontSize: 19,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    lineHeight: 23,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "500",
    textAlign: "center",
    lineHeight: 14,
  },
  mainCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#080B63",
    shadowOpacity: 0.09,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cardHeaderTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  viewToggleWrap: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  toggleBtnActive: {
    width: 32,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleBtnIdle: {
    width: 32,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  hwRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    paddingVertical: 13,
  },
  hwRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  subjectTile: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  hwTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    lineHeight: 18,
  },
  hwMeta: {
    fontSize: 11.5,
    fontWeight: "500",
    lineHeight: 15,
    marginTop: 2,
  },
  hwRowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
  },
  pillStack: {
    alignItems: "flex-end",
    gap: 4,
  },
  pillStackWide: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  statusPillText: {
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  moreBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  paginationBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  paginationInfo: {
    fontSize: 12,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  pageBtnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  pageBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  calendarWrap: {
    padding: 14,
    gap: SPACING.sm,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  calNavBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  calTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  weekdayRow: {
    flexDirection: "row",
  },
  weekdayText: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "700",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  calCell: {
    width: "14.285%",
    aspectRatio: 1.08,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  calDayNum: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  calDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  calHint: {
    fontSize: 11.5,
    textAlign: "center",
    paddingVertical: 4,
  },
  calDetailBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: SPACING.sm,
    gap: 6,
  },
  calDetailTitle: {
    fontSize: 12,
    fontWeight: "700",
  },
  calDetailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  calDetailItem: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  calDetailMeta: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  exportRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  exportSlot: {
    flex: 1,
    minWidth: 0,
  },
  exportCard: {
    width: "100%",
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  exportIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  exportTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  exportLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    lineHeight: 16,
  },
  exportMeta: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  emptyWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.xl,
    paddingVertical: 30,
    gap: 8,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    textAlign: "center",
  },
  emptySub: {
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  selectInput: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  selectInputText: {
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  inlineInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "500",
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "500",
    minHeight: 78,
    textAlignVertical: "top",
  },
  iconSquareBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  quickChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  progressPct: {
    fontSize: 12,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
  },
  subToolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  subChipGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  bulkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  bulkBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  avatarBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 12,
    fontWeight: "800",
  },
  toggleStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  toggleStatusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  syncBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 11,
  },
  syncBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    paddingHorizontal: SPACING.lg,
  },
  modalSheet: {
    borderRadius: 20,
    borderWidth: 1,
    padding: SPACING.lg,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: SPACING.sm,
  },
  modalOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalOptText: {
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  deleteRowBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 4,
  },
  deleteRowText: {
    fontSize: 13,
    fontWeight: "700",
  },
  toastPill: {
    position: "absolute",
    bottom: 96,
    alignSelf: "center",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  draftChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: 210,
  },
  draftTitle: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  draftMeta: {
    fontSize: 11,
    fontWeight: "500",
  },
  createTwoColRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
  },
  fieldLabelRich: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  labelWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  selectInputRich: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  inlineErrorText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  charCounterText: {
    fontSize: 11.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  rteContainer: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  rteToolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderBottomWidth: 1,
    flexWrap: "wrap",
    gap: 4,
  },
  rteGroup: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 2,
  },
  rteBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  rteDivider: {
    width: 1,
    height: 14,
    marginHorizontal: 3,
  },
  rteInput: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "500",
    textAlignVertical: "top",
  },
  dateInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  dateInputText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    paddingVertical: 0,
  },
  subTypeCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  subTypeLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  subTypeIconBox: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  subTypeTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  subTypeSub: {
    fontSize: 11.5,
    fontWeight: "500",
    marginTop: 1,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#6815F5",
  },
  subSettingsBox: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  uploadDropzone: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  uploadIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  inlineLinkAction: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingVertical: 2,
  },
  inlineLinkText: {
    fontSize: 12,
    fontWeight: "600",
  },
  attachmentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  removeAttachBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  assignTargetBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  assignTargetDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    flexShrink: 0,
  },
  assignTargetText: {
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
  },
  draftActionBtn: {
    width: "100%",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  draftActionText: {
    fontSize: 13,
    fontWeight: "700",
  },
  assignActionWrap: {
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#6815F5",
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  assignActionBtn: {
    width: "100%",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  assignActionText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  sheetCloseCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetToggleAllBtn: {
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  sheetToggleAllText: {
    fontSize: 12,
    fontWeight: "700",
  },
  checkboxSquare: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  subDetailsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  viewToggleGroup: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: RADII.pill,
    padding: 3,
    gap: 2,
  },
  subViewBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  subViewBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  filterCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterActiveDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#EC4899",
  },
  subTableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 6,
  },
  subTh: {
    fontSize: 11,
    fontWeight: "700",
  },
  subTableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    gap: 6,
  },
  subIndexCell: {
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  subStudentCell: {
    flex: 1.5,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  subMiniAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  subMiniAvatarText: {
    fontSize: 9.5,
    fontWeight: "800",
  },
  subNameText: {
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
    lineHeight: 15,
  },
  subRollCell: {
    fontSize: 11.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  subStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  subStatusText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  subDateText: {
    fontSize: 10.5,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    lineHeight: 13,
  },
  subActionCell: {
    width: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 5,
  },
  subActionCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  hwSortPill: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  byHwCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  byHwMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  fourPillGrid: {
    flexDirection: "row",
    gap: 6,
  },
  filterModalPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  filterModalPillText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  sortOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  detailInfoBox: {
    flexDirection: "row",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  detailAttachmentCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  detailDlBtn: {
    backgroundColor: "#6815F5",
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
    flexShrink: 0,
  },
  detailDlBtnText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  settingsCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  settingsItemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  settingsItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  settingsIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  hwToggleTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 2,
    justifyContent: "center",
  },
  hwToggleKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  hwToggleKnobOn: {
    alignSelf: "flex-end",
  },
  settingsValuePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexShrink: 0,
  },
  settingsValuePillText: {
    fontSize: 11.5,
    fontWeight: "700",
    flexShrink: 1,
  },
  settingsOutlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexShrink: 0,
  },
});
