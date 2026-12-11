import React, { useMemo, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import type {
  MobileParentDashboardData,
  MobileSessionPayload,
} from "@scholonix/mobile-shared";
import type { ParentMobileScreen } from "./parent-views";
import { useHardwareBack } from "../services/back-navigation";
import {
  STITCH_COLORS,
  STITCH_GRADIENTS,
} from "../theme/stitch-theme";

type SubjectsSubScreen = "list" | "details";
type SubjectDetailTab = "overview" | "teacher" | "syllabus" | "progress";
type SubjectTypeFilter = "ALL" | "CORE" | "OPTIONAL";

interface SubjectSummaryItem {
  name: string;
  teacherName: string;
  type: "Core Subject" | "Optional Subject";
  latestPct: number;
  grade: string;
  assessments: Array<{
    examTitle: string;
    marksObtained: number;
    maxMarks: number;
    pct: number;
    grade: string;
  }>;
  periodsPerWeek: number;
}

interface SubjectsWorkflowViewProps {
  isDark: boolean;
  session: MobileSessionPayload;
  data: MobileParentDashboardData | null;
  onNavigate: (screen: ParentMobileScreen) => void;
}

function gradeForPct(pct: number): string {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 45) return "C";
  return "D";
}

function subjectIcon(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("math")) return "🧮";
  if (lower.includes("sci")) return "🧪";
  if (lower.includes("eng")) return "📖";
  if (lower.includes("social") || lower.includes("hist") || lower.includes("geo")) return "🌍";
  if (lower.includes("hindi") || lower.includes("lang")) return "अ";
  if (lower.includes("comp") || lower.includes("code") || lower.includes("it")) return "💻";
  if (lower.includes("art")) return "🎨";
  if (lower.includes("sport") || lower.includes("phys")) return "⚽";
  return "📘";
}

