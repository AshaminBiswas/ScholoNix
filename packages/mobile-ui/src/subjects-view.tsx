import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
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
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FlaskConical,
  FolderOpen,
  Globe,
  Laptop,
  Layers,
  LayoutGrid,
  Lightbulb,
  List,
  Palette,
  Search,
  Trophy,
  X,
} from "lucide-react-native";
import {
  getSubjectsThemeTokens,
  SPACING,
  type MobileLocale,
  type PortalExamResultItem,
  type PortalHomeworkItem,
  type PortalStudentSummary,
  type PortalStudyResourceItem,
  type PortalTimetableSlotItem,
  type ResolvedThemeMode,
  type SubjectPaletteVariant,
  type SubjectsThemeTokens,
} from "@scholonix/mobile-shared";
import { HeaderSchoolBuildingSvg } from "./cosmic-artwork";
import { SubjectsSkeleton } from "./skeleton";
import {
  USE_NATIVE_DRIVER,
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { StudentAvatar } from "./student-avatar";
import { useHardwareBack } from "./use-hardware-back";

export type SubjectCategoryTabKey = "all" | "Core" | "Optional" | "Activity";
export type SubjectViewMode = "grid" | "list";

export interface SubjectsWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface SubjectCurriculumInput {
  id: string;
  code?: string | null;
  name: string;
  category?: string | null;
  teacherName?: string | null;
  weeklyPeriods?: number | null;
  assignedClasses?: string[];
}

export interface SubjectsViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  role: "PARENT" | "STUDENT" | "TEACHER";
  guardianName: string;
  roleLabel: string;
  selectedChild?: PortalStudentSummary | null;
  childrenList?: SubjectsWardOption[];
  selectedChildId?: string | null;
  subjects: SubjectCurriculumInput[];
  homeworkItems?: PortalHomeworkItem[];
  studyResources?: PortalStudyResourceItem[];
  examResults?: PortalExamResultItem[];
  timetableSlots?: PortalTimetableSlotItem[];
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => void;
  onSelectChild?: (studentId: string) => void;
  onOpenStudyMaterial?: (subjectName: string) => void;
  onOpenAssignments?: (subjectName: string) => void;
  onBack: () => void;
  isFocused?: boolean;
}

interface NormalizedSubjectCard {
  id: string;
  code: string | null;
  name: string;
  categoryType: "Core" | "Optional" | "Activity";
  categoryLabel: string;
  teacherName: string | null;
  weeklyPeriods: number;
  assignedClasses: string[];
  homeworkTotal: number;
  homeworkCompleted: number;
  resourceCount: number;
  examAvgPct: number | null;
  progressPct: number;
  palette: SubjectPaletteVariant;
  glyph: string | null;
}

function resolveGreetingKey():
  | "dashboard.goodMorning"
  | "dashboard.goodAfternoon"
  | "dashboard.goodEvening" {
  const hour = new Date().getHours();
  if (hour < 12) return "dashboard.goodMorning";
  if (hour < 17) return "dashboard.goodAfternoon";
  return "dashboard.goodEvening";
}

function normalizeSubjectCategory(
  rawCategory: string | null | undefined,
  subjectName: string,
): "Core" | "Optional" | "Activity" {
  const cat = (rawCategory ?? "").trim().toUpperCase();
  const lowerName = subjectName.trim().toLowerCase();

  if (
    cat.includes("CO_SCHOLASTIC") ||
    cat.includes("ACTIVITY") ||
    cat.includes("SPORTS") ||
    cat.includes("CLUB") ||
    cat.includes("EXTRACURRICULAR")
  ) {
    return "Activity";
  }
  if (cat.includes("ELECTIVE") || cat.includes("OPTIONAL") || cat.includes("STREAM")) {
    return "Optional";
  }
  if (cat.includes("CORE") || cat.includes("COMPULSORY") || cat.includes("MAIN") || cat.includes("LAB")) {
    return "Core";
  }

  // Fallback classification when subject comes from timetable/homework without category metadata
  if (
    lowerName.includes("art") ||
    lowerName.includes("craft") ||
    lowerName.includes("music") ||
    lowerName.includes("dance") ||
    lowerName.includes("physical") ||
    lowerName.includes("sports") ||
    lowerName.includes("p.e") ||
    lowerName === "pe" ||
    lowerName.includes("yoga") ||
    lowerName.includes("drama") ||
    lowerName.includes("debate") ||
    lowerName.includes("club")
  ) {
    return "Activity";
  }

  if (
    lowerName.includes("general knowledge") ||
    lowerName === "gk" ||
    lowerName.includes("moral") ||
    lowerName.includes("sanskrit") ||
    lowerName.includes("french") ||
    lowerName.includes("german") ||
    lowerName.includes("spanish") ||
    lowerName.includes("elective") ||
    lowerName.includes("robotics") ||
    lowerName.includes("environmental") ||
    lowerName.includes("photography")
  ) {
    return "Optional";
  }

  return "Core";
}

const FALLBACK_PALETTES: SubjectPaletteVariant[] = [
  "purple",
  "blue",
  "green",
  "cyan",
  "violet",
  "orange",
];

function resolveSubjectVisualMeta(
  subjectName: string,
  categoryType: "Core" | "Optional" | "Activity",
  index: number,
): { palette: SubjectPaletteVariant; glyph: string | null } {
  const lower = subjectName.trim().toLowerCase();
  if (lower.includes("hindi")) {
    return { palette: "pink", glyph: "अ" };
  }
  if (lower.includes("bengali") || lower.includes("bangla")) {
    return { palette: "pink", glyph: "অ" };
  }
  if (lower.includes("math") || lower.includes("algebra") || lower.includes("geometry")) {
    return { palette: "blue", glyph: null };
  }
  if (
    lower.includes("sci") ||
    lower.includes("phys") ||
    lower.includes("chem") ||
    lower.includes("bio") ||
    lower.includes("evs")
  ) {
    return { palette: "green", glyph: null };
  }
  if (
    lower.includes("social") ||
    lower.includes("hist") ||
    lower.includes("geog") ||
    lower.includes("civics")
  ) {
    return { palette: "cyan", glyph: null };
  }
  if (
    lower.includes("eng") ||
    lower.includes("lit") ||
    lower.includes("read")
  ) {
    return { palette: "purple", glyph: null };
  }
  if (lower.includes("comp") || lower.includes("coding") || lower.includes("it")) {
    return { palette: "purple", glyph: null };
  }
  if (
    lower.includes("art") ||
    lower.includes("craft") ||
    lower.includes("music") ||
    lower.includes("dance")
  ) {
    return { palette: "violet", glyph: null };
  }
  if (
    lower.includes("physical") ||
    lower.includes("sport") ||
    lower.includes("yoga") ||
    lower === "pe"
  ) {
    return { palette: "purple", glyph: null };
  }
  if (categoryType === "Optional" || lower.includes("gk") || lower.includes("knowledge")) {
    return { palette: "orange", glyph: null };
  }
  if (categoryType === "Activity") {
    return { palette: index % 2 === 0 ? "violet" : "purple", glyph: null };
  }

  return {
    palette: FALLBACK_PALETTES[index % FALLBACK_PALETTES.length] ?? "purple",
    glyph: null,
  };
}

