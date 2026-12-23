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
import Svg, { Circle } from "react-native-svg";
import {
  BookOpen,
  Calculator,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Code2,
  FlaskConical,
  Globe2,
  Layers,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  SPACING,
  type ResolvedThemeMode,
  type TeacherSyllabusTopicStatus,
  type TeacherSyllabusUnitItem,
} from "@scholonix/mobile-shared";

export type TeacherSyllabusTab = "overview" | "subjects" | "progress" | "planning";

export interface TeacherSyllabusSaveUnitPayload {
  id?: string | null;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  subjectCode?: string | null;
  unitTitle: string;
  targetDate?: string | null;
  topics: Array<{ title: string; periods: number; status?: TeacherSyllabusTopicStatus }>;
}

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function nextTopicStatus(s: TeacherSyllabusTopicStatus): TeacherSyllabusTopicStatus {
  if (s === "PENDING") return "IN_PROGRESS";
  if (s === "IN_PROGRESS") return "COMPLETED";
  return "PENDING";
}

function monthLabelFromIso(iso?: string | null): string {
  if (!iso) return "Unscheduled";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

function subjectVisual(subjectName: string) {
  const s = (subjectName || "").toLowerCase();
  if (s.includes("math")) return { Icon: Calculator, tone: "blue" as const };
  if (s.includes("sci") || s.includes("phys") || s.includes("chem") || s.includes("bio")) {
    return { Icon: FlaskConical, tone: "amber" as const };
  }
  if (s.includes("soc") || s.includes("hist") || s.includes("geo")) {
    return { Icon: Globe2, tone: "green" as const };
  }
  if (s.includes("comp") || s.includes("cs") || s.includes("code")) {
    return { Icon: Code2, tone: "purple" as const };
  }
  return { Icon: BookOpen, tone: "purple" as const };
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
          <View style={styles.rowBetween}>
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

export function TeacherSyllabusView({
  mode,
  units,
  classSectionOptions,
  subjectOptions,
  academicYearDefault,
  teacherName,
  tabLabels,
  onSaveUnit,
  onUpdateTopicStatus,
  onUpdateUnitDates,
  onDeleteUnit,
  saving,
}: {
  mode: ResolvedThemeMode;
  units: TeacherSyllabusUnitItem[];
  classSectionOptions: Array<{ className: string; sectionName: string }>;
  subjectOptions: string[];
  academicYearDefault: string;
  teacherName: string;
  tabLabels?: Partial<Record<TeacherSyllabusTab, string>>;
  onSaveUnit: (payload: TeacherSyllabusSaveUnitPayload) => Promise<void>;
  onUpdateTopicStatus: (
    unitId: string,
    topicId: string,
    status: TeacherSyllabusTopicStatus,
  ) => Promise<void>;
  onUpdateUnitDates: (updates: Array<{ unitId: string; targetDate: string | null }>) => Promise<void>;
  onDeleteUnit: (unitId: string) => Promise<void>;
  saving: boolean;
}) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [activeTab, setActiveTab] = useState<TeacherSyllabusTab>("overview");
  const [filterYear, setFilterYear] = useState("ALL");
  const [filterClassSec, setFilterClassSec] = useState("ALL");
  const [subjectSearch, setSubjectSearch] = useState("");
  const [progressFilter, setProgressFilter] = useState<"ALL" | TeacherSyllabusTopicStatus>("ALL");
  const [pickerOpen, setPickerOpen] = useState<null | "year" | "classSec" | "addClassSec" | "addSubject">(null);

  // Modals
  const [detailSubject, setDetailSubject] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

  // Draft dates for Planning tab
  const [draftDates, setDraftDates] = useState<Record<string, string>>({});

  // Add Syllabus Unit form
  const defaultCls = classSectionOptions[0] ?? { className: "Class IX", sectionName: "A" };
  const [addClassKey, setAddClassKey] = useState(`${defaultCls.className}::${defaultCls.sectionName}`);
  const [addSubject, setAddSubject] = useState(subjectOptions[0] ?? "Mathematics");
  const [addUnitTitle, setAddUnitTitle] = useState("");
  const [addTargetDate, setAddTargetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [addTopics, setAddTopics] = useState<Array<{ title: string; periods: string }>>([
    { title: "", periods: "2" },
  ]);
  const [addError, setAddError] = useState<string | null>(null);

  const openAddModal = (presetSubject?: string) => {
    const cls =
      filterClassSec !== "ALL"
        ? filterClassSec
        : `${defaultCls.className}::${defaultCls.sectionName}`;
    setAddClassKey(cls);
    setAddSubject(presetSubject || subjectOptions[0] || "Mathematics");
    setAddUnitTitle("");
    setAddTargetDate(new Date().toISOString().slice(0, 10));
    setAddTopics([{ title: "", periods: "2" }]);
    setAddError(null);
    setAddModalOpen(true);
  };

  const handleSubmitUnit = async () => {
    if (addUnitTitle.trim().length < 2) {
      setAddError("Enter a unit title.");
      return;
    }
    const cleanTopics = addTopics
      .map((t) => ({ title: t.title.trim(), periods: Math.max(1, Number(t.periods) || 1) }))
      .filter((t) => t.title.length > 0);
    if (cleanTopics.length === 0) {
      setAddError("Add at least one topic.");
      return;
    }
    if (addTargetDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(addTargetDate.trim())) {
      setAddError("Target date must be YYYY-MM-DD.");
      return;
    }
    setAddError(null);
    const [cls, sec] = addClassKey.includes("::")
      ? addClassKey.split("::")
      : [defaultCls.className, defaultCls.sectionName];
    await onSaveUnit({
      academicYear: academicYearDefault || "2026-2027",
      className: cls || defaultCls.className,
      sectionName: sec || defaultCls.sectionName,
      subjectName: addSubject,
      unitTitle: addUnitTitle.trim(),
      targetDate: addTargetDate.trim() || null,
      topics: cleanTopics,
    });
    setAddModalOpen(false);
  };

  const yearOptions = useMemo(() => {
    const set = new Set<string>();
    if (academicYearDefault) set.add(academicYearDefault);
    for (const u of units) if (u.academicYear) set.add(u.academicYear);
    return Array.from(set).sort().reverse();
  }, [academicYearDefault, units]);

  const classSecOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const cs of classSectionOptions) {
      map.set(`${cs.className}::${cs.sectionName}`, `${cs.className} – ${cs.sectionName}`);
    }
    for (const u of units) {
      map.set(`${u.className}::${u.sectionName}`, `${u.className} – ${u.sectionName}`);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [classSectionOptions, units]);

  const allSubjects = useMemo(() => {
    const set = new Set<string>(subjectOptions);
    for (const u of units) set.add(u.subjectName);
    return Array.from(set).sort();
  }, [subjectOptions, units]);

  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      if (filterYear !== "ALL" && u.academicYear !== filterYear) return false;
      if (filterClassSec !== "ALL" && `${u.className}::${u.sectionName}` !== filterClassSec) {
        return false;
      }
      return true;
    });
  }, [filterClassSec, filterYear, units]);

  const allTopicsFlat = useMemo(() => {
    const list: Array<{
      unitId: string;
      unitTitle: string;
      subjectName: string;
      topicId: string;
      title: string;
      periods: number;
      status: TeacherSyllabusTopicStatus;
    }> = [];
    for (const u of filteredUnits) {
      for (const t of u.topics) {
        list.push({
          unitId: u.id,
          unitTitle: u.unitTitle,
          subjectName: u.subjectName,
          topicId: t.id,
          title: t.title,
          periods: t.periods,
          status: t.status,
        });
      }
    }
    return list;
  }, [filteredUnits]);

  const stats = useMemo(() => {
    const total = allTopicsFlat.length;
    if (total === 0) return { completedPct: 0, inProgressPct: 0, pendingPct: 0, total: 0 };
    const c = allTopicsFlat.filter((t) => t.status === "COMPLETED").length;
    const p = allTopicsFlat.filter((t) => t.status === "IN_PROGRESS").length;
    const pend = total - c - p;
    return {
      completedPct: Math.round((c / total) * 100),
      inProgressPct: Math.round((p / total) * 100),
      pendingPct: Math.round((pend / total) * 100),
      total,
    };
  }, [allTopicsFlat]);

  const subjectSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        subjectName: string;
        subjectCode: string | null;
        leadTeacher: string;
        unitCount: number;
        topicCount: number;
        completedCount: number;
      }
    >();
    for (const u of filteredUnits) {
      const existing = map.get(u.subjectName) ?? {
        subjectName: u.subjectName,
        subjectCode: u.subjectCode ?? null,
        leadTeacher: u.teacherName || teacherName,
        unitCount: 0,
        topicCount: 0,
        completedCount: 0,
      };
      existing.unitCount += 1;
      existing.topicCount += u.topics.length;
      existing.completedCount += u.topics.filter((t) => t.status === "COMPLETED").length;
      map.set(u.subjectName, existing);
    }
    return Array.from(map.values())
      .map((s) => ({
        ...s,
        pct: s.topicCount > 0 ? Math.round((s.completedCount / s.topicCount) * 100) : 0,
      }))
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  }, [filteredUnits, teacherName]);

  const filteredSubjectSummaries = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return subjectSummaries;
    return subjectSummaries.filter((s) => s.subjectName.toLowerCase().includes(q));
  }, [subjectSearch, subjectSummaries]);

  const trackedTopics = useMemo(
    () =>
      allTopicsFlat.filter((t) =>
        progressFilter === "ALL" ? true : t.status === progressFilter,
      ),
    [allTopicsFlat, progressFilter],
  );

  const detailUnits = useMemo(
    () =>
      detailSubject
        ? filteredUnits.filter(
            (u) => u.subjectName.toLowerCase() === detailSubject.toLowerCase(),
          )
        : [],
    [detailSubject, filteredUnits],
  );

  const statusColors = (status: TeacherSyllabusTopicStatus) => {
    if (status === "COMPLETED") {
      return { bg: tokens.successTintBg, fg: tokens.successTintText, label: "Completed" };
    }
    if (status === "IN_PROGRESS") {
      return { bg: tokens.blueTintBg, fg: tokens.blueTintText, label: "In Progress" };
    }
    return { bg: tokens.warningTintBg, fg: tokens.warningTintText, label: "Pending" };
  };

  const tonePalette = (tone: "purple" | "blue" | "green" | "amber") => {
    if (tone === "blue") return { bg: tokens.blueTintBg, fg: tokens.blueTintText, bar: tokens.electricBlue };
    if (tone === "green") return { bg: tokens.successTintBg, fg: tokens.successTintText, bar: tokens.successTintText };
    if (tone === "amber") return { bg: tokens.warningTintBg, fg: tokens.warningTintText, bar: tokens.warning };
    return { bg: tokens.lavenderBg, fg: tokens.primary, bar: tokens.primary };
  };

  // Ring geometry
  const ringCirc = 2 * Math.PI * 40;
  const ringOffset = ringCirc * (1 - stats.completedPct / 100);

  const tabs: Array<{ key: TeacherSyllabusTab; label: string }> = [
    { key: "overview", label: tabLabels?.overview ?? "Overview" },
    { key: "subjects", label: tabLabels?.subjects ?? "Subjects" },
    { key: "progress", label: tabLabels?.progress ?? "Progress" },
    { key: "planning", label: tabLabels?.planning ?? "Planning" },
  ];

  return (
    <View style={{ gap: 12 }}>
      {/* Academic Year & Class Selectors */}
      <View
        style={[
          styles.filterShell,
          { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
        ]}
      >
        <Pressable
          onPress={() => setPickerOpen("year")}
          style={[
            styles.selectBox,
            webNoOutline,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Academic Year</Text>
          <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
            {filterYear === "ALL" ? "All Years" : filterYear}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setPickerOpen("classSec")}
          style={[
            styles.selectBox,
            webNoOutline,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Class & Section</Text>
          <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
            {filterClassSec === "ALL" ? "All Assigned" : filterClassSec.replace("::", " – ")}
          </Text>
        </Pressable>
      </View>

      {/* 4 Pill Tabs */}
      <View
        accessibilityRole="tablist"
        style={[
          styles.tabBarWrap,
          { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
        ]}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          if (active) {
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[{ flex: 1 }, webNoOutline]}
              >
                <LinearGradient
                  colors={[tokens.primary, tokens.deepPurple]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.tabPillActive}
                >
                  <Text style={styles.tabTextActive} numberOfLines={1}>
                    {tab.label}
                  </Text>
                </LinearGradient>
              </Pressable>
            );
          }
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.tabPill, { flex: 1 }, webNoOutline]}
            >
              <Text style={[styles.tabText, { color: tokens.textPrimary }]} numberOfLines={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* TAB 1: Overview */}
      {activeTab === "overview" ? (
        <View style={{ gap: 12 }}>
          <View
            style={[
              styles.card,
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.surfaceBorder,
              },
            ]}
          >
            {/* Circular Progress Ring */}
            <View style={{ width: 108, height: 108, alignItems: "center", justifyContent: "center" }}>
              <Svg width={108} height={108} viewBox="0 0 100 100" style={{ transform: [{ rotate: "-90deg" }] }}>
                <Circle
                  cx={50}
                  cy={50}
                  r={40}
                  fill="none"
                  stroke={tokens.lavenderBg}
                  strokeWidth={10}
                />
                <Circle
                  cx={50}
                  cy={50}
                  r={40}
                  fill="none"
                  stroke={tokens.successTintText}
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeDasharray={`${ringCirc}`}
                  strokeDashoffset={`${ringOffset}`}
                />
              </Svg>
              <View style={styles.ringCenter}>
                <Text style={{ fontSize: 18, fontWeight: "800", color: tokens.textPrimary }}>
                  {stats.completedPct}%
                </Text>
                <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.textMuted }}>
                  Completed
                </Text>
              </View>
            </View>

            {/* Breakdown */}
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Syllabus Progress
              </Text>
              <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                {filterClassSec === "ALL" ? "All Assigned Classes" : filterClassSec.replace("::", " – ")} ({stats.total} topics)
              </Text>
              {[
                { label: "Completed", val: `${stats.completedPct}%`, dot: tokens.successTintText },
                { label: "In Progress", val: `${stats.inProgressPct}%`, dot: tokens.electricBlue },
                { label: "Pending", val: `${stats.pendingPct}%`, dot: tokens.warning },
              ].map((item, idx) => (
                <View
                  key={item.label}
                  style={[
                    styles.rowBetween,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.surfaceBorder, paddingTop: 5 },
                  ]}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={[styles.dot, { backgroundColor: item.dot }]} />
                    <Text style={{ fontSize: 12, color: tokens.textPrimary }}>{item.label}</Text>
                  </View>
                  <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.textPrimary }}>
                    {item.val}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Layers size={18} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Subject-wise Syllabus
              </Text>
            </View>
            <Pressable onPress={() => openAddModal()} style={webNoOutline}>
              <LinearGradient
                colors={[tokens.primary, tokens.deepPurple]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.smallGradPill}
              >
                <Plus size={14} color="#FFFFFF" />
                <Text style={{ fontSize: 11.5, fontWeight: "700", color: "#FFFFFF" }}>
                  Add Syllabus
                </Text>
              </LinearGradient>
            </Pressable>
          </View>

          {subjectSummaries.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <BookOpen size={26} color={tokens.primary} />
              <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.textPrimary }}>
                No syllabus units yet
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
                Tap &quot;Add Syllabus&quot; to publish units and topics for your assigned classes.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {subjectSummaries.map((sub) => {
                const vis = subjectVisual(sub.subjectName);
                const pal = tonePalette(vis.tone);
                const IconComp = vis.Icon;
                const widthPct = `${Math.max(4, Math.min(100, sub.pct))}%` as const;
                return (
                  <Pressable
                    key={sub.subjectName}
                    onPress={() => setDetailSubject(sub.subjectName)}
                    style={[
                      styles.subjectRowCard,
                      webNoOutline,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={[styles.subIconBox, { backgroundColor: pal.bg }]}>
                      <IconComp size={20} color={pal.fg} />
                    </View>
                    <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
                      <View style={styles.rowBetween}>
                        <Text
                          style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}
                          numberOfLines={1}
                        >
                          {sub.subjectName}
                        </Text>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }}>
                          {sub.pct}%
                        </Text>
                      </View>
                      <View style={styles.rowBetween}>
                        <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                          {sub.unitCount} {sub.unitCount === 1 ? "Unit" : "Units"} • {sub.topicCount}{" "}
                          {sub.topicCount === 1 ? "Topic" : "Topics"}
                        </Text>
                        <View style={[styles.miniTrack, { backgroundColor: tokens.lavenderBg }]}>
                          <View
                            style={[
                              styles.miniFill,
                              { backgroundColor: pal.bar, width: widthPct },
                            ]}
                          />
                        </View>
                      </View>
                    </View>
                    <ChevronRight size={17} color={tokens.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {/* TAB 2: Subjects */}
      {activeTab === "subjects" ? (
        <View style={{ gap: 10 }}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Search size={17} color={tokens.textMuted} />
            <TextInput
              value={subjectSearch}
              onChangeText={setSubjectSearch}
              placeholder="Search assigned subjects..."
              placeholderTextColor={tokens.textMuted}
              style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
            />
          </View>

          {filteredSubjectSummaries.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }}>
                No matching subjects found
              </Text>
            </View>
          ) : (
            filteredSubjectSummaries.map((sub) => {
              const vis = subjectVisual(sub.subjectName);
              const pal = tonePalette(vis.tone);
              const IconComp = vis.Icon;
              const widthPct = `${Math.max(4, Math.min(100, sub.pct))}%` as const;
              return (
                <Pressable
                  key={sub.subjectName}
                  onPress={() => setDetailSubject(sub.subjectName)}
                  style={[
                    styles.card,
                    webNoOutline,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                      <View style={[styles.subIconBox, { backgroundColor: pal.bg }]}>
                        <IconComp size={22} color={pal.fg} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          {sub.subjectName}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                          {sub.subjectCode ? `Code: ${sub.subjectCode} · ` : ""}
                          {sub.unitCount} Units · {sub.topicCount} Topics
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: pal.bg }]}>
                      <Text style={{ fontSize: 11.5, fontWeight: "800", color: pal.fg }}>
                        {sub.pct}%
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.fullTrack, { backgroundColor: tokens.lavenderBg }]}>
                    <View
                      style={[styles.fullFill, { backgroundColor: pal.bar, width: widthPct }]}
                    />
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                      Lead Teacher: {sub.leadTeacher}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                      View Units →
                    </Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 3: Progress (Interactive Topic Status Tracker) */}
      {activeTab === "progress" ? (
        <View style={{ gap: 12 }}>
          <View style={styles.grid3}>
            {(
              [
                { key: "COMPLETED", label: "Completed", pct: stats.completedPct, fg: tokens.successTintText },
                { key: "IN_PROGRESS", label: "In Progress", pct: stats.inProgressPct, fg: tokens.blueTintText },
                { key: "PENDING", label: "Pending", pct: stats.pendingPct, fg: tokens.warningTintText },
              ] as const
            ).map((card) => {
              const active = progressFilter === card.key;
              return (
                <Pressable
                  key={card.key}
                  onPress={() => setProgressFilter(active ? "ALL" : card.key)}
                  style={[
                    styles.kpiTile,
                    webNoOutline,
                    {
                      backgroundColor: active ? tokens.lavenderBg : tokens.surfaceElevated,
                      borderColor: active ? tokens.primary : tokens.surfaceBorder,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 20, fontWeight: "800", color: card.fg }}>
                    {card.pct}%
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.textMuted }}>
                    {card.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Topic Status Tracker
              </Text>
              <Pressable onPress={() => setProgressFilter("ALL")} style={webNoOutline}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                  Show All
                </Text>
              </Pressable>
            </View>
            {trackedTopics.length === 0 ? (
              <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                No topics match the selected status filter.
              </Text>
            ) : (
              trackedTopics.map((item, idx) => {
                const st = statusColors(item.status);
                return (
                  <View
                    key={item.topicId}
                    style={[
                      styles.topicRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: tokens.textMuted }} numberOfLines={1}>
                        {item.subjectName} · {item.unitTitle}
                      </Text>
                    </View>
                    <Pressable
                      disabled={saving}
                      onPress={() =>
                        void onUpdateTopicStatus(
                          item.unitId,
                          item.topicId,
                          nextTopicStatus(item.status),
                        )
                      }
                      style={[styles.statusPill, webNoOutline, { backgroundColor: st.bg }]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: st.fg }}>
                        {st.label}
                      </Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </View>
        </View>
      ) : null}

      {/* TAB 4: Planning */}
      {activeTab === "planning" ? (
        <View style={{ gap: 10 }}>
          {filteredUnits.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <CalendarCheck size={26} color={tokens.primary} />
              <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.textPrimary }}>
                No syllabus units scheduled
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                Add syllabus units to plan monthly completion targets.
              </Text>
            </View>
          ) : (
            <>
              {filteredUnits.map((unit) => {
                const totalP = unit.topics.reduce((a, t) => a + t.periods, 0);
                const done = unit.topics.filter((t) => t.status === "COMPLETED").length;
                const onTrack = unit.topics.length > 0 && done >= Math.ceil(unit.topics.length / 2);
                const currDate = draftDates[unit.id] ?? unit.targetDate ?? "";
                return (
                  <View
                    key={unit.id}
                    style={[
                      styles.card,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={[styles.statusPill, { backgroundColor: tokens.lavenderBg }]}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                          {monthLabelFromIso(currDate || unit.targetDate)}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "700",
                          color: onTrack ? tokens.successTintText : tokens.blueTintText,
                        }}
                      >
                        {onTrack ? "On Track" : "Scheduled"}
                      </Text>
                    </View>
                    <View>
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {unit.unitTitle}
                      </Text>
                      <Text style={{ fontSize: 12, color: tokens.textMuted, marginTop: 2 }}>
                        {unit.subjectName} · {unit.topics.length} Topics · {totalP} Periods
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.rowBetween,
                        { borderTopWidth: 1, borderTopColor: tokens.surfaceBorder, paddingTop: 8 },
                      ]}
                    >
                      <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                        Target Completion
                      </Text>
                      <TextInput
                        value={currDate}
                        onChangeText={(txt) =>
                          setDraftDates((prev) => ({ ...prev, [unit.id]: txt }))
                        }
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.dateInputSm,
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
                );
              })}

              <Pressable
                disabled={saving || Object.keys(draftDates).length === 0}
                onPress={async () => {
                  const updates = Object.entries(draftDates)
                    .filter(([, val]) => !val.trim() || /^\d{4}-\d{2}-\d{2}$/.test(val.trim()))
                    .map(([unitId, val]) => ({ unitId, targetDate: val.trim() || null }));
                  if (updates.length === 0) return;
                  await onUpdateUnitDates(updates);
                  setDraftDates({});
                }}
                style={webNoOutline}
              >
                <LinearGradient
                  colors={[tokens.primary, tokens.deepPurple]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[
                    styles.actionGradBtn,
                    { opacity: saving || Object.keys(draftDates).length === 0 ? 0.6 : 1 },
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <CalendarCheck size={16} color="#FFFFFF" />
                      <Text style={styles.actionGradText}>Save Syllabus Schedule</Text>
                    </>
                  )}
                </LinearGradient>
              </Pressable>
            </>
          )}
        </View>
      ) : null}

      {/* Subject Syllabus Details Modal */}
      <Modal
        visible={Boolean(detailSubject)}
        animationType="slide"
        onRequestClose={() => setDetailSubject(null)}
      >
        {detailSubject ? (
          <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
            <LinearGradient
              colors={[tokens.deepPurple, tokens.electricBlue, tokens.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.detailHeader}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.detailHeaderTitle, { flex: 1 }]} numberOfLines={1}>
                  {detailSubject}
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Pressable
                    onPress={() => openAddModal(detailSubject)}
                    style={[styles.headerPillBtn, webNoOutline]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                      + Add Unit
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setDetailSubject(null)}
                    accessibilityLabel="Close"
                    style={[styles.headerBackBtn, webNoOutline]}
                  >
                    <X size={18} color="#FFFFFF" />
                  </Pressable>
                </View>
              </View>
            </LinearGradient>

            <ScrollView
              contentContainerStyle={{ padding: SPACING.md, gap: 12, paddingBottom: 110 }}
            >
              {(() => {
                const subTopics = detailUnits.flatMap((u) => u.topics);
                const comp = subTopics.filter((t) => t.status === "COMPLETED").length;
                const pct = subTopics.length > 0 ? Math.round((comp / subTopics.length) * 100) : 0;
                const widthPct = `${Math.max(4, Math.min(100, pct))}%` as const;
                return (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          Overall Completion
                        </Text>
                        <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                          {comp} of {subTopics.length} topics completed
                        </Text>
                      </View>
                      <View style={[styles.statusPill, { backgroundColor: tokens.blueTintBg }]}>
                        <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.blueTintText }}>
                          {pct}%
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.fullTrack, { backgroundColor: tokens.lavenderBg }]}>
                      <View
                        style={[
                          styles.fullFill,
                          { backgroundColor: tokens.electricBlue, width: widthPct },
                        ]}
                      />
                    </View>
                  </View>
                );
              })()}

              {detailUnits.map((unit) => {
                const unitDone =
                  unit.topics.length > 0 && unit.topics.every((t) => t.status === "COMPLETED");
                return (
                  <View
                    key={unit.id}
                    style={[
                      styles.card,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text
                        style={[styles.cardTitle, { color: tokens.textPrimary, flex: 1 }]}
                        numberOfLines={1}
                      >
                        {unit.unitTitle}
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: "700",
                            color: unitDone ? tokens.successTintText : tokens.blueTintText,
                          }}
                        >
                          {unitDone ? "Completed" : "In Progress"}
                        </Text>
                        <Pressable
                          onPress={() => void onDeleteUnit(unit.id)}
                          accessibilityLabel="Delete unit"
                          style={webNoOutline}
                        >
                          <Trash2 size={14} color={tokens.pinkTintText} />
                        </Pressable>
                      </View>
                    </View>

                    {unit.topics.map((topic, idx) => {
                      const st = statusColors(topic.status);
                      return (
                        <View
                          key={topic.id}
                          style={[
                            styles.topicRow,
                            idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.surfaceBorder },
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                              {topic.title}
                            </Text>
                            <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                              {topic.periods} {topic.periods === 1 ? "Period" : "Periods"}
                            </Text>
                          </View>
                          <Pressable
                            disabled={saving}
                            onPress={() =>
                              void onUpdateTopicStatus(
                                unit.id,
                                topic.id,
                                nextTopicStatus(topic.status),
                              )
                            }
                            style={[styles.statusPill, webNoOutline, { backgroundColor: st.bg }]}
                          >
                            <Text style={{ fontSize: 11, fontWeight: "700", color: st.fg }}>
                              {st.label}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </Modal>

      {/* Add Syllabus Unit Modal */}
      <Modal
        visible={addModalOpen}
        animationType="slide"
        onRequestClose={() => setAddModalOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
          <LinearGradient
            colors={[tokens.deepPurple, tokens.electricBlue, tokens.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.detailHeader}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <Text style={styles.detailHeaderTitle}>Add Syllabus</Text>
              <Pressable
                onPress={() => setAddModalOpen(false)}
                accessibilityLabel="Close"
                style={[styles.headerBackBtn, webNoOutline]}
              >
                <X size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </LinearGradient>

          <ScrollView
            contentContainerStyle={{ padding: SPACING.md, gap: 12, paddingBottom: 110 }}
          >
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Unit Information
              </Text>
              <View style={styles.grid2}>
                <Pressable
                  onPress={() => setPickerOpen("addClassSec")}
                  style={[
                    styles.selectBox,
                    webNoOutline,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                    Class & Section
                  </Text>
                  <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {addClassKey.replace("::", " – ")}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setPickerOpen("addSubject")}
                  style={[
                    styles.selectBox,
                    webNoOutline,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Subject</Text>
                  <Text style={[styles.filterValue, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {addSubject}
                  </Text>
                </Pressable>
              </View>

              <View style={{ gap: 4 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Unit Title</Text>
                <TextInput
                  value={addUnitTitle}
                  onChangeText={setAddUnitTitle}
                  placeholder="e.g. Unit 8: Statistics & Probability"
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
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                  Target Completion Date (YYYY-MM-DD)
                </Text>
                <TextInput
                  value={addTargetDate}
                  onChangeText={setAddTargetDate}
                  placeholder="2027-02-20"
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

            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Topics</Text>
                <Pressable
                  onPress={() => setAddTopics((prev) => [...prev, { title: "", periods: "2" }])}
                  style={webNoOutline}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                    + Add Topic
                  </Text>
                </Pressable>
              </View>
              {addTopics.map((row, idx) => (
                <View key={idx} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                  <TextInput
                    value={row.title}
                    onChangeText={(txt) =>
                      setAddTopics((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, title: txt } : r)),
                      )
                    }
                    placeholder="Topic title"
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
                    value={row.periods}
                    onChangeText={(txt) =>
                      setAddTopics((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, periods: txt } : r)),
                      )
                    }
                    keyboardType="number-pad"
                    style={[
                      styles.inputBox,
                      webNoOutline,
                      {
                        width: 56,
                        textAlign: "center",
                        backgroundColor: tokens.surfaceCard,
                        borderColor: tokens.surfaceBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                  {addTopics.length > 1 ? (
                    <Pressable
                      onPress={() => setAddTopics((prev) => prev.filter((_, i) => i !== idx))}
                      style={webNoOutline}
                    >
                      <X size={16} color={tokens.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>

            {addError ? (
              <View style={[styles.errorBanner, { backgroundColor: tokens.pinkTintBg }]}>
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.pinkTintText }}>
                  {addError}
                </Text>
              </View>
            ) : null}

            <Pressable disabled={saving} onPress={() => void handleSubmitUnit()} style={webNoOutline}>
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
                    <Save size={16} color="#FFFFFF" />
                    <Text style={styles.actionGradText}>Save Syllabus Unit</Text>
                  </>
                )}
              </LinearGradient>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      {/* Pickers */}
      <PickerSheet
        visible={pickerOpen === "year"}
        title="Select Academic Year"
        mode={mode}
        selectedValue={filterYear}
        options={[
          { value: "ALL", label: "All Academic Years" },
          ...yearOptions.map((y) => ({ value: y, label: y })),
        ]}
        onSelect={setFilterYear}
        onClose={() => setPickerOpen(null)}
      />
      <PickerSheet
        visible={pickerOpen === "classSec"}
        title="Select Class & Section"
        mode={mode}
        selectedValue={filterClassSec}
        options={[{ value: "ALL", label: "All Assigned Classes" }, ...classSecOptions]}
        onSelect={setFilterClassSec}
        onClose={() => setPickerOpen(null)}
      />
      <PickerSheet
        visible={pickerOpen === "addClassSec"}
        title="Select Class & Section"
        mode={mode}
        selectedValue={addClassKey}
        options={
          classSecOptions.length > 0
            ? classSecOptions
            : [{ value: "Class IX::A", label: "Class IX – A" }]
        }
        onSelect={setAddClassKey}
        onClose={() => setPickerOpen(null)}
      />
      <PickerSheet
        visible={pickerOpen === "addSubject"}
        title="Select Subject"
        mode={mode}
        selectedValue={addSubject}
        options={allSubjects.map((s) => ({ value: s, label: s }))}
        onSelect={setAddSubject}
        onClose={() => setPickerOpen(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  filterShell: {
    flexDirection: "row",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    padding: 8,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  selectBox: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  filterLabel: { fontSize: 11, fontWeight: "600" },
  filterValue: { fontSize: 12.5, fontWeight: "700" },
  tabBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    gap: 3,
  },
  tabPillActive: {
    borderRadius: RADII.pill,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  tabPill: {
    borderRadius: RADII.pill,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  tabTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  tabText: { fontSize: 12, fontWeight: "600" },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 2,
  },
  cardTitle: { fontSize: 14.5, fontWeight: "800" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  ringCenter: { position: "absolute", alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  smallGradPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  emptyBox: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 6,
  },
  subjectRowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  subIconBox: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  miniTrack: { width: 88, height: 6, borderRadius: 99, overflow: "hidden" },
  miniFill: { height: "100%", borderRadius: 99 },
  fullTrack: { width: "100%", height: 7, borderRadius: 99, overflow: "hidden" },
  fullFill: { height: "100%", borderRadius: 99 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  statusPill: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  grid3: { flexDirection: "row", gap: 8 },
  grid2: { flexDirection: "row", gap: 8 },
  kpiTile: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 2,
  },
  topicRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 9,
  },
  dateInputSm: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12.5,
    minWidth: 118,
    textAlign: "center",
  },
  actionGradBtn: {
    minHeight: 46,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
  },
  actionGradText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  detailHeader: {
    paddingTop: Platform.OS === "ios" ? 56 : 36,
    paddingBottom: 22,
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
  headerPillBtn: {
    backgroundColor: "#FFFFFF",
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  inputBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
  },
  errorBanner: { borderRadius: 12, padding: 10 },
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
