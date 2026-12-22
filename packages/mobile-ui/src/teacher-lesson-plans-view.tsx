import React, { useMemo, useState } from "react";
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
import Svg, { Path, Rect } from "react-native-svg";
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Edit3,
  Filter,
  FlaskConical,
  FolderOpen,
  Hourglass,
  PlayCircle,
  Plus,
  Save,
  Search,
  Send,
  Target,
  Trash2,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  SPACING,
  type ResolvedThemeMode,
  type TeacherLessonPlanItem,
  type TeacherLessonPlanStatus,
  type TeacherLessonPlanTemplateItem,
  type TeacherLessonPlanTimelineStep,
} from "@scholonix/mobile-shared";

export type TeacherLessonPlanTab = "plans" | "create" | "templates" | "reports";

export interface TeacherLessonPlanSavePayload {
  id?: string | null;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  chapter: string;
  topicTitle: string;
  plannedDate: string;
  periodsCount: number;
  teachingMethod: string;
  objectives: string[];
  resources: string | null;
  timeline: TeacherLessonPlanTimelineStep[];
  status: TeacherLessonPlanStatus;
  templateKey?: string | null;
}

const PAGE_SIZE = 6;
const TEACHING_METHODS = [
  "Interactive Lecture & Guided Practice",
  "5E Inquiry",
  "Lab / Hands-on Activity",
  "Problem Solving Workshop",
  "Flipped Classroom",
];

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function dateBadgeParts(iso: string): { day: string; month: string; year: string } {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    return { day: "--", month: "---", year: "" };
  }
  return {
    day: String(d.getUTCDate()).padStart(2, "0"),
    month: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
    year: String(d.getUTCFullYear()),
  };
}

export function LessonPlanHeroIllustration() {
  return (
    <Svg width={90} height={72} viewBox="0 0 102 82" fill="none">
      <Rect x={12} y={54} width={32} height={8} rx={2.5} fill="#C4B5FD" />
      <Rect x={15} y={45} width={28} height={8} rx={2.5} fill="#A78BFA" />
      <Rect x={38} y={12} width={46} height={58} rx={8} fill="#FFFFFF" fillOpacity={0.96} />
      <Rect x={52} y={7} width={18} height={8} rx={3} fill="#FBBF24" />
      <Path
        d="M46 26L49 29L54 24"
        stroke="#10B981"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x={58} y={25} width={18} height={3} rx={1.5} fill="#CBD5E1" />
      <Path
        d="M46 37L49 40L54 35"
        stroke="#10B981"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x={58} y={36} width={16} height={3} rx={1.5} fill="#CBD5E1" />
      <Path
        d="M46 48L49 51L54 46"
        stroke="#10B981"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Rect x={58} y={47} width={14} height={3} rx={1.5} fill="#CBD5E1" />
      <Path
        d="M74 52L90 32L95 36L79 56L72 58L74 52Z"
        fill="#7C3AED"
        stroke="#EDE9FE"
        strokeWidth={1.5}
      />
    </Svg>
  );
}