function renderSubjectIconNode(
  subjectName: string,
  glyph: string | null,
  color: string,
  size: number,
): React.ReactNode {
  if (glyph) {
    return (
      <Text
        style={{
          color,
          fontSize: size + 1,
          fontWeight: "800",
          lineHeight: size + 4,
        }}
      >
        {glyph}
      </Text>
    );
  }
  const lower = subjectName.trim().toLowerCase();
  if (lower.includes("math") || lower.includes("algebra") || lower.includes("geometry")) {
    return <Calculator size={size} color={color} />;
  }
  if (
    lower.includes("sci") ||
    lower.includes("phys") ||
    lower.includes("chem") ||
    lower.includes("bio") ||
    lower.includes("evs")
  ) {
    return <FlaskConical size={size} color={color} />;
  }
  if (
    lower.includes("social") ||
    lower.includes("hist") ||
    lower.includes("geog") ||
    lower.includes("civics")
  ) {
    return <Globe size={size} color={color} />;
  }
  if (lower.includes("comp") || lower.includes("coding") || lower.includes("it") || lower.includes("robot")) {
    return <Laptop size={size} color={color} />;
  }
  if (
    lower.includes("art") ||
    lower.includes("craft") ||
    lower.includes("paint") ||
    lower.includes("draw")
  ) {
    return <Palette size={size} color={color} />;
  }
  if (
    lower.includes("physical") ||
    lower.includes("sport") ||
    lower.includes("yoga") ||
    lower === "pe"
  ) {
    return <Activity size={size} color={color} />;
  }
  if (
    lower.includes("gk") ||
    lower.includes("knowledge") ||
    lower.includes("moral") ||
    lower.includes("opt")
  ) {
    return <Lightbulb size={size} color={color} />;
  }
  if (lower.includes("music") || lower.includes("drama") || lower.includes("club")) {
    return <Trophy size={size} color={color} />;
  }
  return <BookOpen size={size} color={color} />;
}

function chunkIntoRows<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

