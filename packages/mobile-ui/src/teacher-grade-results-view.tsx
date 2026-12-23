import React, { useEffect, useMemo, useState } from "react";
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
import Svg, { Circle } from "react-native-svg";
import {
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  Check,
  ChevronRight,
  Code2,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Globe2,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type GradeResultBandDTO,
  type GradeResultRoundingMode,
  type GradeResultStudentRow,
  type GradeResultsWorkspaceResponse,
} from "@scholonix/mobile-shared";

export type GradeResultTab = "overview" | "setup" | "marks" | "results";

const ACTIVE_GRADIENT: readonly [string, string, string] = ["#A52BFF", "#6815F5", "#1535D9"];
const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function calcLiveGrade(
  pct: number,
  bands: GradeResultBandDTO[],
  roundingMode: GradeResultRoundingMode,
): { grade: string; isPassing: boolean } {
  const adjusted =
    roundingMode === "NEAREST"
      ? Math.round(pct)
      : roundingMode === "FLOOR"
        ? Math.floor(pct)
        : roundingMode === "CEIL"
          ? Math.ceil(pct)
          : pct;
  const hit = bands.find((b) => adjusted >= b.minPercentage && adjusted <= b.maxPercentage);
  if (hit) return { grade: hit.grade, isPassing: hit.isPassing };
  const sorted = [...bands].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const b of sorted) {
    if (adjusted >= b.minPercentage) return { grade: b.grade, isPassing: b.isPassing };
  }
  const low = sorted[sorted.length - 1];
  return { grade: low?.grade ?? "D", isPassing: false };
}

function subjectIcon(name: string, color: string) {
  const lower = name.toLowerCase();
  if (lower.includes("math")) return <Calculator size={19} color={color} />;
  if (lower.includes("sci") && !lower.includes("soc") && !lower.includes("comp")) {
    return <FlaskConical size={19} color={color} />;
  }
  if (lower.includes("comp") || lower.includes("cs") || lower.includes("it")) {
    return <Code2 size={19} color={color} />;
  }
  if (lower.includes("soc") || lower.includes("geo") || lower.includes("hist")) {
    return <Globe2 size={19} color={color} />;
  }
  return <BookOpen size={19} color={color} />;
}

export interface TeacherGradeResultsViewProps {
  mode: "light" | "dark";
  workspace: GradeResultsWorkspaceResponse | undefined;
  activeTab: GradeResultTab;
  onChangeTab: (tab: GradeResultTab) => void;
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    examId: string;
    paperId: string;
    search: string;
  };
  onChangeFilters: (patch: Partial<TeacherGradeResultsViewProps["filters"]>) => void;
  saving?: boolean;
  onSaveGradingScale: (payload: {
    roundingMode: GradeResultRoundingMode;
    overallPassPercentage: number;
    bands: GradeResultBandDTO[];
  }) => Promise<void>;
  onSaveMarks: (payload: {
    examId: string;
    paperId: string;
    entries: Array<{ studentId: string; marksObtained: number | null; isAbsent: boolean }>;
  }) => Promise<void>;
  onPublishResults: (examId: string) => Promise<void>;
  onExportReport: (format: "PDF" | "CSV") => Promise<void>;
  onOpenArtifact: (downloadUrl: string) => void;
}