export function SubjectsWorkflowView({
  isDark,
  session,
  data,
  onNavigate,
}: SubjectsWorkflowViewProps) {
  const [subScreen, setSubScreen] = useState<SubjectsSubScreen>("list");
  useHardwareBack(() => {
    if (subScreen !== "list") {
      setSubScreen("list");
      return true;
    }
    return false;
  });
  const [filter, setFilter] = useState<SubjectTypeFilter>("ALL");
  const [selectedSubjectName, setSelectedSubjectName] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<SubjectDetailTab>("overview");

  const palette = useMemo(
    () => ({
      card: "#FFFFFF",
      cardGrad: STITCH_GRADIENTS.pastelCard,
      subCard: "rgba(255, 255, 255, 0.72)",
      border: "rgba(109, 40, 217, 0.16)",
      text: "#0F172A",
      muted: "#334155",
      accent: STITCH_COLORS.gradientStart,
      accentSoft: STITCH_COLORS.cardGradStart,
      accentText: STITCH_COLORS.gradientStart,
      successBg: STITCH_COLORS.emeraldContainer,
      successText: STITCH_COLORS.emeraldAccent,
      skyBg: STITCH_COLORS.skyContainer,
      skyText: STITCH_COLORS.skyAccent,
      activeTabBg: "#FFFFFF",
      activeTabText: STITCH_COLORS.gradientStart,
    }),
    [],
  );

  const child = data?.selectedChild;
  const classLabel = child ? `${child.grade} – Section ${child.section}` : "Current Class";

  const subjects = useMemo<SubjectSummaryItem[]>(() => {
    const map = new Map<
      string,
      {
        name: string;
        teacherName: string;
        periodsPerWeek: number;
        assessments: SubjectSummaryItem["assessments"];
      }
    >();

    for (const slot of data?.timetableSlots ?? []) {
      const existing = map.get(slot.subjectName);
      if (existing) {
        existing.periodsPerWeek += 1;
        if (slot.teacherName && existing.teacherName === "Subject Faculty") {
          existing.teacherName = slot.teacherName;
        }
      } else {
        map.set(slot.subjectName, {
          name: slot.subjectName,
          teacherName: slot.teacherName || "Subject Faculty",
          periodsPerWeek: 1,
          assessments: [],
        });
      }
    }

    for (const res of data?.examResults ?? []) {
      const subjName = res.subjectName || "Subject";
      const existing = map.get(subjName) ?? {
        name: subjName,
        teacherName: "Subject Faculty",
        periodsPerWeek: 0,
        assessments: [] as SubjectSummaryItem["assessments"],
      };
      const max = res.maxMarks || 100;
      const obt = res.marksObtained || 0;
      const pct = max > 0 ? Math.round((obt / max) * 100) : 0;
      existing.assessments.push({
        examTitle: res.examTitle || "Term Exam",
        marksObtained: obt,
        maxMarks: max,
        pct,
        grade: res.grade || gradeForPct(pct),
      });
      map.set(subjName, existing);
    }

    return Array.from(map.values()).map((entry) => {
      const lower = entry.name.toLowerCase();
      const isOptional =
        lower.includes("art") ||
        lower.includes("craft") ||
        lower.includes("music") ||
        lower.includes("physical") ||
        lower.includes("club");
      const avgPct =
        entry.assessments.length > 0
          ? Math.round(
              entry.assessments.reduce((sum, a) => sum + a.pct, 0) /
                entry.assessments.length,
            )
          : 0;
      return {
        name: entry.name,
        teacherName: entry.teacherName,
        type: isOptional ? "Optional Subject" : "Core Subject",
        latestPct: avgPct,
        grade: entry.assessments.length > 0 ? gradeForPct(avgPct) : "—",
        assessments: entry.assessments,
        periodsPerWeek: entry.periodsPerWeek,
      };
    });
  }, [data?.examResults, data?.timetableSlots]);

  const counts = useMemo(() => {
    const core = subjects.filter((s) => s.type === "Core Subject").length;
    const optional = subjects.filter((s) => s.type === "Optional Subject").length;
    return { all: subjects.length, core, optional };
  }, [subjects]);

  const filteredSubjects = useMemo(() => {
    if (filter === "CORE") return subjects.filter((s) => s.type === "Core Subject");
    if (filter === "OPTIONAL") return subjects.filter((s) => s.type === "Optional Subject");
    return subjects;
  }, [filter, subjects]);

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.name === selectedSubjectName) ?? subjects[0] ?? null,
    [selectedSubjectName, subjects],
  );

  // SCREEN 1: Subjects List
  if (subScreen === "list") {
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.heroCard}
        >
          <View style={styles.heroIconWrap}>
            <MaterialIcons name="menu-book" size={26} color={STITCH_COLORS.neonCyan} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{classLabel}</Text>
            <Text style={styles.heroSub}>
              {subjects.length} Subjects · {session.school.name}
            </Text>
          </View>
        </LinearGradient>

        <LinearGradient
          colors={palette.cardGrad}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[styles.tabRow, { borderColor: palette.border }]}
        >
          {(
            [
              { id: "ALL", label: `All (${counts.all})` },
              { id: "CORE", label: `Core (${counts.core})` },
              { id: "OPTIONAL", label: `Optional (${counts.optional})` },
            ] as const
          ).map((t) => {
            const active = filter === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setFilter(t.id)}
                style={[
                  styles.tabPill,
                  active && {
                    backgroundColor: palette.activeTabBg,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.activeTabText : palette.muted,
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {filteredSubjects.length === 0 ? (
          <LinearGradient
            colors={palette.cardGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: palette.border }]}
          >
            <Text style={{ color: palette.muted, fontSize: 13 }}>
              No subjects found in this category yet.
            </Text>
          </LinearGradient>
        ) : (
          filteredSubjects.map((subj) => (
            <Pressable
              key={subj.name}
              onPress={() => {
                setSelectedSubjectName(subj.name);
                setDetailTab("overview");
                setSubScreen("details");
              }}
              style={({ pressed }) => [pressed && { opacity: 0.88 }]}
            >
              <LinearGradient
                colors={palette.cardGrad}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.subjectRow, { borderColor: palette.border }]}
              >
                <View style={[styles.iconBox, { backgroundColor: palette.subCard }]}>
                  <Text style={{ fontSize: 20 }}>{subjectIcon(subj.name)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontWeight: "800", fontSize: 14 }}>
                    {subj.name}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 12 }}>
                    {subj.type} · {subj.teacherName}
                  </Text>
                </View>
                <View style={[styles.gradePill, { backgroundColor: palette.successBg }]}>
                  <Text style={{ color: palette.successText, fontWeight: "800", fontSize: 12 }}>
                    {subj.grade}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={palette.muted} />
              </LinearGradient>
            </Pressable>
          ))
        )}
      </View>
    );
  }

  // SCREEN 2-5: Subject Details (Overview / Teacher / Syllabus / Progress)
  if (!selectedSubject) {
    return (
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={{ color: palette.muted }}>Subject details unavailable.</Text>
      </View>
    );
  }

  const subjectHomework = (data?.homework ?? []).filter(
    (h) => (h.subjectName || "").toLowerCase() === selectedSubject.name.toLowerCase(),
  );

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={STITCH_GRADIENTS.cta}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.heroCard}
      >
        <View style={styles.heroIconWrap}>
          <Text style={{ fontSize: 24 }}>{subjectIcon(selectedSubject.name)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>{selectedSubject.name}</Text>
          <Text style={styles.heroSub}>
            {selectedSubject.type} · {classLabel}
          </Text>
        </View>
      </LinearGradient>

      {/* 4 Sub-Tabs */}
      <LinearGradient
        colors={palette.cardGrad}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={[styles.tabRow, { borderColor: palette.border }]}
      >
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "teacher", label: "Teacher" },
            { id: "syllabus", label: "Syllabus" },
            { id: "progress", label: "Progress" },
          ] as const
        ).map((tab) => {
          const active = detailTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setDetailTab(tab.id)}
              style={[
                styles.tabPill,
                active && {
                  backgroundColor: palette.activeTabBg,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? palette.activeTabText : palette.muted,
                  fontSize: 11.5,
                  fontWeight: "700",
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {/* TAB 1: Overview */}
      {detailTab === "overview" && (
        <View style={{ gap: 12 }}>
          <LinearGradient
            colors={palette.cardGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: palette.border }]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Subject Information</Text>
            {[
              { label: "Class", value: classLabel },
              { label: "Subject Type", value: selectedSubject.type },
              { label: "Weekly Periods", value: String(selectedSubject.periodsPerWeek || "—") },
              { label: "Passing Marks", value: "33%" },
            ].map((row, idx, arr) => (
              <View
                key={row.label}
                style={[
                  styles.infoRow,
                  idx < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.border },
                ]}
              >
                <Text style={{ color: palette.muted, fontSize: 13 }}>{row.label}</Text>
                <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13 }}>
                  {row.value}
                </Text>
              </View>
            ))}
          </LinearGradient>

          <View style={styles.kpiRow}>
            <View style={[styles.kpiBox, { backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.border }]}>
              <Text style={{ color: palette.accentText, fontSize: 20, fontWeight: "900" }}>
                {selectedSubject.grade}
              </Text>
              <Text style={{ color: palette.muted, fontSize: 11, fontWeight: "600" }}>Current Grade</Text>
            </View>
            <View style={[styles.kpiBox, { backgroundColor: palette.successBg, borderWidth: 1, borderColor: palette.border }]}>
              <Text style={{ color: palette.successText, fontSize: 20, fontWeight: "900" }}>
                {selectedSubject.assessments.length > 0 ? `${selectedSubject.latestPct}%` : "—"}
              </Text>
              <Text style={{ color: palette.muted, fontSize: 11, fontWeight: "600" }}>Marks Score</Text>
            </View>
            <View style={[styles.kpiBox, { backgroundColor: palette.skyBg, borderWidth: 1, borderColor: palette.border }]}>
              <Text style={{ color: palette.skyText, fontSize: 20, fontWeight: "900" }}>
                {selectedSubject.assessments.length}
              </Text>
              <Text style={{ color: palette.muted, fontSize: 11, fontWeight: "600" }}>Assessments</Text>
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => setDetailTab("syllabus")}
              style={[styles.quickBtn, { backgroundColor: palette.subCard, borderColor: palette.border }]}
            >
              <MaterialIcons name="description" size={18} color={palette.accentText} />
              <Text style={{ color: palette.text, fontSize: 11, fontWeight: "700" }}>Syllabus</Text>
            </Pressable>
            <Pressable
              onPress={() => onNavigate("resources")}
              style={[styles.quickBtn, { backgroundColor: palette.subCard, borderColor: palette.border }]}
            >
              <MaterialIcons name="library-books" size={18} color={palette.skyText} />
              <Text style={{ color: palette.text, fontSize: 11, fontWeight: "700" }}>Study Material</Text>
            </Pressable>
            <Pressable
              onPress={() => setDetailTab("progress")}
              style={[styles.quickBtn, { backgroundColor: palette.subCard, borderColor: palette.border }]}
            >
              <MaterialIcons name="insights" size={18} color={palette.successText} />
              <Text style={{ color: palette.text, fontSize: 11, fontWeight: "700" }}>Progress</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* TAB 2: Subject Teacher */}
      {detailTab === "teacher" && (
        <View style={{ gap: 12 }}>
          <LinearGradient
            colors={palette.cardGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: palette.border, gap: 10 }]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Subject Teacher</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <LinearGradient
                colors={STITCH_GRADIENTS.cta}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.avatarCircle}
              >
                <Text style={{ color: "#FFFFFF", fontSize: 18, fontWeight: "800" }}>
                  {selectedSubject.teacherName.slice(0, 1).toUpperCase()}
                </Text>
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontWeight: "800", fontSize: 15 }}>
                  {selectedSubject.teacherName}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>
                  Faculty – {selectedSubject.name}
                </Text>
                <Text style={{ color: palette.successText, fontSize: 11, fontWeight: "700" }}>
                  ● Active
                </Text>
              </View>
              <Pressable
                onPress={() => onNavigate("support")}
                style={[styles.iconBtn, { backgroundColor: palette.accentSoft }]}
              >
                <MaterialIcons name="chat" size={18} color={palette.accentText} />
              </Pressable>
            </View>
          </LinearGradient>

          <LinearGradient
            colors={palette.cardGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: palette.border }]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Teacher Information</Text>
            <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 22 }}>
              🏫 School: {session.school.name}{"\n"}
              🕒 Office Hours: Mon – Fri, 10:00 AM – 04:00 PM{"\n"}
              📅 PTM Schedule: Check Notices &amp; Events
            </Text>
            <Pressable
              onPress={() => void Linking.openURL(`mailto:support@scholonix.edu.in`).catch(() => {})}
              style={[styles.outlineBtn, { borderColor: palette.accent, backgroundColor: palette.accentSoft, marginTop: 8 }]}
            >
              <Text style={{ color: palette.accentText, fontWeight: "800", fontSize: 12 }}>
                ✉️ Contact Faculty via School Desk
              </Text>
            </Pressable>
          </LinearGradient>
        </View>
      )}

      {/* TAB 3: Syllabus & Homework */}
      {detailTab === "syllabus" && (
        <View style={{ gap: 12 }}>
          <LinearGradient
            colors={palette.cardGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: palette.border }]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              {selectedSubject.name} Syllabus &amp; Topics
            </Text>
            <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 19 }}>
              Study materials, notes, worksheets, and video lessons for {selectedSubject.name} are available in the Study Materials library.
            </Text>
            <Pressable
              onPress={() => onNavigate("resources")}
              style={[styles.outlineBtn, { borderColor: palette.accent, backgroundColor: palette.accentSoft, marginTop: 8 }]}
            >
              <Text style={{ color: palette.accentText, fontWeight: "800", fontSize: 12 }}>
                📚 Open {selectedSubject.name} Study Materials
              </Text>
            </Pressable>
          </LinearGradient>

          <LinearGradient
            colors={palette.cardGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: palette.border }]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Subject Homework ({subjectHomework.length})
            </Text>
            {subjectHomework.length === 0 ? (
              <Text style={{ color: palette.muted, fontSize: 12 }}>
                No active homework assigned for {selectedSubject.name}.
              </Text>
            ) : (
              subjectHomework.map((hw) => (
                <Pressable
                  key={hw.id}
                  onPress={() => onNavigate("homework")}
                  style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: palette.border }]}
                >
                  <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13, flex: 1 }}>
                    {hw.title}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 11 }}>{hw.status}</Text>
                </Pressable>
              ))
            )}
          </LinearGradient>
        </View>
      )}

      {/* TAB 4: Academic Progress */}
      {detailTab === "progress" && (
        <View style={{ gap: 12 }}>
          <LinearGradient
            colors={palette.cardGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: palette.border }]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Subject Performance</Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
              <View style={[styles.kpiBox, { backgroundColor: palette.successBg, borderWidth: 1, borderColor: palette.border }]}>
                <Text style={{ color: palette.successText, fontSize: 20, fontWeight: "900" }}>
                  {selectedSubject.assessments.length > 0 ? `${selectedSubject.latestPct}%` : "—"}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 11, fontWeight: "600" }}>Overall Score</Text>
              </View>
              <View style={[styles.kpiBox, { backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.border }]}>
                <Text style={{ color: palette.accentText, fontSize: 20, fontWeight: "900" }}>
                  {selectedSubject.grade}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 11, fontWeight: "600" }}>Current Grade</Text>
              </View>
            </View>
          </LinearGradient>

          <LinearGradient
            colors={palette.cardGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: palette.border }]}
          >
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Assessment Details</Text>
            {selectedSubject.assessments.length === 0 ? (
              <Text style={{ color: palette.muted, fontSize: 12 }}>
                No published assessment marks yet for {selectedSubject.name}.
              </Text>
            ) : (
              selectedSubject.assessments.map((a, idx) => (
                <View
                  key={`${a.examTitle}-${idx}`}
                  style={[
                    styles.infoRow,
                    idx < selectedSubject.assessments.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: palette.text, fontWeight: "700", fontSize: 13, flex: 1 }}>
                    {a.examTitle}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 12, width: 72, textAlign: "right" }}>
                    {a.marksObtained}/{a.maxMarks}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 12, width: 46, textAlign: "right" }}>
                    {a.pct}%
                  </Text>
                  <Text style={{ color: palette.accentText, fontWeight: "800", fontSize: 12, width: 32, textAlign: "right" }}>
                    {a.grade}
                  </Text>
                </View>
              ))
            )}
          </LinearGradient>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12, paddingBottom: 16 },
  heroCard: {
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.35)",
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2 },
  tabRow: {
    flexDirection: "row",
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 8,
    alignItems: "center",
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  subjectRow: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  gradePill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  backBtn: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
  },
  kpiRow: { flexDirection: "row", gap: 8 },
  kpiBox: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
  },
  quickBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: "center",
    gap: 4,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
});