function AnimatedSubjectEntry({
  index,
  triggerKey,
  style,
  children,
}: {
  index: number;
  triggerKey: string;
  style?: object;
  children: React.ReactNode;
}) {
  const anim = useRef(new Animated.Value(Platform.OS === "web" ? 1 : 0)).current;

  useEffect(() => {
    if (Platform.OS === "web") return;
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 240,
      delay: Math.min(index * 28, 220),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [anim, index, triggerKey]);

  if (Platform.OS === "web") {
    return <View style={style}>{children}</View>;
  }

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [10, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function SubjectsView({
  mode,
  locale,
  role,
  guardianName,
  roleLabel,
  selectedChild,
  childrenList = [],
  selectedChildId,
  subjects,
  homeworkItems = [],
  studyResources = [],
  examResults = [],
  timetableSlots = [],
  loading = false,
  refreshing = false,
  errorMessage = null,
  onRefresh,
  onSelectChild,
  onOpenStudyMaterial,
  onOpenAssignments,
  onBack,
  isFocused = true,
}: SubjectsViewProps) {
  const { t } = useTranslation();
  const isRtl = locale === "ar";
  const tokens: SubjectsThemeTokens = getSubjectsThemeTokens(mode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);

  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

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

  const [activeTab, setActiveTab] = useState<SubjectCategoryTabKey>("all");
  const [viewMode, setViewMode] = useState<SubjectViewMode>("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);

  const sheetAnim = useRef(new Animated.Value(0)).current;
  const contentTransition = useSmoothKeyTransition(`${activeTab}-${viewMode}`, 6);

  useHardwareBack(() => {
    if (selectedSubjectId) {
      setSelectedSubjectId(null);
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

  // Merge and enrich curriculum subjects with real linked SaaS stats (homework, exams, resources, timetable)
  const normalizedSubjects = useMemo<NormalizedSubjectCard[]>(() => {
    const byKey = new Map<
      string,
      {
        id: string;
        code: string | null;
        name: string;
        rawCategory: string | null;
        teacherName: string | null;
        weeklyPeriods: number;
        assignedClasses: Set<string>;
      }
    >();

    const upsertBase = (entry: SubjectCurriculumInput) => {
      const cleanName = entry.name.trim();
      const normalizedRoleCheck = cleanName.toLowerCase().replace(/\s+/g, " ");
      if (
        !cleanName ||
        normalizedRoleCheck === "class teacher" ||
        normalizedRoleCheck === "subject teacher" ||
        normalizedRoleCheck === "homeroom teacher" ||
        normalizedRoleCheck === "class mentor" ||
        normalizedRoleCheck === "teacher" ||
        normalizedRoleCheck === "faculty"
      ) {
        return;
      }
      const key = cleanName.toLowerCase();
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, {
          id: entry.id || `subj_${key.replace(/\s+/g, "_")}`,
          code: entry.code?.trim() || null,
          name: cleanName,
          rawCategory: entry.category?.trim() || null,
          teacherName: entry.teacherName?.trim() || null,
          weeklyPeriods: Number(entry.weeklyPeriods ?? 0) || 0,
          assignedClasses: new Set((entry.assignedClasses ?? []).filter(Boolean)),
        });
      } else {
        if (!existing.code && entry.code?.trim()) {
          existing.code = entry.code.trim();
        }
        if (!existing.rawCategory && entry.category?.trim()) {
          existing.rawCategory = entry.category.trim();
        }
        if (!existing.teacherName && entry.teacherName?.trim()) {
          existing.teacherName = entry.teacherName.trim();
        }
        if (entry.weeklyPeriods && entry.weeklyPeriods > existing.weeklyPeriods) {
          existing.weeklyPeriods = entry.weeklyPeriods;
        }
        for (const cls of entry.assignedClasses ?? []) {
          if (cls.trim()) existing.assignedClasses.add(cls.trim());
        }
      }
    };

    for (const s of subjects) {
      upsertBase(s);
    }

    // Include subjects present in timetable, homework, resources, or exams if not in curriculum list
    const timetableCounts = new Map<string, { count: number; teacher: string | null }>();
    for (const slot of timetableSlots) {
      const sName = slot.subjectName?.trim();
      if (!sName) continue;
      const key = sName.toLowerCase();
      const prev = timetableCounts.get(key);
      timetableCounts.set(key, {
        count: (prev?.count ?? 0) + 1,
        teacher: prev?.teacher || slot.teacherName?.trim() || null,
      });
      upsertBase({
        id: `tt_${key}`,
        name: sName,
        teacherName: slot.teacherName,
        weeklyPeriods: 0,
      });
    }

    for (const hw of homeworkItems) {
      if (hw.subject?.trim()) {
        upsertBase({
          id: `hw_${hw.subject.trim().toLowerCase()}`,
          name: hw.subject.trim(),
          teacherName: hw.teacherName,
        });
      }
    }

    for (const res of studyResources) {
      const rSub = (res.subjectName ?? res.subject ?? "").trim();
      if (rSub) {
        upsertBase({
          id: `res_${rSub.toLowerCase()}`,
          name: rSub,
          teacherName: res.uploadedByName,
        });
      }
    }

    for (const ex of examResults) {
      if (ex.subject?.trim()) {
        upsertBase({
          id: `ex_${ex.subject.trim().toLowerCase()}`,
          name: ex.subject.trim(),
        });
      }
    }

    const list = Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));

    return list.map((item, idx) => {
      const key = item.name.toLowerCase();
      const categoryType = normalizeSubjectCategory(item.rawCategory, item.name);
      const categoryLabel =
        categoryType === "Core"
          ? t("subjects.catCoreLabel")
          : categoryType === "Optional"
            ? t("subjects.catOptionalLabel")
            : t("subjects.catActivityLabel");

      const ttInfo = timetableCounts.get(key);
      const resolvedTeacher = item.teacherName || ttInfo?.teacher || null;
      const resolvedPeriods =
        item.weeklyPeriods > 0 ? item.weeklyPeriods : ttInfo?.count ?? 0;

      const hwMatches = homeworkItems.filter(
        (hw) => hw.subject.trim().toLowerCase() === key,
      );
      const homeworkTotal = hwMatches.length;
      const homeworkCompleted = hwMatches.filter((hw) => {
        const up = hw.status.trim().toUpperCase();
        return up === "SUBMITTED" || up === "COMPLETED";
      }).length;

      const resourceCount = studyResources.filter(
        (sr) => (sr.subjectName ?? sr.subject ?? "").trim().toLowerCase() === key,
      ).length;

      const examMatches = examResults.filter(
        (ex) => ex.subject.trim().toLowerCase() === key && ex.maxMarks > 0,
      );
      const examAvgPct =
        examMatches.length > 0
          ? Math.round(
              examMatches.reduce(
                (sum, ex) => sum + Math.min(100, (ex.marksObtained / ex.maxMarks) * 100),
                0,
              ) / examMatches.length,
            )
          : null;

      let progressPct = 0;
      if (homeworkTotal > 0 && examAvgPct !== null) {
        const hwPct = (homeworkCompleted / homeworkTotal) * 100;
        progressPct = Math.round(hwPct * 0.5 + examAvgPct * 0.5);
      } else if (homeworkTotal > 0) {
        progressPct = Math.round((homeworkCompleted / homeworkTotal) * 100);
      } else if (examAvgPct !== null) {
        progressPct = examAvgPct;
      } else if (resourceCount > 0) {
        progressPct = Math.min(100, resourceCount * 20);
      }

      const visual = resolveSubjectVisualMeta(item.name, categoryType, idx);

      return {
        id: item.id,
        code: item.code,
        name: item.name,
        categoryType,
        categoryLabel,
        teacherName: resolvedTeacher,
        weeklyPeriods: resolvedPeriods,
        assignedClasses: Array.from(item.assignedClasses),
        homeworkTotal,
        homeworkCompleted,
        resourceCount,
        examAvgPct,
        progressPct: Math.max(0, Math.min(100, progressPct)),
        palette: visual.palette,
        glyph: visual.glyph,
      };
    });
  }, [examResults, homeworkItems, studyResources, subjects, t, timetableSlots]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedSubjects.filter((item) => {
      if (activeTab !== "all" && item.categoryType !== activeTab) return false;
      if (q) {
        const hay = `${item.name} ${item.categoryLabel} ${item.code ?? ""} ${
          item.teacherName ?? ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTab, normalizedSubjects, searchQuery]);

  const gridRows = useMemo(() => chunkIntoRows(filteredSubjects, 3), [filteredSubjects]);

  const modalSubject = useMemo(
    () => normalizedSubjects.find((s) => s.id === selectedSubjectId) ?? null,
    [normalizedSubjects, selectedSubjectId],
  );

  useEffect(() => {
    if (modalSubject) {
      sheetAnim.setValue(0);
      Animated.timing(sheetAnim, {
        toValue: 1,
        duration: 240,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }
  }, [modalSubject, sheetAnim]);

  const closeModal = () => {
    Animated.timing(sheetAnim, {
      toValue: 0,
      duration: 160,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => setSelectedSubjectId(null));
  };

  const switchTab = (next: SubjectCategoryTabKey) => {
    if (next === activeTab) return;
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setActiveTab(next);
  };

  const switchViewMode = (next: SubjectViewMode) => {
    if (next === viewMode) return;
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setViewMode(next);
  };

  const activeWardId =
    selectedChildId || selectedChild?.id || childrenList[0]?.studentId;
  const wardDisplayName =
    role === "TEACHER"
      ? guardianName
      : selectedChild?.studentName ||
        childrenList.find((w) => w.studentId === activeWardId)?.studentName ||
        guardianName;
  const wardMeta =
    role === "TEACHER"
      ? `${roleLabel} • ${normalizedSubjects.length} ${t("subjects.title")}`
      : selectedChild
        ? `${selectedChild.currentGrade} • ${selectedChild.currentSection}`
        : (() => {
            const match = childrenList.find((w) => w.studentId === activeWardId);
            return match ? `${match.grade} • ${match.section}` : roleLabel;
          })();

  const tabs: Array<{ key: SubjectCategoryTabKey; label: string }> = [
    { key: "all", label: t("subjects.tabAll") },
    { key: "Core", label: t("subjects.tabCore") },
    { key: "Optional", label: t("subjects.tabOptional") },
    { key: "Activity", label: t("subjects.tabActivity") },
  ];

  const categorySummary = useMemo(() => {
    if (activeTab === "all") return null;
    const count = filteredSubjects.length;
    if (activeTab === "Core") {
      return {
        title: t("subjects.summaryCoreTitle", { count }),
        subtitle: t("subjects.summaryCoreSubtitle"),
        palette: tokens.palettes.purple,
        icon: <Layers size={20} color={tokens.palettes.purple.fg} />,
      };
    }
    if (activeTab === "Optional") {
      return {
        title: t("subjects.summaryOptionalTitle", { count }),
        subtitle: t("subjects.summaryOptionalSubtitle"),
        palette: tokens.palettes.orange,
        icon: <Lightbulb size={20} color={tokens.palettes.orange.fg} />,
      };
    }
    return {
      title: t("subjects.summaryActivityTitle", { count }),
      subtitle: t("subjects.summaryActivitySubtitle"),
      palette: tokens.palettes.violet,
      icon: <Trophy size={20} color={tokens.palettes.violet.fg} />,
    };
  }, [activeTab, filteredSubjects.length, t, tokens.palettes]);

  const emptyContent = useMemo(() => {
    if (searchQuery.trim().length > 0 && normalizedSubjects.length > 0) {
      return {
        title: t("subjects.emptySearchTitle"),
        body: t("subjects.emptySearchBody"),
        palette: tokens.palettes.purple,
        icon: <Search size={26} color={tokens.palettes.purple.fg} />,
      };
    }
    if (activeTab === "Core") {
      return {
        title: t("subjects.emptyCoreTitle"),
        body: t("subjects.emptyCoreBody"),
        palette: tokens.palettes.purple,
        icon: <Layers size={26} color={tokens.palettes.purple.fg} />,
      };
    }
    if (activeTab === "Optional") {
      return {
        title: t("subjects.emptyOptionalTitle"),
        body: t("subjects.emptyOptionalBody"),
        palette: tokens.palettes.orange,
        icon: <Lightbulb size={26} color={tokens.palettes.orange.fg} />,
      };
    }
    if (activeTab === "Activity") {
      return {
        title: t("subjects.emptyActivityTitle"),
        body: t("subjects.emptyActivityBody"),
        palette: tokens.palettes.violet,
        icon: <Trophy size={26} color={tokens.palettes.violet.fg} />,
      };
    }
    return {
      title: t("subjects.emptyAllTitle"),
      body: t("subjects.emptyAllBody"),
      palette: tokens.palettes.purple,
      icon: <BookOpen size={26} color={tokens.palettes.purple.fg} />,
    };
  }, [activeTab, normalizedSubjects.length, searchQuery, t, tokens.palettes]);

  if (loading && normalizedSubjects.length === 0) {
    return <SubjectsSkeleton mode={mode} />;
  }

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
        onScroll={handleTabBarScroll}
        scrollEventThrottle={16}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={tokens.textRoyal}
            />
          ) : undefined
        }
      >
        {/* Cosmic Header Shell (NO School Logo / Name, NO Menu / Bell) */}
        <LinearGradient
          colors={tokens.headerGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.headerContainer}
        >
          <Svg
            viewBox="0 0 390 220"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id="subjectsHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#00CFFF" stopOpacity={0.72} />
                <Stop offset="50%" stopColor="#D83BFF" stopOpacity={0.88} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.85} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105 L 390 220 L 0 220 Z"
              fill="#813BFF"
              fillOpacity={0.22}
            />
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105"
              fill="none"
              stroke="url(#subjectsHdrWave)"
              strokeWidth={1.8}
            />
          </Svg>

          <SafeAreaView edges={["top"]}>
            <View
              style={[
                styles.welcomeRow,
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <View style={styles.welcomeCopy}>
                <Text style={styles.greetingLabel}>{t(resolveGreetingKey())}</Text>
                <Text style={styles.guardianName} numberOfLines={2}>
                  {guardianName}
                </Text>
                <View style={styles.roleBadgePill}>
                  <Text style={styles.roleBadgeText}>{roleLabel}</Text>
                </View>
              </View>

              <View style={styles.buildingWrap} pointerEvents="none">
                <HeaderSchoolBuildingSvg />
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Main Content Area */}
        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {/* Overlapping Glass Student Switcher Card */}
          <View style={styles.switcherWrap}>
            <Pressable
              onPress={() => {
                if (childrenList.length > 1 && onSelectChild) {
                  if (Platform.OS !== "web") {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  }
                  setStudentDropdownOpen((prev) => !prev);
                }
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: studentDropdownOpen }}
              style={[
                styles.studentGlassCard,
                {
                  backgroundColor: tokens.glassCardBg,
                  borderColor: tokens.glassCardBorder,
                },
                isRtl ? styles.rowReverse : styles.rowNormal,
                webNoOutline,
              ]}
            >
              <View
                style={[
                  styles.studentLeft,
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <StudentAvatar
                  photoUrl={role === "TEACHER" ? null : selectedChild?.photoUrl}
                  name={wardDisplayName}
                  size={44}
                  gradientColors={tokens.activeTabGradient}
                  imageStyle={styles.avatarImg}
                  fallbackStyle={styles.avatarFallback}
                  initialsStyle={styles.avatarInitials}
                />
                <View style={styles.studentInfoCol}>
                  <Text
                    style={[
                      styles.studentName,
                      { color: tokens.textPrimary, textAlign: isRtl ? "right" : "left" },
                    ]}
                    numberOfLines={1}
                  >
                    {wardDisplayName}
                  </Text>
                  <Text
                    style={[
                      styles.studentMeta,
                      { color: tokens.textRoyal, textAlign: isRtl ? "right" : "left" },
                    ]}
                    numberOfLines={1}
                  >
                    {wardMeta}
                  </Text>
                </View>
              </View>
              {childrenList.length > 1 && onSelectChild ? (
                <ChevronDown
                  size={20}
                  color={tokens.textRoyal}
                  style={{
                    transform: [{ rotate: studentDropdownOpen ? "180deg" : "0deg" }],
                  }}
                />
              ) : null}
            </Pressable>

            {studentDropdownOpen && childrenList.length > 1 && onSelectChild ? (
              <View
                style={[
                  styles.dropdownCard,
                  {
                    backgroundColor: tokens.glassCardBg,
                    borderColor: tokens.glassCardBorder,
                  },
                ]}
              >
                {childrenList.map((child) => {
                  const isActive = child.studentId === activeWardId;
                  return (
                    <Pressable
                      key={child.studentId}
                      onPress={() => {
                        onSelectChild(child.studentId);
                        setStudentDropdownOpen(false);
                      }}
                      style={[
                        styles.dropdownOption,
                        isActive ? { backgroundColor: tokens.chevronBg } : null,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                        webNoOutline,
                      ]}
                    >
                      <View
                        style={[
                          styles.studentLeft,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                        ]}
                      >
                        <StudentAvatar
                          photoUrl={isActive ? selectedChild?.photoUrl : null}
                          name={child.studentName}
                          size={38}
                          gradientColors={tokens.activeTabGradient}
                          imageStyle={styles.avatarImg}
                          fallbackStyle={styles.avatarFallback}
                          initialsStyle={styles.avatarInitials}
                        />
                        <View style={styles.studentInfoCol}>
                          <Text
                            style={[styles.dropdownName, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {child.studentName}
                          </Text>
                          <Text
                            style={[styles.dropdownMeta, { color: tokens.textRoyal }]}
                            numberOfLines={1}
                          >
                            {child.grade} • {child.section}
                          </Text>
                        </View>
                      </View>
                      {isActive ? (
                        <CheckCircle2 size={18} color={tokens.textPurple} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* Back Button + Subjects Title */}
          <View
            style={[
              styles.headingRow,
              isRtl ? styles.rowReverse : styles.rowNormal,
            ]}
          >
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t("common.back")}
              style={({ pressed }) => [
                styles.backCircleBtn,
                {
                  backgroundColor: tokens.cardBg,
                  borderColor: tokens.cardBorder,
                  opacity: pressed ? 0.85 : 1,
                },
                webNoOutline,
              ]}
            >
              {isRtl ? (
                <ArrowRight size={20} color={tokens.textRoyal} />
              ) : (
                <ArrowLeft size={20} color={tokens.textRoyal} />
              )}
            </Pressable>
            <Text style={[styles.pageTitle, { color: tokens.textPrimary }]}>
              {t("subjects.title")}
            </Text>
          </View>

          {/* Error Banner (non-blocking) */}
          {errorMessage ? (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: tokens.cardBg,
                  borderColor: "#EF4444",
                },
              ]}
            >
              <Text style={[styles.errorText, { color: "#EF4444" }]}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {/* Category Filter Tabs (All, Core, Optional, Activity) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.tabsScrollRow,
              isRtl ? styles.rowReverse : styles.rowNormal,
            ]}
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => switchTab(tab.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    { transform: [{ scale: pressed ? 0.96 : 1 }] },
                    webNoOutline,
                  ]}
                >
                  {active ? (
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.activeTabPill}
                    >
                      <Text style={styles.activeTabText}>{tab.label}</Text>
                    </LinearGradient>
                  ) : (
                    <View
                      style={[
                        styles.inactiveTabPill,
                        {
                          backgroundColor: tokens.inactiveTabBg,
                          borderColor: tokens.inactiveTabBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.inactiveTabText, { color: tokens.textPrimary }]}
                      >
                        {tab.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Search Input + Grid/List View Toggle */}
          <View
            style={[
              styles.searchFilterRow,
              isRtl ? styles.rowReverse : styles.rowNormal,
            ]}
          >
            <View
              style={[
                styles.searchInputWrap,
                {
                  backgroundColor: tokens.inputBg,
                  borderColor: tokens.inputBorder,
                },
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <Search size={17} color={tokens.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={t("subjects.searchPlaceholder")}
                placeholderTextColor={tokens.placeholderText}
                style={[
                  styles.searchInput,
                  {
                    color: tokens.textPrimary,
                    textAlign: isRtl ? "right" : "left",
                  },
                  webNoOutline,
                ]}
                returnKeyType="search"
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  onPress={() => setSearchQuery("")}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={webNoOutline}
                >
                  <X size={16} color={tokens.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <View
              style={[
                styles.viewTogglePill,
                {
                  backgroundColor: tokens.cardBg,
                  borderColor: tokens.cardBorder,
                },
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <Pressable
                onPress={() => switchViewMode("grid")}
                accessibilityRole="button"
                accessibilityLabel={t("subjects.gridViewLabel")}
                accessibilityState={{ selected: viewMode === "grid" }}
                style={webNoOutline}
              >
                {viewMode === "grid" ? (
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.viewToggleActiveBtn}
                  >
                    <LayoutGrid size={16} color="#FFFFFF" />
                  </LinearGradient>
                ) : (
                  <View style={styles.viewToggleIdleBtn}>
                    <LayoutGrid size={16} color={tokens.textRoyal} />
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={() => switchViewMode("list")}
                accessibilityRole="button"
                accessibilityLabel={t("subjects.listViewLabel")}
                accessibilityState={{ selected: viewMode === "list" }}
                style={webNoOutline}
              >
                {viewMode === "list" ? (
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.viewToggleActiveBtn}
                  >
                    <List size={16} color="#FFFFFF" />
                  </LinearGradient>
                ) : (
                  <View style={styles.viewToggleIdleBtn}>
                    <List size={16} color={tokens.textRoyal} />
                  </View>
                )}
              </Pressable>
            </View>
          </View>

          {/* Category Summary Banner (Core / Optional / Activity tabs) */}
          {categorySummary ? (
            <Animated.View style={contentTransition}>
              <LinearGradient
                colors={tokens.summaryBannerGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.summaryBannerCard,
                  { borderColor: tokens.summaryBannerBorder },
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <View
                  style={[
                    styles.summaryIconBox,
                    { backgroundColor: categorySummary.palette.bg },
                  ]}
                >
                  {categorySummary.icon}
                </View>
                <View style={styles.summaryTextCol}>
                  <Text
                    style={[
                      styles.summaryTitle,
                      {
                        color: tokens.textPrimary,
                        textAlign: isRtl ? "right" : "left",
                      },
                    ]}
                  >
                    {categorySummary.title}
                  </Text>
                  <Text
                    style={[
                      styles.summarySubtitle,
                      {
                        color: tokens.textMuted,
                        textAlign: isRtl ? "right" : "left",
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {categorySummary.subtitle}
                  </Text>
                </View>
              </LinearGradient>
            </Animated.View>
          ) : null}

          {/* Subjects Grid / List Content or Empty State */}
          <Animated.View style={contentTransition}>
            {filteredSubjects.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: tokens.cardBg,
                    borderColor: tokens.cardBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.emptyIconCircle,
                    { backgroundColor: emptyContent.palette.bg },
                  ]}
                >
                  {emptyContent.icon}
                </View>
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  {emptyContent.title}
                </Text>
                <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                  {emptyContent.body}
                </Text>
              </View>
            ) : viewMode === "grid" ? (
              <View style={styles.gridColumnWrap}>
                {gridRows.map((rowItems, rowIndex) => {
                  const slots: Array<NormalizedSubjectCard | null> = [...rowItems];
                  while (slots.length < 3) slots.push(null);
                  return (
                    <View
                      key={`row-${rowIndex}`}
                      style={[
                        styles.gridRow,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      {slots.map((subject, slotIdx) => {
                        if (!subject) {
                          return (
                            <View
                              key={`spacer-${rowIndex}-${slotIdx}`}
                              style={styles.gridSlotSpacer}
                            />
                          );
                        }
                        const palette = tokens.palettes[subject.palette];
                        const cardIndex = rowIndex * 3 + slotIdx;
                        return (
                          <AnimatedSubjectEntry
                            key={subject.id}
                            index={cardIndex}
                            triggerKey={`${activeTab}-${viewMode}-${searchQuery}`}
                            style={styles.gridSlot}
                          >
                            <Pressable
                              onPress={() => setSelectedSubjectId(subject.id)}
                              accessibilityRole="button"
                              accessibilityLabel={subject.name}
                              style={({ pressed }) => [
                                styles.gridCard,
                                {
                                  backgroundColor: tokens.cardBg,
                                  borderColor: tokens.cardBorder,
                                  transform: [{ scale: pressed ? 0.97 : 1 }],
                                },
                                webNoOutline,
                              ]}
                            >
                              <View
                                style={[
                                  styles.gridCardTopRow,
                                  isRtl ? styles.rowReverse : styles.rowNormal,
                                ]}
                              >
                                <View
                                  style={[
                                    styles.gridIconBox,
                                    { backgroundColor: palette.bg },
                                  ]}
                                >
                                  {renderSubjectIconNode(
                                    subject.name,
                                    subject.glyph,
                                    palette.fg,
                                    19,
                                  )}
                                </View>
                                <View
                                  style={[
                                    styles.chevronCircle,
                                    { backgroundColor: tokens.chevronBg },
                                  ]}
                                >
                                  {isRtl ? (
                                    <ChevronLeft size={14} color={tokens.chevronFg} />
                                  ) : (
                                    <ChevronRight size={14} color={tokens.chevronFg} />
                                  )}
                                </View>
                              </View>

                              <View style={styles.gridTextCol}>
                                <Text
                                  style={[
                                    styles.gridSubjectTitle,
                                    {
                                      color: tokens.textPrimary,
                                      textAlign: isRtl ? "right" : "left",
                                    },
                                  ]}
                                  numberOfLines={2}
                                >
                                  {subject.name}
                                </Text>
                                <Text
                                  style={[
                                    styles.gridCategoryLabel,
                                    {
                                      color: tokens.textMuted,
                                      textAlign: isRtl ? "right" : "left",
                                    },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {subject.categoryLabel}
                                </Text>
                              </View>

                              <View
                                style={[
                                  styles.progressRow,
                                  isRtl ? styles.rowReverse : styles.rowNormal,
                                ]}
                              >
                                <View
                                  style={[
                                    styles.progressTrack,
                                    { backgroundColor: tokens.progressTrackBg },
                                  ]}
                                >
                                  {Platform.OS === "web" ? (
                                    <View
                                      style={[
                                        styles.progressFill,
                                        {
                                          width: `${subject.progressPct}%`,
                                          backgroundImage: `linear-gradient(90deg, ${tokens.progressFillGradient.join(", ")})`,
                                        } as never,
                                      ]}
                                    />
                                  ) : (
                                    <LinearGradient
                                      colors={tokens.progressFillGradient}
                                      start={{ x: 0, y: 0.5 }}
                                      end={{ x: 1, y: 0.5 }}
                                      style={[
                                        styles.progressFill,
                                        { width: `${subject.progressPct}%` },
                                      ]}
                                    />
                                  )}
                                </View>
                                <Text
                                  style={[
                                    styles.progressValueText,
                                    { color: tokens.statusGreen },
                                  ]}
                                >
                                  {subject.progressPct}%
                                </Text>
                              </View>
                            </Pressable>
                          </AnimatedSubjectEntry>
                        );
                      })}
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.listStack}>
                {filteredSubjects.map((subject, idx) => {
                  const palette = tokens.palettes[subject.palette];
                  return (
                    <AnimatedSubjectEntry
                      key={subject.id}
                      index={idx}
                      triggerKey={`${activeTab}-${viewMode}-${searchQuery}`}
                    >
                      <Pressable
                        onPress={() => setSelectedSubjectId(subject.id)}
                        accessibilityRole="button"
                        accessibilityLabel={subject.name}
                        style={({ pressed }) => [
                          styles.listCard,
                          {
                            backgroundColor: tokens.cardBg,
                            borderColor: tokens.cardBorder,
                            transform: [{ scale: pressed ? 0.99 : 1 }],
                          },
                          isRtl ? styles.rowReverse : styles.rowNormal,
                          webNoOutline,
                        ]}
                      >
                        <View
                          style={[
                            styles.listIconBox,
                            { backgroundColor: palette.bg },
                          ]}
                        >
                          {renderSubjectIconNode(
                            subject.name,
                            subject.glyph,
                            palette.fg,
                            22,
                          )}
                        </View>

                        <View style={styles.listMiddleCol}>
                          <View
                            style={[
                              styles.listTopMetaRow,
                              isRtl ? styles.rowReverse : styles.rowNormal,
                            ]}
                          >
                            <Text
                              style={[
                                styles.listSubjectTitle,
                                {
                                  color: tokens.textPrimary,
                                  textAlign: isRtl ? "right" : "left",
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {subject.name}
                            </Text>
                            <Text
                              style={[
                                styles.listProgressValue,
                                { color: tokens.statusGreen },
                              ]}
                            >
                              {subject.progressPct}%
                            </Text>
                          </View>

                          <Text
                            style={[
                              styles.listCategoryMeta,
                              {
                                color: tokens.textMuted,
                                textAlign: isRtl ? "right" : "left",
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {subject.categoryLabel}
                            {subject.teacherName ? ` • ${subject.teacherName}` : ""}
                          </Text>

                          <View
                            style={[
                              styles.progressTrack,
                              { backgroundColor: tokens.progressTrackBg },
                            ]}
                          >
                            {Platform.OS === "web" ? (
                              <View
                                style={[
                                  styles.progressFill,
                                  {
                                    width: `${subject.progressPct}%`,
                                    backgroundImage: `linear-gradient(90deg, ${tokens.progressFillGradient.join(", ")})`,
                                  } as never,
                                ]}
                              />
                            ) : (
                              <LinearGradient
                                colors={tokens.progressFillGradient}
                                start={{ x: 0, y: 0.5 }}
                                end={{ x: 1, y: 0.5 }}
                                style={[
                                  styles.progressFill,
                                  { width: `${subject.progressPct}%` },
                                ]}
                              />
                            )}
                          </View>
                        </View>

                        {isRtl ? (
                          <ChevronLeft size={20} color={tokens.textRoyal} />
                        ) : (
                          <ChevronRight size={20} color={tokens.textRoyal} />
                        )}
                      </Pressable>
                    </AnimatedSubjectEntry>
                  );
                })}
              </View>
            )}
          </Animated.View>
        </Animated.View>
      </ScrollView>

      {/* Subject Quick Overview Bottom Sheet Modal */}
      <Modal
        visible={Boolean(modalSubject)}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <Pressable
          onPress={closeModal}
          style={[styles.modalBackdrop, { backgroundColor: tokens.modalOverlayBg }]}
        >
          {modalSubject ? (
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={styles.modalSheetOuter}
            >
              <Animated.View
                style={[
                  styles.modalSheetCard,
                  {
                    backgroundColor: tokens.modalBg,
                    borderColor: tokens.modalBorder,
                    opacity: sheetAnim,
                    transform: [
                      {
                        translateY: sheetAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [28, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                {/* Modal Header */}
                <View
                  style={[
                    styles.modalHeaderRow,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.modalHeaderLeft,
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <View
                      style={[
                        styles.modalIconBox,
                        {
                          backgroundColor: tokens.palettes[modalSubject.palette].bg,
                        },
                      ]}
                    >
                      {renderSubjectIconNode(
                        modalSubject.name,
                        modalSubject.glyph,
                        tokens.palettes[modalSubject.palette].fg,
                        22,
                      )}
                    </View>
                    <View style={styles.modalTitleCol}>
                      <Text
                        style={[
                          styles.modalSubjectName,
                          {
                            color: tokens.textPrimary,
                            textAlign: isRtl ? "right" : "left",
                          },
                        ]}
                      >
                        {modalSubject.name}
                      </Text>
                      <View
                        style={[
                          styles.modalSubMetaRow,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                        ]}
                      >
                        <Text
                          style={[
                            styles.modalSubjectCat,
                            { color: tokens.textMuted },
                          ]}
                        >
                          {modalSubject.categoryLabel}
                        </Text>
                        {modalSubject.code ? (
                          <View
                            style={[
                              styles.codeBadge,
                              { backgroundColor: tokens.chevronBg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.codeBadgeText,
                                { color: tokens.textPurple },
                              ]}
                            >
                              {modalSubject.code}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </View>

                  <Pressable
                    onPress={closeModal}
                    accessibilityRole="button"
                    accessibilityLabel={t("subjects.closeOverview")}
                    style={[styles.modalCloseBtn, webNoOutline]}
                  >
                    <X size={20} color={tokens.textMuted} />
                  </Pressable>
                </View>

                {/* Progress + Teacher & Period Info Card */}
                <View
                  style={[
                    styles.modalSummaryBox,
                    {
                      backgroundColor: tokens.modalSummaryBg,
                      borderColor: tokens.modalSummaryBorder,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.modalInfoRow,
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <Text style={[styles.modalInfoLabel, { color: tokens.textMuted }]}>
                      {t("subjects.syllabusCompletion")}
                    </Text>
                    <Text
                      style={[
                        styles.modalProgressPercent,
                        { color: tokens.statusGreen },
                      ]}
                    >
                      {modalSubject.progressPct}%
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.modalProgressTrack,
                      { backgroundColor: tokens.progressTrackBg },
                    ]}
                  >
                    <LinearGradient
                      colors={tokens.progressFillGradient}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={[
                        styles.progressFill,
                        { width: `${modalSubject.progressPct}%` },
                      ]}
                    />
                  </View>

                  <View
                    style={[
                      styles.modalInfoRow,
                      { paddingTop: 4 },
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <Text style={[styles.modalInfoLabel, { color: tokens.textMuted }]}>
                      {modalSubject.categoryType === "Activity"
                        ? t("subjects.instructor")
                        : t("subjects.subjectTeacher")}
                    </Text>
                    <Text
                      style={[styles.modalInfoValue, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {modalSubject.teacherName || t("subjects.unassignedTeacher")}
                    </Text>
                  </View>

                  {modalSubject.weeklyPeriods > 0 ? (
                    <View
                      style={[
                        styles.modalInfoRow,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <Text style={[styles.modalInfoLabel, { color: tokens.textMuted }]}>
                        {t("subjects.weeklyPeriods")}
                      </Text>
                      <Text
                        style={[styles.modalInfoValue, { color: tokens.textPrimary }]}
                      >
                        {t("subjects.periodsPerWeek", {
                          count: modalSubject.weeklyPeriods,
                        })}
                      </Text>
                    </View>
                  ) : null}

                  {modalSubject.assignedClasses.length > 0 ? (
                    <View
                      style={[
                        styles.modalInfoRow,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <Text style={[styles.modalInfoLabel, { color: tokens.textMuted }]}>
                        {t("subjects.assignedClasses")}
                      </Text>
                      <Text
                        style={[styles.modalInfoValue, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {modalSubject.assignedClasses.join(", ")}
                      </Text>
                    </View>
                  ) : null}

                  {modalSubject.resourceCount > 0 || modalSubject.homeworkTotal > 0 ? (
                    <View
                      style={[
                        styles.statsPillsRow,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <View
                        style={[
                          styles.miniStatChip,
                          { backgroundColor: tokens.palettes.blue.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniStatText,
                            { color: tokens.palettes.blue.fg },
                          ]}
                        >
                          {t("subjects.linkedResources")}: {modalSubject.resourceCount}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.miniStatChip,
                          { backgroundColor: tokens.palettes.purple.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniStatText,
                            { color: tokens.palettes.purple.fg },
                          ]}
                        >
                          {t("subjects.linkedHomework")}: {modalSubject.homeworkTotal}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </View>

                {/* Action CTAs: Study Material & Assignments */}
                <View
                  style={[
                    styles.modalActionsRow,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      const subjName = modalSubject.name;
                      setSelectedSubjectId(null);
                      onOpenStudyMaterial?.(subjName);
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.modalOutlineBtn,
                      {
                        backgroundColor: tokens.outlineBtnBg,
                        borderColor: tokens.outlineBtnBorder,
                        opacity: pressed ? 0.88 : 1,
                      },
                      isRtl ? styles.rowReverse : styles.rowNormal,
                      webNoOutline,
                    ]}
                  >
                    <FolderOpen size={16} color={tokens.textPurple} />
                    <Text
                      style={[styles.modalOutlineText, { color: tokens.textRoyal }]}
                      numberOfLines={1}
                    >
                      {t("subjects.studyMaterialBtn")}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const subjName = modalSubject.name;
                      setSelectedSubjectId(null);
                      onOpenAssignments?.(subjName);
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.modalPrimaryBtnWrap,
                      { opacity: pressed ? 0.9 : 1 },
                      webNoOutline,
                    ]}
                  >
                    <LinearGradient
                      colors={tokens.activeTabGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[
                        styles.modalPrimaryBtn,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <ClipboardList size={16} color="#FFFFFF" />
                      <Text style={styles.modalPrimaryText} numberOfLines={1}>
                        {t("subjects.assignmentsBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </Animated.View>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: {
    paddingBottom: 112,
  },
  rowNormal: { flexDirection: "row" },
  rowReverse: { flexDirection: "row-reverse" },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 38,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  welcomeRow: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  welcomeCopy: {
    flex: 1,
    gap: 2,
    paddingRight: SPACING.sm,
  },
  greetingLabel: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 13.5,
    fontWeight: "600",
  },
  guardianName: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 27,
  },
  roleBadgePill: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  roleBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  buildingWrap: {
    marginRight: -6,
  },
  mainBody: {
    paddingHorizontal: SPACING.lg,
    gap: 12,
  },
  switcherWrap: {
    marginTop: -24,
    gap: 8,
  },
  studentGlassCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#171638",
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  studentLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 12,
  },
  avatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  studentInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  studentName: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  studentMeta: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  dropdownCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 6,
    gap: 4,
    shadowColor: "#171638",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  dropdownOption: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "space-between",
  },
  dropdownName: {
    fontSize: 14,
    fontWeight: "700",
  },
  dropdownMeta: {
    fontSize: 12,
    fontWeight: "500",
  },
  headingRow: {
    alignItems: "center",
    gap: 10,
    paddingTop: 2,
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  pageTitle: {
    fontSize: 23,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  errorBanner: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  tabsScrollRow: {
    gap: 8,
    paddingVertical: 2,
  },
  activeTabPill: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: "#813BFF",
    shadowOpacity: 0.34,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  activeTabText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  inactiveTabPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  inactiveTabText: {
    fontSize: 13,
    fontWeight: "600",
  },
  searchFilterRow: {
    alignItems: "center",
    gap: 8,
  },
  searchInputWrap: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    height: 42,
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "500",
    paddingVertical: 6,
  },
  viewTogglePill: {
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    alignItems: "center",
    gap: 2,
  },
  viewToggleActiveBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  viewToggleIdleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryBannerCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "center",
    gap: 12,
    shadowColor: "#171638",
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  summaryIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  summarySubtitle: {
    fontSize: 12,
    fontWeight: "500",
  },
  gridColumnWrap: {
    gap: 8,
  },
  gridRow: {
    gap: 8,
    alignItems: "stretch",
  },
  gridSlot: {
    flex: 1,
  },
  gridSlotSpacer: {
    flex: 1,
  },
  gridCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    gap: 8,
    minHeight: 126,
    justifyContent: "space-between",
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  gridCardTopRow: {
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 4,
  },
  gridIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  chevronCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  gridTextCol: {
    gap: 2,
  },
  gridSubjectTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    lineHeight: 15.5,
  },
  gridCategoryLabel: {
    fontSize: 10.5,
    fontWeight: "500",
  },
  progressRow: {
    alignItems: "center",
    gap: 5,
    paddingTop: 2,
  },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  progressValueText: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  listStack: {
    gap: 10,
  },
  listCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 12,
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  listIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  listMiddleCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  listTopMetaRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  listSubjectTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
  },
  listProgressValue: {
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  listCategoryMeta: {
    fontSize: 12,
    fontWeight: "500",
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 13,
    fontWeight: "500",
    textAlign: "center",
    lineHeight: 19,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    padding: 14,
  },
  modalSheetOuter: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  modalSheetCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  modalHeaderRow: {
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  modalHeaderLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 10,
  },
  modalIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  modalSubjectName: {
    fontSize: 17,
    fontWeight: "700",
  },
  modalSubMetaRow: {
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  modalSubjectCat: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  codeBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  codeBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSummaryBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  modalInfoRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  modalInfoLabel: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  modalInfoValue: {
    fontSize: 12.5,
    fontWeight: "700",
    maxWidth: "60%",
  },
  modalProgressPercent: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  modalProgressTrack: {
    width: "100%",
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
  },
  statsPillsRow: {
    gap: 8,
    paddingTop: 2,
    flexWrap: "wrap",
  },
  miniStatChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  miniStatText: {
    fontSize: 11,
    fontWeight: "700",
  },
  modalActionsRow: {
    gap: 8,
  },
  modalOutlineBtn: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalOutlineText: {
    fontSize: 13,
    fontWeight: "700",
  },
  modalPrimaryBtnWrap: {
    flex: 1,
  },
  modalPrimaryBtn: {
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalPrimaryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});