function PickerSheet({
  visible,
  title,
  mode,
  options,
  selectedValue,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  mode: ResolvedThemeMode;
  options: Array<{ value: string; label: string }>;
  selectedValue: string;
  onSelect: (v: string) => void;
  onClose: () => void;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <Pressable
          style={[
            styles.pickerSheet,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
          onPress={(e) => e.stopPropagation?.()}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>{title}</Text>
            <Pressable onPress={onClose} style={webNoOutline}>
              <X size={20} color={tokens.textMuted} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 8 }}>
            {options.map((opt) => {
              const active = opt.value === selectedValue;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  style={[
                    styles.pickerOption,
                    webNoOutline,
                    {
                      backgroundColor: active ? tokens.lavenderBg : tokens.surfaceCard,
                      borderColor: active ? tokens.primary : tokens.surfaceBorder,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: active ? "800" : "600",
                      color: active ? tokens.primary : tokens.textPrimary,
                    }}
                  >
                    {opt.label}
                  </Text>
                  {active ? <CheckCircle2 size={16} color={tokens.primary} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function TeacherLessonPlansView({
  mode,
  plans,
  templates,
  classSectionOptions,
  subjectOptions,
  academicYearDefault,
  tabLabels,
  onSavePlan,
  onUpdateStatus,
  onDeletePlan,
  onOpenStudyMaterial,
  saving,
}: {
  mode: ResolvedThemeMode;
  plans: TeacherLessonPlanItem[];
  templates: TeacherLessonPlanTemplateItem[];
  classSectionOptions: Array<{ className: string; sectionName: string }>;
  subjectOptions: string[];
  academicYearDefault: string;
  tabLabels?: Partial<Record<TeacherLessonPlanTab, string>>;
  onSavePlan: (payload: TeacherLessonPlanSavePayload) => Promise<void>;
  onUpdateStatus: (planId: string, status: TeacherLessonPlanStatus) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
  onOpenStudyMaterial: () => void;
  saving: boolean;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [activeTab, setActiveTab] = useState<TeacherLessonPlanTab>("plans");
  const [filterSession, setFilterSession] = useState("ALL");
  const [filterClass, setFilterClass] = useState("ALL");
  const [filterSubject, setFilterSubject] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | TeacherLessonPlanStatus>("ALL");
  const [statusBarOpen, setStatusBarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pickerOpen, setPickerOpen] = useState<
    null | "session" | "class" | "subject" | "formClass" | "formSubject" | "formMethod"
  >(null);

  // Details Modal
  const [selectedPlan, setSelectedPlan] = useState<TeacherLessonPlanItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Create / Edit Form state
  const defaultCls = classSectionOptions[0] ?? { className: "Class IX", sectionName: "A" };
  const defaultSubj = subjectOptions[0] ?? "Mathematics";
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formClassKey, setFormClassKey] = useState(`${defaultCls.className}::${defaultCls.sectionName}`);
  const [formSubject, setFormSubject] = useState(defaultSubj);
  const [formChapter, setFormChapter] = useState("");
  const [formTopic, setFormTopic] = useState("");
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formPeriods, setFormPeriods] = useState("2");
  const [formMethod, setFormMethod] = useState(TEACHING_METHODS[0]!);
  const [formObjectives, setFormObjectives] = useState("");
  const [formResources, setFormResources] = useState("");
  const [formTemplateKey, setFormTemplateKey] = useState<string | null>(null);
  const [formTimeline, setFormTimeline] = useState<TeacherLessonPlanTimelineStep[]>([
    { label: "Warm-up & Recap", durationMins: 15 },
    { label: "Core Concept Delivery", durationMins: 35 },
    { label: "Guided Practice", durationMins: 25 },
    { label: "Exit Ticket & Homework", durationMins: 15 },
  ]);
  const [formError, setFormError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    const cls = classSectionOptions[0] ?? { className: "Class IX", sectionName: "A" };
    setFormClassKey(`${cls.className}::${cls.sectionName}`);
    setFormSubject(subjectOptions[0] ?? "Mathematics");
    setFormChapter("");
    setFormTopic("");
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormPeriods("2");
    setFormMethod(TEACHING_METHODS[0]!);
    setFormObjectives("");
    setFormResources("");
    setFormTemplateKey(null);
    setFormTimeline([
      { label: "Warm-up & Recap", durationMins: 15 },
      { label: "Core Concept Delivery", durationMins: 35 },
      { label: "Guided Practice", durationMins: 25 },
      { label: "Exit Ticket & Homework", durationMins: 15 },
    ]);
    setFormError(null);
  };

  const loadPlanIntoForm = (plan: TeacherLessonPlanItem) => {
    setEditingId(plan.id);
    setFormClassKey(`${plan.className}::${plan.sectionName}`);
    setFormSubject(plan.subjectName);
    setFormChapter(plan.chapter);
    setFormTopic(plan.topicTitle);
    setFormDate(plan.plannedDate);
    setFormPeriods(String(plan.periodsCount));
    setFormMethod(plan.teachingMethod);
    setFormObjectives(plan.objectives.join("\n"));
    setFormResources(plan.resources ?? "");
    setFormTemplateKey(plan.templateKey ?? null);
    setFormTimeline(
      plan.timeline.length > 0
        ? plan.timeline.map((t) => ({ ...t }))
        : [{ label: "Core Lesson", durationMins: 45 }],
    );
    setFormError(null);
    setSelectedPlan(null);
    setActiveTab("create");
  };

  const applyTemplateToForm = (tpl: TeacherLessonPlanTemplateItem) => {
    resetForm();
    setFormPeriods(String(tpl.defaultPeriods));
    setFormMethod(tpl.teachingMethod);
    setFormObjectives(tpl.objectivesStarter.join("\n"));
    setFormTimeline(tpl.timeline.map((t) => ({ ...t })));
    setFormTemplateKey(tpl.key);
    setActiveTab("create");
  };

  const submitForm = async (status: TeacherLessonPlanStatus) => {
    if (formChapter.trim().length < 2) {
      setFormError("Enter a chapter or unit name.");
      return;
    }
    if (formTopic.trim().length < 2) {
      setFormError("Enter a lesson topic title.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(formDate.trim())) {
      setFormError("Planned date must be YYYY-MM-DD.");
      return;
    }
    setFormError(null);
    const [cls, sec] = formClassKey.includes("::")
      ? formClassKey.split("::")
      : [defaultCls.className, defaultCls.sectionName];
    await onSavePlan({
      id: editingId,
      academicYear: academicYearDefault || "2026-2027",
      className: cls || defaultCls.className,
      sectionName: sec || defaultCls.sectionName,
      subjectName: formSubject || defaultSubj,
      chapter: formChapter.trim(),
      topicTitle: formTopic.trim(),
      plannedDate: formDate.trim(),
      periodsCount: Math.max(1, Math.min(10, Number(formPeriods) || 1)),
      teachingMethod: formMethod,
      objectives: formObjectives
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean),
      resources: formResources.trim() || null,
      timeline: formTimeline.filter((t) => t.label.trim().length > 0),
      status,
      templateKey: formTemplateKey,
    });
    resetForm();
    setActiveTab("plans");
  };

  // Summary Metrics
  const counts = useMemo(() => {
    const completed = plans.filter((p) => p.status === "COMPLETED").length;
    const inProgress = plans.filter((p) => p.status === "IN_PROGRESS").length;
    const pending = plans.filter((p) => p.status === "PENDING" || p.status === "DRAFT").length;
    const totalPeriods = plans.reduce((acc, p) => acc + p.periodsCount, 0);
    const taughtPeriods = plans
      .filter((p) => p.status === "COMPLETED")
      .reduce((acc, p) => acc + p.periodsCount, 0);
    const coveragePct = plans.length > 0 ? Math.round((completed / plans.length) * 100) : 0;
    return { total: plans.length, completed, inProgress, pending, totalPeriods, taughtPeriods, coveragePct };
  }, [plans]);

  const subjectProgress = useMemo(() => {
    const buckets = new Map<
      string,
      { key: string; label: string; total: number; completed: number; latestChapter: string }
    >();
    for (const p of plans) {
      const key = `${p.subjectName}::${p.className}::${p.sectionName}`;
      const existing = buckets.get(key) ?? {
        key,
        label: `${p.subjectName} · ${p.className} – ${p.sectionName}`,
        total: 0,
        completed: 0,
        latestChapter: p.chapter,
      };
      existing.total += 1;
      if (p.status === "COMPLETED") existing.completed += 1;
      existing.latestChapter = p.chapter;
      buckets.set(key, existing);
    }
    return Array.from(buckets.values()).map((b) => ({
      ...b,
      pct: b.total > 0 ? Math.round((b.completed / b.total) * 100) : 0,
    }));
  }, [plans]);

  const sessionOptions = useMemo(() => {
    const s = new Set<string>();
    if (academicYearDefault) s.add(academicYearDefault);
    for (const p of plans) if (p.academicYear) s.add(p.academicYear);
    return Array.from(s).sort().reverse();
  }, [academicYearDefault, plans]);

  const classOptions = useMemo(() => {
    const s = new Set<string>();
    for (const cs of classSectionOptions) s.add(cs.className);
    for (const p of plans) s.add(p.className);
    return Array.from(s).sort();
  }, [classSectionOptions, plans]);

  const allSubjects = useMemo(() => {
    const s = new Set<string>(subjectOptions);
    for (const p of plans) s.add(p.subjectName);
    return Array.from(s).sort();
  }, [plans, subjectOptions]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plans.filter((p) => {
      if (filterSession !== "ALL" && p.academicYear !== filterSession) return false;
      if (filterClass !== "ALL" && p.className !== filterClass) return false;
      if (filterSubject !== "ALL" && p.subjectName !== filterSubject) return false;
      if (filterStatus !== "ALL" && p.status !== filterStatus) return false;
      if (
        q &&
        !p.topicTitle.toLowerCase().includes(q) &&
        !p.chapter.toLowerCase().includes(q) &&
        !p.subjectName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [filterClass, filterSession, filterStatus, filterSubject, plans, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredPlans.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedPlans = filteredPlans.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const statusMeta = (status: TeacherLessonPlanStatus) => {
    if (status === "COMPLETED") {
      return {
        bg: tokens.successTintBg,
        fg: tokens.successTintText,
        label: "Completed",
        Icon: CheckCircle2,
      };
    }
    if (status === "IN_PROGRESS") {
      return {
        bg: tokens.blueTintBg,
        fg: tokens.blueTintText,
        label: "In Progress",
        Icon: PlayCircle,
      };
    }
    if (status === "DRAFT") {
      return {
        bg: tokens.surfaceCard,
        fg: tokens.textMuted,
        label: "Draft",
        Icon: Edit3,
      };
    }
    return {
      bg: tokens.warningTintBg,
      fg: tokens.warningTintText,
      label: "Pending",
      Icon: Clock,
    };
  };

  const tabs: Array<{ key: TeacherLessonPlanTab; label: string }> = [
    { key: "plans", label: tabLabels?.plans ?? "Lesson Plans" },
    { key: "create", label: tabLabels?.create ?? "Create Plan" },
    { key: "templates", label: tabLabels?.templates ?? "Templates" },
    { key: "reports", label: tabLabels?.reports ?? "Reports" },
  ];

  return (
    <View style={{ gap: 12 }}>
      {/* 4 Summary KPI Cards (on Lesson Plans tab) */}
      {activeTab === "plans" ? (
        <View style={styles.metricGrid4}>
          {[
            { label: "Total Plans", value: counts.total, bg: tokens.lavenderBg, fg: tokens.primary, Icon: ClipboardList },
            { label: "Completed", value: counts.completed, bg: tokens.successTintBg, fg: tokens.successTintText, Icon: CheckCircle2 },
            { label: "In Progress", value: counts.inProgress, bg: tokens.blueTintBg, fg: tokens.blueTintText, Icon: Clock },
            { label: "Pending", value: counts.pending, bg: tokens.pinkTintBg, fg: tokens.pinkTintText, Icon: Hourglass },
          ].map((item) => {
            const IconComp = item.Icon;
            return (
              <View
                key={item.label}
                style={[
                  styles.metricCard4,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={styles.metricCardTop}>
                  <View style={[styles.metricIconBox, { backgroundColor: item.bg }]}>
                    <IconComp size={13} color={item.fg} />
                  </View>
                  <Text style={[styles.metricVal4, { color: tokens.textPrimary }]}>
                    {item.value}
                  </Text>
                </View>
                <Text style={[styles.metricLbl4, { color: tokens.textMuted }]} numberOfLines={1}>
                  {item.label}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {/* 4 Navigation Pill Tabs */}
      <View
        accessibilityRole="tablist"
        style={[
          styles.tabBarWrap,
          { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ flexDirection: "row", alignItems: "center", gap: 4 }}
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            if (active) {
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  style={webNoOutline}
                >
                  <LinearGradient
                    colors={[tokens.primary, tokens.deepPurple]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.tabPillActive}
                  >
                    <Text style={styles.tabTextActive}>{tab.label}</Text>
                  </LinearGradient>
                </Pressable>
              );
            }
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tabPill, webNoOutline]}
              >
                <Text style={[styles.tabText, { color: tokens.textPrimary }]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* TAB 1: Lesson Plans */}
      {activeTab === "plans" ? (
        <View style={{ gap: 10 }}>
          <View style={styles.filterGrid3}>
            <Pressable
              onPress={() => setPickerOpen("session")}
              style={[
                styles.filterCard,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Session</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {filterSession === "ALL" ? "All Sessions" : filterSession}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setPickerOpen("class")}
              style={[
                styles.filterCard,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Class</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {filterClass === "ALL" ? "All Classes" : filterClass}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setPickerOpen("subject")}
              style={[
                styles.filterCard,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Subject</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {filterSubject === "ALL" ? "All Subjects" : filterSubject}
              </Text>
            </Pressable>
          </View>

          <View style={styles.searchRow}>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Search size={17} color={tokens.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={(v) => {
                  setSearchQuery(v);
                  setCurrentPage(1);
                }}
                placeholder="Search topic or chapter..."
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
            </View>
            <Pressable
              onPress={() => setStatusBarOpen((o) => !o)}
              style={webNoOutline}
              accessibilityLabel="Toggle status filters"
            >
              <LinearGradient
                colors={[tokens.primary, tokens.deepPurple]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.filterBtn}
              >
                <Filter size={17} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>
          </View>

          {statusBarOpen ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {(
                [
                  { key: "ALL", label: "All" },
                  { key: "COMPLETED", label: "Completed" },
                  { key: "IN_PROGRESS", label: "In Progress" },
                  { key: "PENDING", label: "Pending" },
                  { key: "DRAFT", label: "Draft" },
                ] as const
              ).map((chip) => {
                const active = filterStatus === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    onPress={() => {
                      setFilterStatus(chip.key);
                      setCurrentPage(1);
                    }}
                    style={[
                      styles.statusChip,
                      webNoOutline,
                      {
                        backgroundColor: active ? tokens.deepPurple : tokens.surfaceElevated,
                        borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: active ? "#FFFFFF" : tokens.textPrimary,
                      }}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {pagedPlans.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <ClipboardList size={28} color={tokens.primary} />
              <Text style={{ fontSize: 14.5, fontWeight: "800", color: tokens.textPrimary }}>
                No Lesson Plans Found
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                Create your first lesson plan or start from a template.
              </Text>
              <Pressable onPress={() => setActiveTab("create")} style={webNoOutline}>
                <LinearGradient
                  colors={[tokens.primary, tokens.deepPurple]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.smallGradBtn}
                >
                  <Plus size={14} color="#FFFFFF" />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                    Create Plan
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 9 }}>
              {pagedPlans.map((plan) => {
                const dp = dateBadgeParts(plan.plannedDate);
                const st = statusMeta(plan.status);
                const StIcon = st.Icon;
                return (
                  <Pressable
                    key={plan.id}
                    onPress={() => {
                      setConfirmDelete(false);
                      setSelectedPlan(plan);
                    }}
                    style={[
                      styles.planCard,
                      webNoOutline,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={[styles.dateBadge, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={{ fontSize: 16, fontWeight: "800", color: tokens.primary }}>
                        {dp.day}
                      </Text>
                      <Text style={{ fontSize: 10.5, fontWeight: "700", color: tokens.textPrimary }}>
                        {dp.month}
                      </Text>
                      <Text style={{ fontSize: 9.5, fontWeight: "600", color: tokens.textMuted }}>
                        {dp.year}
                      </Text>
                    </View>

                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text
                        style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}
                        numberOfLines={1}
                      >
                        {plan.topicTitle}
                      </Text>
                      <Text
                        style={{ fontSize: 11.5, color: tokens.textMuted }}
                        numberOfLines={1}
                      >
                        Chapter: {plan.chapter} · {plan.className} – {plan.sectionName}
                      </Text>
                      <View style={styles.planMetaRow}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                          <BookOpen size={13} color={tokens.primary} />
                          <Text style={{ fontSize: 11.5, color: tokens.textMuted, fontWeight: "600" }}>
                            {plan.periodsCount} {plan.periodsCount === 1 ? "Period" : "Periods"}
                          </Text>
                        </View>
                        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                          <StIcon size={12} color={st.fg} />
                          <Text style={{ fontSize: 11, fontWeight: "700", color: st.fg }}>
                            {st.label}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <ChevronRight size={17} color={tokens.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          )}

          {filteredPlans.length > 0 ? (
            <View style={styles.paginationRow}>
              <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                Showing {(safePage - 1) * PAGE_SIZE + 1} –{" "}
                {Math.min(safePage * PAGE_SIZE, filteredPlans.length)} of {filteredPlans.length}{" "}
                plans
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Pressable
                  disabled={safePage <= 1}
                  onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  style={[
                    styles.pageBtn,
                    webNoOutline,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.surfaceBorder,
                      opacity: safePage <= 1 ? 0.45 : 1,
                    },
                  ]}
                >
                  <ChevronLeft size={14} color={tokens.textPrimary} />
                </Pressable>
                {Array.from({ length: totalPages }, (_, i) => i + 1).slice(0, 5).map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setCurrentPage(p)}
                    style={[
                      styles.pageBtn,
                      webNoOutline,
                      {
                        backgroundColor: p === safePage ? tokens.deepPurple : tokens.surfaceElevated,
                        borderColor: p === safePage ? tokens.deepPurple : tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: p === safePage ? "#FFFFFF" : tokens.textPrimary,
                      }}
                    >
                      {p}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  disabled={safePage >= totalPages}
                  onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  style={[
                    styles.pageBtn,
                    webNoOutline,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.surfaceBorder,
                      opacity: safePage >= totalPages ? 0.45 : 1,
                    },
                  ]}
                >
                  <ChevronRight size={14} color={tokens.textPrimary} />
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* TAB 2: Create / Edit Plan */}
      {activeTab === "create" ? (
        <View style={{ gap: 12 }}>
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {editingId ? "Edit Lesson Plan" : "Plan Details"}
              </Text>
              {editingId ? (
                <Pressable onPress={resetForm} style={webNoOutline}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                    Cancel Edit
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filterGrid2}>
              <Pressable
                onPress={() => setPickerOpen("formClass")}
                style={[
                  styles.formSelectBox,
                  webNoOutline,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                  Class & Section
                </Text>
                <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {formClassKey.replace("::", " – ")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPickerOpen("formSubject")}
                style={[
                  styles.formSelectBox,
                  webNoOutline,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Subject</Text>
                <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {formSubject}
                </Text>
              </Pressable>
            </View>

            <View style={{ gap: 4 }}>
              <Text style={[styles.inputLabel, { color: tokens.textMuted }]}>Chapter / Unit</Text>
              <TextInput
                value={formChapter}
                onChangeText={setFormChapter}
                placeholder="e.g. Trigonometry"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.inputBox,
                  webNoOutline,
                  {
                    backgroundColor: tokens.surfaceCard,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={{ gap: 4 }}>
              <Text style={[styles.inputLabel, { color: tokens.textMuted }]}>
                Lesson Topic Title
              </Text>
              <TextInput
                value={formTopic}
                onChangeText={setFormTopic}
                placeholder="e.g. Trigonometric Identities & Proofs"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.inputBox,
                  webNoOutline,
                  {
                    backgroundColor: tokens.surfaceCard,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={styles.filterGrid2}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.inputLabel, { color: tokens.textMuted }]}>
                  Planned Date (YYYY-MM-DD)
                </Text>
                <TextInput
                  value={formDate}
                  onChangeText={setFormDate}
                  placeholder="2027-01-29"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.inputBox,
                    webNoOutline,
                    {
                      backgroundColor: tokens.surfaceCard,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
              </View>
              <View style={{ width: 112, gap: 4 }}>
                <Text style={[styles.inputLabel, { color: tokens.textMuted }]}>Periods</Text>
                <TextInput
                  value={formPeriods}
                  onChangeText={setFormPeriods}
                  keyboardType="number-pad"
                  placeholder="2"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.inputBox,
                    webNoOutline,
                    {
                      backgroundColor: tokens.surfaceCard,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
              </View>
            </View>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              Objectives & Delivery
            </Text>

            <Pressable
              onPress={() => setPickerOpen("formMethod")}
              style={[
                styles.formSelectBox,
                webNoOutline,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Teaching Method</Text>
              <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                {formMethod}
              </Text>
            </Pressable>

            <View style={{ gap: 4 }}>
              <Text style={[styles.inputLabel, { color: tokens.textMuted }]}>
                Learning Objectives (one per line)
              </Text>
              <TextInput
                value={formObjectives}
                onChangeText={setFormObjectives}
                placeholder="Identify hypotenuse, opposite, and adjacent sides..."
                placeholderTextColor={tokens.textMuted}
                multiline
                style={[
                  styles.inputBox,
                  webNoOutline,
                  {
                    minHeight: 78,
                    textAlignVertical: "top",
                    backgroundColor: tokens.surfaceCard,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={{ gap: 4 }}>
              <Text style={[styles.inputLabel, { color: tokens.textMuted }]}>
                Teaching Aids / Resources
              </Text>
              <TextInput
                value={formResources}
                onChangeText={setFormResources}
                placeholder="Geometry kit, Smartboard slides, Practice worksheet"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.inputBox,
                  webNoOutline,
                  {
                    backgroundColor: tokens.surfaceCard,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={{ gap: 6 }}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.inputLabel, { color: tokens.textMuted }]}>
                  Classroom Timeline
                </Text>
                <Pressable
                  onPress={() =>
                    setFormTimeline((prev) => [...prev, { label: "", durationMins: 15 }])
                  }
                  style={webNoOutline}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                    + Add Step
                  </Text>
                </Pressable>
              </View>
              {formTimeline.map((step, idx) => (
                <View key={idx} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                  <TextInput
                    value={step.label}
                    onChangeText={(txt) =>
                      setFormTimeline((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, label: txt } : row)),
                      )
                    }
                    placeholder="Activity step"
                    placeholderTextColor={tokens.textMuted}
                    style={[
                      styles.inputBox,
                      webNoOutline,
                      {
                        flex: 1,
                        backgroundColor: tokens.surfaceCard,
                        borderColor: tokens.surfaceBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                  <TextInput
                    value={String(step.durationMins)}
                    onChangeText={(txt) =>
                      setFormTimeline((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, durationMins: Number(txt) || 5 } : row,
                        ),
                      )
                    }
                    keyboardType="number-pad"
                    style={[
                      styles.inputBox,
                      webNoOutline,
                      {
                        width: 58,
                        textAlign: "center",
                        backgroundColor: tokens.surfaceCard,
                        borderColor: tokens.surfaceBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                  {formTimeline.length > 1 ? (
                    <Pressable
                      onPress={() =>
                        setFormTimeline((prev) => prev.filter((_, i) => i !== idx))
                      }
                      style={webNoOutline}
                    >
                      <X size={16} color={tokens.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          </View>

          {formError ? (
            <View style={[styles.errorBanner, { backgroundColor: tokens.pinkTintBg }]}>
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.pinkTintText }}>
                {formError}
              </Text>
            </View>
          ) : null}

          <View style={styles.filterGrid2}>
            <Pressable
              disabled={saving}
              onPress={() => void submitForm("DRAFT")}
              style={[
                styles.actionOutlineBtn,
                webNoOutline,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Save size={16} color={tokens.primary} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                Save Draft
              </Text>
            </Pressable>
            <Pressable
              disabled={saving}
              onPress={() => void submitForm("PENDING")}
              style={[{ flex: 1 }, webNoOutline]}
            >
              <LinearGradient
                colors={[tokens.primary, tokens.deepPurple]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.actionGradBtn, { opacity: saving ? 0.65 : 1 }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Send size={15} color="#FFFFFF" />
                    <Text style={styles.actionGradText}>
                      {editingId ? "Update Plan" : "Publish Plan"}
                    </Text>
                  </>
                )}
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* TAB 3: Templates */}
      {activeTab === "templates" ? (
        <View style={{ gap: 10 }}>
          {templates.map((tpl) => {
            const palette =
              tpl.tone === "green"
                ? { bg: tokens.successTintBg, fg: tokens.successTintText, Icon: Calculator }
                : tpl.tone === "amber"
                  ? { bg: tokens.warningTintBg, fg: tokens.warningTintText, Icon: FlaskConical }
                  : { bg: tokens.lavenderBg, fg: tokens.primary, Icon: Brain };
            const IconComp = palette.Icon;
            return (
              <View
                key={tpl.key}
                style={[
                  styles.card,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={styles.sectionHeaderRow}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                    <View style={[styles.tplIconBox, { backgroundColor: palette.bg }]}>
                      <IconComp size={20} color={palette.fg} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {tpl.title}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: tokens.textMuted }} numberOfLines={1}>
                        {tpl.subtitle}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: tokens.blueTintBg }]}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.blueTintText }}>
                      {tpl.defaultPeriods} {tpl.defaultPeriods === 1 ? "Period" : "Periods"}
                    </Text>
                  </View>
                </View>
                <Text style={{ fontSize: 12.5, color: tokens.textPrimary, lineHeight: 18 }}>
                  {tpl.description}
                </Text>
                <View style={{ alignItems: "flex-end" }}>
                  <Pressable onPress={() => applyTemplateToForm(tpl)} style={webNoOutline}>
                    <LinearGradient
                      colors={[tokens.primary, tokens.deepPurple]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.smallGradBtn}
                    >
                      <Plus size={14} color="#FFFFFF" />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                        Use Template
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {/* TAB 4: Reports */}
      {activeTab === "reports" ? (
        <View style={{ gap: 12 }}>
          <View style={styles.metricGrid3}>
            <View
              style={[
                styles.kpiTile,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.kpiVal, { color: tokens.primary }]}>{counts.coveragePct}%</Text>
              <Text style={[styles.kpiLbl, { color: tokens.textMuted }]}>Syllabus Covered</Text>
            </View>
            <View
              style={[
                styles.kpiTile,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.kpiVal, { color: tokens.successTintText }]}>
                {counts.completed}/{counts.total}
              </Text>
              <Text style={[styles.kpiLbl, { color: tokens.textMuted }]}>Plans Completed</Text>
            </View>
            <View
              style={[
                styles.kpiTile,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.kpiVal, { color: tokens.blueTintText }]}>
                {counts.taughtPeriods}/{counts.totalPeriods}
              </Text>
              <Text style={[styles.kpiLbl, { color: tokens.textMuted }]}>Periods Taught</Text>
            </View>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder, gap: 14 },
            ]}
          >
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              Subject-Wise Progress
            </Text>
            {subjectProgress.length === 0 ? (
              <Text style={{ fontSize: 12.5, color: tokens.textMuted }}>
                No lesson plans yet. Create lesson plans to track syllabus progress.
              </Text>
            ) : (
              subjectProgress.map((sp, idx) => {
                const isEven = idx % 2 === 0;
                const widthPct = `${Math.max(4, Math.min(100, sp.pct))}%` as const;
                return (
                  <View
                    key={sp.key}
                    style={{
                      gap: 5,
                      paddingTop: idx === 0 ? 0 : 12,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: tokens.surfaceBorder,
                    }}
                  >
                    <View style={styles.sectionHeaderRow}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                        {sp.label}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "800",
                          color: isEven ? tokens.successTintText : tokens.blueTintText,
                        }}
                      >
                        {sp.pct}%
                      </Text>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: tokens.lavenderBg }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: isEven ? tokens.primary : tokens.electricBlue,
                            width: widthPct,
                          },
                        ]}
                      />
                    </View>
                    <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                      {sp.completed} of {sp.total} plans completed · Unit: {sp.latestChapter}
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        </View>
      ) : null}

      {/* Lesson Plan Details Modal */}
      <Modal
        visible={Boolean(selectedPlan)}
        animationType="slide"
        onRequestClose={() => setSelectedPlan(null)}
      >
        {selectedPlan ? (
          <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
            <LinearGradient
              colors={[tokens.deepPurple, tokens.primary, tokens.electricBlue]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.detailHeader}
            >
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <Pressable
                    onPress={() => setSelectedPlan(null)}
                    style={[styles.headerBackBtn, webNoOutline]}
                  >
                    <ArrowLeft size={18} color="#FFFFFF" />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailHeaderTitle}>Lesson Plan Details</Text>
                    <Text style={styles.detailHeaderSub} numberOfLines={1}>
                      {selectedPlan.className} – {selectedPlan.sectionName} ·{" "}
                      {selectedPlan.subjectName}
                    </Text>
                  </View>
                </View>
                <View style={styles.headerBadgePill}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                    {dateBadgeParts(selectedPlan.plannedDate).day}{" "}
                    {dateBadgeParts(selectedPlan.plannedDate).month}
                  </Text>
                </View>
              </View>
            </LinearGradient>

            <ScrollView
              contentContainerStyle={{ padding: SPACING.md, gap: 12, paddingBottom: 36 }}
              style={{ marginTop: -22 }}
            >
              {(() => {
                const st = statusMeta(selectedPlan.status);
                const StIcon = st.Icon;
                return (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={styles.sectionHeaderRow}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                        <View style={[styles.tplIconBox, { backgroundColor: tokens.lavenderBg }]}>
                          <BookOpen size={22} color={tokens.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                            {selectedPlan.topicTitle}
                          </Text>
                          <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                            {selectedPlan.plannedDate} · {selectedPlan.periodsCount}{" "}
                            {selectedPlan.periodsCount === 1 ? "Period" : "Periods"}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                        <StIcon size={12} color={st.fg} />
                        <Text style={{ fontSize: 11, fontWeight: "700", color: st.fg }}>
                          {st.label}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.grid3Stats, { borderTopColor: tokens.surfaceBorder }]}>
                      <View style={styles.grid3Cell}>
                        <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                          Chapter
                        </Text>
                        <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                          {selectedPlan.chapter}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.grid3Cell,
                          { borderLeftWidth: 1, borderRightWidth: 1, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Class</Text>
                        <Text style={[styles.filterValue, { color: tokens.textPrimary }]}>
                          {selectedPlan.className} – {selectedPlan.sectionName}
                        </Text>
                      </View>
                      <View style={styles.grid3Cell}>
                        <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                          Method
                        </Text>
                        <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                          {selectedPlan.teachingMethod}
                        </Text>
                      </View>
                    </View>

                    {/* Quick Status Update Chips */}
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                      {(["DRAFT", "PENDING", "IN_PROGRESS", "COMPLETED"] as const).map((sKey) => {
                        const active = selectedPlan.status === sKey;
                        const label = statusMeta(sKey).label;
                        return (
                          <Pressable
                            key={sKey}
                            disabled={saving || active}
                            onPress={async () => {
                              await onUpdateStatus(selectedPlan.id, sKey);
                              setSelectedPlan({ ...selectedPlan, status: sKey });
                            }}
                            style={[
                              styles.statusChip,
                              webNoOutline,
                              {
                                backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard,
                                borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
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
                              {label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })()}

              {/* Learning Objectives */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.detailSectionHead, { borderBottomColor: tokens.surfaceBorder }]}>
                  <Target size={17} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Learning Objectives
                  </Text>
                </View>
                {selectedPlan.objectives.length === 0 ? (
                  <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                    No specific objectives listed yet.
                  </Text>
                ) : (
                  selectedPlan.objectives.map((obj, i) => (
                    <View
                      key={i}
                      style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}
                    >
                      <CheckCircle2 size={15} color={tokens.primary} style={{ marginTop: 2 }} />
                      <Text style={{ fontSize: 12.5, color: tokens.textPrimary, flex: 1, lineHeight: 18 }}>
                        {obj}
                      </Text>
                    </View>
                  ))
                )}
              </View>

              {/* Classroom Timeline */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={[styles.detailSectionHead, { borderBottomColor: tokens.surfaceBorder }]}>
                  <Clock size={17} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Classroom Timeline
                  </Text>
                </View>
                {selectedPlan.timeline.length === 0 ? (
                  <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                    No timeline steps configured.
                  </Text>
                ) : (
                  selectedPlan.timeline.map((step, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.kvRow,
                        {
                          borderBottomColor: tokens.surfaceBorder,
                          borderBottomWidth: idx === selectedPlan.timeline.length - 1 ? 0 : 1,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12.5, color: tokens.textMuted, flex: 1 }}>
                        {step.label}
                      </Text>
                      <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                        {step.durationMins} Mins
                      </Text>
                    </View>
                  ))
                )}
              </View>

              {selectedPlan.resources ? (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Teaching Aids / Resources
                  </Text>
                  <Text style={{ fontSize: 12.5, color: tokens.textSecondary }}>
                    {selectedPlan.resources}
                  </Text>
                </View>
              ) : null}

              {/* Actions */}
              <View style={styles.filterGrid2}>
                <Pressable
                  onPress={() => loadPlanIntoForm(selectedPlan)}
                  style={[{ flex: 1 }, webNoOutline]}
                >
                  <LinearGradient
                    colors={[tokens.primary, tokens.deepPurple]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.actionGradBtn}
                  >
                    <Edit3 size={15} color="#FFFFFF" />
                    <Text style={styles.actionGradText}>Edit Plan</Text>
                  </LinearGradient>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setSelectedPlan(null);
                    onOpenStudyMaterial();
                  }}
                  style={[
                    styles.actionOutlineBtn,
                    webNoOutline,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <FolderOpen size={15} color={tokens.primary} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                    Study Material
                  </Text>
                </Pressable>
              </View>

              {confirmDelete ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable
                    onPress={() => setConfirmDelete(false)}
                    style={[
                      styles.actionOutlineBtn,
                      webNoOutline,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                      Cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={saving}
                    onPress={async () => {
                      const id = selectedPlan.id;
                      setSelectedPlan(null);
                      setConfirmDelete(false);
                      await onDeletePlan(id);
                    }}
                    style={[
                      styles.actionOutlineBtn,
                      webNoOutline,
                      { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintBg },
                    ]}
                  >
                    <Trash2 size={14} color={tokens.pinkTintText} />
                    <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.pinkTintText }}>
                      Confirm Delete
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={() => setConfirmDelete(true)}
                  style={[
                    styles.deleteLinkBtn,
                    webNoOutline,
                    { backgroundColor: tokens.pinkTintBg },
                  ]}
                >
                  <Trash2 size={14} color={tokens.pinkTintText} />
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.pinkTintText }}>
                    Delete Lesson Plan
                  </Text>
                </Pressable>
              )}
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Pickers */}
      <PickerSheet
        visible={pickerOpen === "session"}
        title="Select Academic Session"
        mode={mode}
        selectedValue={filterSession}
        options={[
          { value: "ALL", label: "All Sessions" },
          ...sessionOptions.map((s) => ({ value: s, label: s })),
        ]}
        onSelect={(v) => {
          setFilterSession(v);
          setCurrentPage(1);
        }}
        onClose={() => setPickerOpen(null)}
      />
      <PickerSheet
        visible={pickerOpen === "class"}
        title="Select Class"
        mode={mode}
        selectedValue={filterClass}
        options={[
          { value: "ALL", label: "All Classes" },
          ...classOptions.map((c) => ({ value: c, label: c })),
        ]}
        onSelect={(v) => {
          setFilterClass(v);
          setCurrentPage(1);
        }}
        onClose={() => setPickerOpen(null)}
      />
      <PickerSheet
        visible={pickerOpen === "subject"}
        title="Select Subject"
        mode={mode}
        selectedValue={filterSubject}
        options={[
          { value: "ALL", label: "All Subjects" },
          ...allSubjects.map((s) => ({ value: s, label: s })),
        ]}
        onSelect={(v) => {
          setFilterSubject(v);
          setCurrentPage(1);
        }}
        onClose={() => setPickerOpen(null)}
      />
      <PickerSheet
        visible={pickerOpen === "formClass"}
        title="Select Class & Section"
        mode={mode}
        selectedValue={formClassKey}
        options={
          classSectionOptions.length > 0
            ? classSectionOptions.map((cs) => ({
                value: `${cs.className}::${cs.sectionName}`,
                label: `${cs.className} – Sec ${cs.sectionName}`,
              }))
            : [{ value: "Class IX::A", label: "Class IX – Sec A" }]
        }
        onSelect={setFormClassKey}
        onClose={() => setPickerOpen(null)}
      />
      <PickerSheet
        visible={pickerOpen === "formSubject"}
        title="Select Subject"
        mode={mode}
        selectedValue={formSubject}
        options={allSubjects.map((s) => ({ value: s, label: s }))}
        onSelect={setFormSubject}
        onClose={() => setPickerOpen(null)}
      />
      <PickerSheet
        visible={pickerOpen === "formMethod"}
        title="Select Teaching Method"
        mode={mode}
        selectedValue={formMethod}
        options={TEACHING_METHODS.map((m) => ({ value: m, label: m }))}
        onSelect={setFormMethod}
        onClose={() => setPickerOpen(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  metricGrid4: { flexDirection: "row", gap: 6 },
  metricCard4: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 9,
    gap: 5,
  },
  metricCardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  metricIconBox: { width: 24, height: 24, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  metricVal4: { fontSize: 16, fontWeight: "800" },
  metricLbl4: { fontSize: 10.5, fontWeight: "600" },
  metricGrid3: { flexDirection: "row", gap: 8 },
  kpiTile: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 3,
  },
  kpiVal: { fontSize: 20, fontWeight: "800" },
  kpiLbl: { fontSize: 11, fontWeight: "600", textAlign: "center" },
  tabBarWrap: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 3,
  },
  tabPillActive: { borderRadius: RADII.pill, paddingHorizontal: 13, paddingVertical: 8 },
  tabPill: { borderRadius: RADII.pill, paddingHorizontal: 13, paddingVertical: 8 },
  tabTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  tabText: { fontSize: 12, fontWeight: "600" },
  filterGrid3: { flexDirection: "row", gap: 6 },
  filterGrid2: { flexDirection: "row", gap: 8 },
  filterCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  formSelectBox: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 2,
  },
  filterLabel: { fontSize: 11, fontWeight: "600" },
  filterValue: { fontSize: 12.5, fontWeight: "700" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  filterBtn: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  statusChip: { borderRadius: RADII.pill, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  emptyBox: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  smallGradBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  planCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 10,
    shadowColor: "#4920B8",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 12,
    elevation: 2,
  },
  dateBadge: {
    width: 48,
    borderRadius: 12,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  planMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    marginTop: 4,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  paginationRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 4,
  },
  pageBtn: {
    minWidth: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#4920B8",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  inputLabel: { fontSize: 11.5, fontWeight: "600" },
  inputBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
  },
  errorBanner: { borderRadius: 12, padding: 10 },
  tplIconBox: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  progressTrack: { height: 8, width: "100%", borderRadius: 99, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 99 },
  actionGradBtn: {
    minHeight: 46,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
  },
  actionGradText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  actionOutlineBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  deleteLinkBtn: {
    minHeight: 42,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  detailHeader: {
    paddingTop: Platform.OS === "ios" ? 56 : 36,
    paddingBottom: 38,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  detailHeaderTitle: { fontSize: 19, fontWeight: "800", color: "#FFFFFF" },
  detailHeaderSub: { fontSize: 12, color: "rgba(255,255,255,0.9)" },
  headerBadgePill: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  grid3Stats: { flexDirection: "row", borderTopWidth: 1, paddingTop: 10, marginTop: 4 },
  grid3Cell: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4 },
  detailSectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  kvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.48)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 16, fontWeight: "800" },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