export function TeacherGradeResultsView({
  mode,
  workspace,
  activeTab,
  onChangeTab,
  filters,
  onChangeFilters,
  saving = false,
  onSaveGradingScale,
  onSaveMarks,
  onPublishResults,
  onExportReport,
  onOpenArtifact,
}: TeacherGradeResultsViewProps) {
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const cardBg = isDark ? tokens.surfaceCard : "#FFFFFF";
  const inputBg = isDark ? tokens.surfaceElevated : "#F7F8FF";
  const border = isDark ? tokens.surfaceBorder : "#E5E7F5";

  const [pickerOpen, setPickerOpen] = useState<null | "year" | "class" | "exam" | "subject">(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [previewStudent, setPreviewStudent] = useState<GradeResultStudentRow | null>(null);

  // Grade Setup local editable draft
  const [passPctText, setPassPctText] = useState("60");
  const [roundingMode, setRoundingMode] = useState<GradeResultRoundingMode>("NEAREST");
  const [bandsDraft, setBandsDraft] = useState<GradeResultBandDTO[]>([]);
  const [addBandOpen, setAddBandOpen] = useState(false);
  const [newGrade, setNewGrade] = useState("B+");
  const [newMin, setNewMin] = useState("75");
  const [newMax, setNewMax] = useState("79");
  const [newRemark, setNewRemark] = useState("Above Average");

  // Marks Entry local editable draft
  const [marksDraft, setMarksDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!workspace?.gradingScale) return;
    setPassPctText(String(workspace.gradingScale.overallPassPercentage));
    setRoundingMode(workspace.gradingScale.roundingMode);
    setBandsDraft(workspace.gradingScale.bands);
  }, [workspace?.gradingScale]);

  useEffect(() => {
    if (!workspace?.marksMatrix) return;
    const next: Record<string, string> = {};
    for (const row of workspace.marksMatrix) {
      next[row.studentId] =
        row.marksObtained !== null && row.marksObtained !== undefined
          ? String(row.marksObtained)
          : "";
    }
    setMarksDraft(next);
  }, [workspace?.marksMatrix]);

  const stats = workspace?.stats ?? { students: 0, passed: 0, failed: 0, classAverage: 0, passRate: 0 };
  const distribution = workspace?.gradeDistribution ?? [];
  const subjects = workspace?.subjects ?? [];
  const results = workspace?.results ?? [];
  const marksMatrix = workspace?.marksMatrix ?? [];
  const filterOptions = workspace?.filterOptions ?? {
    academicYears: ["2026-2027"],
    classes: [],
    exams: [],
    subjects: [],
  };
  const selectedExam = workspace?.selectedExam ?? null;
  const activePaperMeta = useMemo(() => {
    if (!filterOptions.subjects.length) return null;
    return (
      filterOptions.subjects.find((s) => s.paperId === filters.paperId) ??
      filterOptions.subjects[0] ??
      null
    );
  }, [filterOptions.subjects, filters.paperId]);

  const selectedClassLabel = useMemo(() => {
    if (!filters.className || filters.className === "ALL") return "All Classes";
    const found = filterOptions.classes.find(
      (c) => c.className === filters.className && c.sectionName === filters.sectionName,
    );
    return found?.label ?? `${filters.className} – ${filters.sectionName || "A"}`;
  }, [filterOptions.classes, filters.className, filters.sectionName]);

  const canManage = Boolean(workspace?.canManageGrading);
  const canPublish = Boolean(workspace?.canPublishResults);

  const circumference = 2 * Math.PI * 40;
  const ringOffset = circumference * (1 - Math.max(0, Math.min(100, stats.passRate)) / 100);

  const gradeBadgeTone = (grade: string) => {
    const g = grade.toUpperCase();
    if (g.startsWith("A+")) return { bg: tokens.successTintBg, fg: tokens.successTintText, dot: tokens.success };
    if (g.startsWith("A")) return { bg: tokens.blueTintBg, fg: tokens.blueTintText, dot: tokens.electricBlue };
    if (g.startsWith("B")) return { bg: tokens.warningTintBg, fg: tokens.warningTintText, dot: tokens.warning };
    if (g.startsWith("C")) return { bg: tokens.lavenderBg, fg: tokens.primary, dot: tokens.primary };
    return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText, dot: tokens.pink };
  };

  const handleSaveRules = async () => {
    const pct = Math.max(1, Math.min(100, Math.round(Number(passPctText) || 40)));
    await onSaveGradingScale({
      roundingMode,
      overallPassPercentage: pct,
      bands: bandsDraft,
    });
  };

  const handleAddBand = () => {
    const label = newGrade.trim();
    if (!label) return;
    const min = Math.max(0, Math.min(100, Number(newMin) || 0));
    const max = Math.max(min, Math.min(100, Number(newMax) || 100));
    setBandsDraft((prev) => [
      ...prev,
      {
        id: `band-${Date.now()}`,
        grade: label,
        minPercentage: min,
        maxPercentage: max,
        gradePoint: Math.round((max / 10) * 10) / 10,
        remark: newRemark.trim() || label,
        isPassing: min >= (Number(passPctText) || 40),
      },
    ]);
    setAddBandOpen(false);
  };

  const handleSaveMarksDraft = async () => {
    if (!selectedExam || !activePaperMeta) return;
    const entries = marksMatrix.map((row) => {
      const raw = (marksDraft[row.studentId] ?? "").trim();
      const num = raw === "" ? null : Math.max(0, Math.min(activePaperMeta.maxMarks, Number(raw)));
      return {
        studentId: row.studentId,
        marksObtained: num !== null && Number.isFinite(num) ? num : null,
        isAbsent: false,
      };
    });
    await onSaveMarks({
      examId: selectedExam.id,
      paperId: activePaperMeta.paperId,
      entries,
    });
  };

  const storageLabel =
    workspace?.storage?.activeProvider === "r2"
      ? "Exports stored on Cloudflare R2"
      : workspace?.storage?.activeProvider === "imagekit"
        ? "Exports stored on ImageKit • R2 Ready"
        : "Pluggable Exports (ImageKit / R2 Ready)";

  return (
    <View style={{ gap: 12 }}>
      {/* 3 Compact Filter Dropdowns */}
      <View style={[styles.filterCard, { backgroundColor: cardBg, borderColor: border }]}>
        <Pressable
          onPress={() => setPickerOpen("year")}
          style={[styles.selectPill, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
        >
          <Text style={[styles.selectPillText, { color: tokens.textPrimary }]} numberOfLines={1}>
            {(filters.academicYear || "2026-2027").replace("-", " – ")}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setPickerOpen("class")}
          style={[styles.selectPill, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
        >
          <Text style={[styles.selectPillText, { color: tokens.textPrimary }]} numberOfLines={1}>
            {selectedClassLabel}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setPickerOpen("exam")}
          style={[styles.selectPill, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
        >
          <Text style={[styles.selectPillText, { color: tokens.textPrimary }]} numberOfLines={1}>
            {selectedExam?.title || "Select Exam"}
          </Text>
        </Pressable>
      </View>

      {/* 4 Navigation Tabs */}
      <View style={[styles.tabBar, { backgroundColor: cardBg, borderColor: border }]}>
        {(
          [
            { key: "overview", label: "Overview" },
            { key: "setup", label: "Grade Setup" },
            { key: "marks", label: "Marks Entry" },
            { key: "results", label: "Results" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onChangeTab(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tabPress, webNoOutline]}
            >
              {active ? (
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.tabActiveGrad}
                >
                  <Text style={styles.tabActiveText} numberOfLines={1}>
                    {tab.label}
                  </Text>
                </LinearGradient>
              ) : (
                <Text
                  style={[styles.tabInactiveText, { color: tokens.textPrimary }]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* OVERVIEW TAB */}
      {activeTab === "overview" ? (
        <View style={{ gap: 12 }}>
          {/* 4 Stat Cards */}
          <View style={styles.statsRow}>
            {[
              { label: "Students", val: stats.students, icon: <Users size={17} color={tokens.primary} />, bg: tokens.lavenderBg },
              { label: "Passed", val: stats.passed, icon: <Check size={17} color={tokens.successTintText} />, bg: tokens.successTintBg },
              { label: "Failed", val: stats.failed, icon: <X size={17} color={tokens.pinkTintText} />, bg: tokens.pinkTintBg },
              { label: "Class Average", val: `${stats.classAverage}%`, icon: <BarChart3 size={17} color={tokens.blueTintText} />, bg: tokens.blueTintBg },
            ].map((st) => (
              <View key={st.label} style={[styles.statCard, { backgroundColor: cardBg, borderColor: border }]}>
                <View style={[styles.statIcon, { backgroundColor: st.bg }]}>{st.icon}</View>
                <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{st.val}</Text>
                <Text style={[styles.statLabel, { color: tokens.textMuted }]} numberOfLines={2}>
                  {st.label}
                </Text>
              </View>
            ))}
          </View>

          {/* Circular Pass Rate + Result Summary Breakdown */}
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={styles.ringWrap}>
                <Svg width={108} height={108} viewBox="0 0 100 100">
                  <Circle cx={50} cy={50} r={40} fill="none" stroke={tokens.lavenderBg} strokeWidth={10} />
                  <Circle
                    cx={50}
                    cy={50}
                    r={40}
                    fill="none"
                    stroke={tokens.success}
                    strokeWidth={10}
                    strokeLinecap="round"
                    strokeDasharray={`${circumference}`}
                    strokeDashoffset={`${ringOffset}`}
                    transform="rotate(-90 50 50)"
                  />
                </Svg>
                <View style={styles.ringCenter}>
                  <Text style={{ fontSize: 18, fontWeight: "800", color: tokens.textPrimary }}>
                    {stats.passRate}%
                  </Text>
                  <Text style={{ fontSize: 10.5, fontWeight: "600", color: tokens.textMuted }}>
                    Pass Rate
                  </Text>
                </View>
              </View>

              <View style={[styles.distWrap, { borderLeftColor: border }]}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.textPrimary, marginBottom: 4 }}>
                  Result Summary
                </Text>
                {distribution.length === 0 ? (
                  <Text style={{ fontSize: 12, color: tokens.textMuted }}>No grade bands configured.</Text>
                ) : (
                  distribution.map((row, idx) => {
                    const tone = gradeBadgeTone(row.grade);
                    return (
                      <View
                        key={row.grade}
                        style={[
                          styles.distRow,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: border, paddingTop: 5 },
                        ]}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
                          <View style={[styles.dot, { backgroundColor: tone.dot }]} />
                          <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.textPrimary, width: 24 }}>
                            {row.grade}
                          </Text>
                          <Text style={{ fontSize: 11, color: tokens.textMuted }} numberOfLines={1}>
                            {row.rangeLabel}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.textPrimary }}>
                          {row.count}
                        </Text>
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          </View>

          {/* Subject-wise Result */}
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Award size={18} color={tokens.primary} />
              <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                Subject-wise Result
              </Text>
            </View>
            <Pressable
              onPress={() => setExportModalOpen(true)}
              style={[styles.exportBtn, webNoOutline, { backgroundColor: cardBg, borderColor: tokens.primary }]}
            >
              <Download size={14} color={tokens.primary} />
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                Export Report
              </Text>
            </Pressable>
          </View>

          {subjects.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                No subject papers scheduled
              </Text>
              <Text style={{ fontSize: 11.5, color: tokens.textMuted, textAlign: "center" }}>
                Add exam papers in School Admin to enter marks and view subject analytics.
              </Text>
            </View>
          ) : (
            subjects.map((sub, i) => {
              const tone = gradeBadgeTone(sub.grade);
              const iconBg = i % 3 === 0 ? tokens.lavenderBg : i % 3 === 1 ? tokens.blueTintBg : tokens.warningTintBg;
              const iconFg = i % 3 === 0 ? tokens.primary : i % 3 === 1 ? tokens.blueTintText : tokens.warningTintText;
              return (
                <Pressable
                  key={sub.paperId}
                  onPress={() => {
                    onChangeFilters({ paperId: sub.paperId });
                    onChangeTab("marks");
                  }}
                  style={[styles.subjCard, webNoOutline, { backgroundColor: cardBg, borderColor: border }]}
                >
                  <View style={[styles.subjIcon, { backgroundColor: iconBg }]}>
                    {subjectIcon(sub.subjectName, iconFg)}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }} numberOfLines={1}>
                      {sub.subjectName}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: tokens.textMuted, marginTop: 2 }} numberOfLines={1}>
                      Avg: {sub.averagePct}% | Highest: {sub.highestMarks} | Lowest: {sub.lowestMarks}
                    </Text>
                  </View>
                  <View style={[styles.gradePill, { backgroundColor: tone.bg }]}>
                    <Text style={{ fontSize: 12, fontWeight: "800", color: tone.fg }}>{sub.grade}</Text>
                  </View>
                  <ChevronRight size={17} color={tokens.textMuted} />
                </Pressable>
              );
            })
          )}

          {/* Recent Stored Exports (ImageKit / R2) */}
          {(workspace?.exports ?? []).length > 0 ? (
            <View style={[styles.card, { backgroundColor: cardBg, borderColor: border, gap: 8 }]}>
              <Text style={{ fontSize: 12.5, fontWeight: "800", color: tokens.textPrimary }}>
                Recent Report Snapshots
              </Text>
              <Text style={{ fontSize: 10.5, color: tokens.textMuted }}>{storageLabel}</Text>
              {(workspace?.exports ?? []).slice(0, 4).map((exp) => (
                <Pressable
                  key={exp.id}
                  onPress={() => onOpenArtifact(exp.downloadUrl)}
                  style={[styles.exportRow, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary, flex: 1 }} numberOfLines={1}>
                    {exp.format} • {exp.fileName}
                  </Text>
                  <Download size={14} color={tokens.primary} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* GRADE SETUP TAB */}
      {activeTab === "setup" ? (
        <View style={{ gap: 12 }}>
          {!canManage ? (
            <View style={[styles.infoBanner, { backgroundColor: tokens.warningTintBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.warningTintText }}>
                View-only mode — only School Admins or Principals can modify school grading rules.
              </Text>
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: cardBg, borderColor: border, gap: 10 }]}>
            <View style={styles.sectionHeader}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                Passing Criteria
              </Text>
              {canManage ? (
                <Pressable disabled={saving} onPress={() => void handleSaveRules()} style={webNoOutline}>
                  <LinearGradient colors={ACTIVE_GRADIENT} style={styles.ctaPill}>
                    <Text style={styles.ctaPillText}>{saving ? "Saving..." : "Save Rules"}</Text>
                  </LinearGradient>
                </Pressable>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textMuted }}>
                  Minimum Pass %
                </Text>
                <TextInput
                  editable={canManage}
                  value={passPctText}
                  onChangeText={setPassPctText}
                  keyboardType="numeric"
                  style={[styles.input, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11.5, fontWeight: "600", color: tokens.textMuted }}>
                  Rounding Rule
                </Text>
                <Pressable
                  disabled={!canManage}
                  onPress={() =>
                    setRoundingMode((prev) =>
                      prev === "NEAREST" ? "CEIL" : prev === "CEIL" ? "FLOOR" : "NEAREST",
                    )
                  }
                  style={[styles.input, webNoOutline, { backgroundColor: inputBg, borderColor: border, justifyContent: "center" }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                    {roundingMode === "NEAREST" ? "Nearest Integer" : roundingMode === "CEIL" ? "Round Up" : "Round Down"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
              Grading Scale
            </Text>
            {canManage ? (
              <Pressable onPress={() => setAddBandOpen(true)} style={webNoOutline}>
                <LinearGradient colors={ACTIVE_GRADIENT} style={styles.ctaPill}>
                  <Plus size={14} color="#FFFFFF" />
                  <Text style={styles.ctaPillText}>Add Grade</Text>
                </LinearGradient>
              </Pressable>
            ) : null}
          </View>

          {bandsDraft.map((band) => {
            const tone = gradeBadgeTone(band.grade);
            return (
              <View key={band.id} style={[styles.bandCard, { backgroundColor: cardBg, borderColor: border }]}>
                <View style={[styles.bandBadge, { backgroundColor: tone.bg }]}>
                  <Text style={{ fontSize: 15, fontWeight: "800", color: tone.fg }}>{band.grade}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }}>
                    {band.minPercentage}% – {band.maxPercentage}%
                  </Text>
                  <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>{band.remark || "—"}</Text>
                </View>
                {canManage ? (
                  <Pressable
                    onPress={() => setBandsDraft((prev) => prev.filter((b) => b.id !== band.id))}
                    style={[styles.delCircle, webNoOutline, { backgroundColor: tokens.pinkTintBg }]}
                  >
                    <Trash2 size={14} color={tokens.pinkTintText} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {/* MARKS ENTRY TAB */}
      {activeTab === "marks" ? (
        <View style={{ gap: 10 }}>
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: border, flexDirection: "row", alignItems: "center", gap: 10 }]}>
            <Pressable
              onPress={() => setPickerOpen("subject")}
              style={{ flex: 1, minWidth: 0 }}
            >
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.textMuted }}>
                Subject {activePaperMeta ? `(Max: ${activePaperMeta.maxMarks})` : ""}
              </Text>
              <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.textPrimary, marginTop: 2 }} numberOfLines={1}>
                {activePaperMeta?.subjectName || "Select Subject"}
              </Text>
            </Pressable>
            <Pressable
              disabled={saving || !activePaperMeta}
              onPress={() => void handleSaveMarksDraft()}
              style={webNoOutline}
            >
              <LinearGradient colors={ACTIVE_GRADIENT} style={[styles.ctaPill, { opacity: saving || !activePaperMeta ? 0.55 : 1 }]}>
                <Text style={styles.ctaPillText}>{saving ? "Saving..." : "Save Marks"}</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {marksMatrix.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                No students in this paper
              </Text>
              <Text style={{ fontSize: 11.5, color: tokens.textMuted, textAlign: "center" }}>
                Choose an exam and subject paper with enrolled students.
              </Text>
            </View>
          ) : (
            marksMatrix.map((row) => {
              const raw = marksDraft[row.studentId] ?? "";
              const num = raw.trim() === "" ? null : Number(raw);
              const pct = num !== null && Number.isFinite(num) && row.maxMarks > 0 ? (num / row.maxMarks) * 100 : 0;
              const live =
                num !== null && Number.isFinite(num)
                  ? calcLiveGrade(pct, bandsDraft, roundingMode)
                  : { grade: "—", isPassing: false };
              const tone = gradeBadgeTone(live.grade);
              const statusTxt = num === null ? "Pending" : num >= row.passingMarks ? "Pass" : "Fail";
              return (
                <View key={row.studentId} style={[styles.marksRow, { backgroundColor: cardBg, borderColor: border }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }} numberOfLines={1}>
                      {row.studentName}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>
                      Roll #{row.rollNumber} • {statusTxt}
                    </Text>
                  </View>
                  <TextInput
                    value={raw}
                    onChangeText={(txt) =>
                      setMarksDraft((prev) => ({ ...prev, [row.studentId]: txt.replace(/[^0-9.]/g, "") }))
                    }
                    keyboardType="numeric"
                    placeholder="—"
                    placeholderTextColor={tokens.textMuted}
                    style={[styles.marksInput, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
                  />
                  <View style={[styles.gradePill, { backgroundColor: tone.bg, minWidth: 38 }]}>
                    <Text style={{ fontSize: 12, fontWeight: "800", color: tone.fg }}>{live.grade}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {/* RESULTS TAB */}
      {activeTab === "results" ? (
        <View style={{ gap: 10 }}>
          <View style={styles.searchRow}>
            <View style={[styles.searchBox, { backgroundColor: cardBg, borderColor: border }]}>
              <Search size={16} color={tokens.textMuted} />
              <TextInput
                value={filters.search}
                onChangeText={(txt) => onChangeFilters({ search: txt })}
                placeholder="Search student name or roll..."
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
            </View>
            {canPublish && selectedExam ? (
              <Pressable
                disabled={saving || selectedExam.status === "PUBLISHED"}
                onPress={() => void onPublishResults(selectedExam.id)}
                style={webNoOutline}
              >
                <LinearGradient
                  colors={ACTIVE_GRADIENT}
                  style={[styles.ctaPill, { opacity: selectedExam.status === "PUBLISHED" ? 0.55 : 1 }]}
                >
                  <Text style={styles.ctaPillText}>
                    {selectedExam.status === "PUBLISHED" ? "Published" : "Publish Results"}
                  </Text>
                </LinearGradient>
              </Pressable>
            ) : null}
          </View>

          {selectedExam?.status === "PUBLISHED" ? (
            <View style={[styles.infoBanner, { backgroundColor: tokens.successTintBg }]}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.successTintText }}>
                Results published and synced to Student, Parent & Admin portals.
              </Text>
            </View>
          ) : null}

          {results.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                No matching student results
              </Text>
              <Text style={{ fontSize: 11.5, color: tokens.textMuted, textAlign: "center" }}>
                Enter marks in the Marks Entry tab or adjust your search.
              </Text>
            </View>
          ) : (
            results.map((r) => {
              const tone = gradeBadgeTone(r.grade);
              return (
                <Pressable
                  key={r.studentId}
                  onPress={() => setPreviewStudent(r)}
                  style={[styles.resultRow, webNoOutline, { backgroundColor: cardBg, borderColor: border }]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: "700", color: tokens.textPrimary }} numberOfLines={1}>
                        {r.studentName}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: tokens.textMuted }}>#{r.rollNumber}</Text>
                    </View>
                    <Text style={{ fontSize: 12, color: tokens.textMuted, marginTop: 2 }}>
                      {r.totalObtained} / {r.totalMax} • {r.percentage}% • {r.overallStatus === "PASS" ? "Passed" : r.overallStatus === "FAIL" ? "Failed" : "Pending"}
                    </Text>
                  </View>
                  <View style={[styles.gradePill, { backgroundColor: tone.bg, minWidth: 42 }]}>
                    <Text style={{ fontSize: 12.5, fontWeight: "800", color: tone.fg }}>{r.grade}</Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}

      {/* Filter Picker Modal */}
      <Modal visible={Boolean(pickerOpen)} transparent animationType="fade" onRequestClose={() => setPickerOpen(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border }]}>
            <View style={styles.modalHead}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                {pickerOpen === "year" ? "Academic Year" : pickerOpen === "class" ? "Class & Section" : pickerOpen === "exam" ? "Examination" : "Subject"}
              </Text>
              <Pressable onPress={() => setPickerOpen(null)} style={webNoOutline}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 6 }}>
              {pickerOpen === "year"
                ? filterOptions.academicYears.map((yr) => (
                    <Pressable
                      key={yr}
                      onPress={() => {
                        onChangeFilters({ academicYear: yr });
                        setPickerOpen(null);
                      }}
                      style={[styles.pickerOpt, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>{yr.replace("-", " – ")}</Text>
                    </Pressable>
                  ))
                : null}
              {pickerOpen === "class" ? (
                <>
                  <Pressable
                    onPress={() => {
                      onChangeFilters({ className: "ALL", sectionName: "ALL" });
                      setPickerOpen(null);
                    }}
                    style={[styles.pickerOpt, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>All Classes</Text>
                  </Pressable>
                  {filterOptions.classes.map((cls) => (
                    <Pressable
                      key={`${cls.className}-${cls.sectionName}`}
                      onPress={() => {
                        onChangeFilters({ className: cls.className, sectionName: cls.sectionName });
                        setPickerOpen(null);
                      }}
                      style={[styles.pickerOpt, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>{cls.label}</Text>
                    </Pressable>
                  ))}
                </>
              ) : null}
              {pickerOpen === "exam"
                ? filterOptions.exams.map((ex) => (
                    <Pressable
                      key={ex.id}
                      onPress={() => {
                        onChangeFilters({ examId: ex.id, paperId: "" });
                        setPickerOpen(null);
                      }}
                      style={[styles.pickerOpt, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                        {ex.title} ({ex.status})
                      </Text>
                    </Pressable>
                  ))
                : null}
              {pickerOpen === "subject"
                ? filterOptions.subjects.map((sub) => (
                    <Pressable
                      key={sub.paperId}
                      onPress={() => {
                        onChangeFilters({ paperId: sub.paperId });
                        setPickerOpen(null);
                      }}
                      style={[styles.pickerOpt, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.textPrimary }}>
                        {sub.subjectName} (Max: {sub.maxMarks})
                      </Text>
                    </Pressable>
                  ))
                : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Export Report Modal */}
      <Modal visible={exportModalOpen} transparent animationType="slide" onRequestClose={() => setExportModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border }]}>
            <View style={styles.modalHead}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                Export Result Report
              </Text>
              <Pressable onPress={() => setExportModalOpen(false)} style={webNoOutline}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>
            <Text style={{ fontSize: 12, color: tokens.textMuted }}>
              Prepare report for {selectedClassLabel} • {selectedExam?.title || "Exam"}. {storageLabel}.
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                disabled={saving}
                onPress={async () => {
                  await onExportReport("PDF");
                  setExportModalOpen(false);
                }}
                style={[styles.fmtTile, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
              >
                <FileText size={22} color={tokens.primary} />
                <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }}>PDF Report</Text>
                <Text style={{ fontSize: 11, color: tokens.textMuted }}>Summary & grades</Text>
              </Pressable>
              <Pressable
                disabled={saving}
                onPress={async () => {
                  await onExportReport("CSV");
                  setExportModalOpen(false);
                }}
                style={[styles.fmtTile, webNoOutline, { backgroundColor: inputBg, borderColor: border }]}
              >
                <FileSpreadsheet size={22} color={tokens.successTintText} />
                <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.textPrimary }}>Excel Sheet</Text>
                <Text style={{ fontSize: 11, color: tokens.textMuted }}>Full marks matrix</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Grade Band Modal */}
      <Modal visible={addBandOpen} transparent animationType="slide" onRequestClose={() => setAddBandOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border }]}>
            <View style={styles.modalHead}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
                Add Grade Band
              </Text>
              <Pressable onPress={() => setAddBandOpen(false)} style={webNoOutline}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={newGrade}
              onChangeText={setNewGrade}
              placeholder="Grade (e.g. B+)"
              placeholderTextColor={tokens.textMuted}
              style={[styles.input, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                value={newMin}
                onChangeText={setNewMin}
                keyboardType="numeric"
                placeholder="Min %"
                placeholderTextColor={tokens.textMuted}
                style={[styles.input, webNoOutline, { flex: 1, backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
              />
              <TextInput
                value={newMax}
                onChangeText={setNewMax}
                keyboardType="numeric"
                placeholder="Max %"
                placeholderTextColor={tokens.textMuted}
                style={[styles.input, webNoOutline, { flex: 1, backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
              />
            </View>
            <TextInput
              value={newRemark}
              onChangeText={setNewRemark}
              placeholder="Remark (e.g. Above Average)"
              placeholderTextColor={tokens.textMuted}
              style={[styles.input, webNoOutline, { backgroundColor: inputBg, borderColor: border, color: tokens.textPrimary }]}
            />
            <Pressable onPress={handleAddBand} style={webNoOutline}>
              <LinearGradient colors={ACTIVE_GRADIENT} style={[styles.ctaPill, { alignSelf: "flex-end", paddingHorizontal: 18 }]}>
                <Text style={styles.ctaPillText}>Add to Scale</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Student Result Breakdown Modal */}
      <Modal visible={Boolean(previewStudent)} transparent animationType="slide" onRequestClose={() => setPreviewStudent(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border, maxHeight: "82%" }]}>
            <View style={styles.modalHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }} numberOfLines={1}>
                  {previewStudent?.studentName}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                  {previewStudent?.totalObtained} / {previewStudent?.totalMax} • {previewStudent?.percentage}% • Grade {previewStudent?.grade}
                </Text>
              </View>
              <Pressable onPress={() => setPreviewStudent(null)} style={webNoOutline}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {(previewStudent?.subjects ?? []).map((s) => (
                <View key={s.paperId} style={[styles.exportRow, { backgroundColor: inputBg, borderColor: border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>{s.subjectName}</Text>
                    <Text style={{ fontSize: 11, color: tokens.textMuted }}>
                      {s.isAbsent ? "Absent" : `${s.marksObtained ?? "—"} / ${s.maxMarks}`} • {s.status}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "800", color: tokens.primary }}>{s.grade}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  filterCard: { flexDirection: "row", gap: 6, borderRadius: 18, borderWidth: 1, padding: 6 },
  selectPill: { flex: 1, borderRadius: 10, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 8, alignItems: "center" },
  selectPillText: { fontSize: 11.5, fontWeight: "700" },
  tabBar: { flexDirection: "row", alignItems: "center", borderRadius: 999, borderWidth: 1, padding: 4, gap: 4 },
  tabPress: { flex: 1, alignItems: "center", justifyContent: "center" },
  tabActiveGrad: { width: "100%", borderRadius: 999, paddingVertical: 7, paddingHorizontal: 4, alignItems: "center" },
  tabActiveText: { fontSize: 11, fontWeight: "700", color: "#FFFFFF" },
  tabInactiveText: { fontSize: 11, fontWeight: "600", paddingVertical: 7 },
  statsRow: { flexDirection: "row", gap: 6 },
  statCard: { flex: 1, borderRadius: 16, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 4, alignItems: "center", gap: 4 },
  statIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  statValue: { fontSize: 15, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "600", textAlign: "center", lineHeight: 13 },
  card: { borderRadius: 18, borderWidth: 1, padding: 14 },
  ringWrap: { width: 108, height: 108, alignItems: "center", justifyContent: "center" },
  ringCenter: { position: "absolute", alignItems: "center", justifyContent: "center" },
  distWrap: { flex: 1, borderLeftWidth: 1, paddingLeft: 10, gap: 4 },
  distRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 },
  dot: { width: 9, height: 9, borderRadius: 999 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  exportBtn: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 20, alignItems: "center", gap: 6 },
  subjCard: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1, padding: 12 },
  subjIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  gradePill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignItems: "center", justifyContent: "center" },
  exportRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 },
  infoBanner: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  ctaPill: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 13, height: 36, justifyContent: "center" },
  ctaPillText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 8, fontSize: 13, marginTop: 4 },
  bandCard: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, borderWidth: 1, padding: 12 },
  bandBadge: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  delCircle: { width: 32, height: 32, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  marksRow: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 16, borderWidth: 1, padding: 12 },
  marksInput: { width: 62, borderRadius: 10, borderWidth: 1, textAlign: "center", paddingVertical: 6, fontSize: 13, fontWeight: "800" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, borderWidth: 1, paddingHorizontal: 10, height: 38 },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  resultRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, borderRadius: 16, borderWidth: 1, padding: 12 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "flex-end", padding: 14 },
  modalCard: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 10 },
  modalHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pickerOpt: { borderRadius: 12, borderWidth: 1, padding: 12 },
  fmtTile: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 14, gap: 4 },
});
