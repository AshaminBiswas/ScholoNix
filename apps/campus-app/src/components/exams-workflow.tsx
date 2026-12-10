import React, { useMemo, useState } from "react";
import { Linking, Pressable, Share, StyleSheet, Text, View } from "react-native";
import type { MobileParentDashboardData, MobileSessionPayload } from "@scholonix/mobile-shared";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";

type ExamsSubScreen = "hub" | "schedule" | "results" | "performance" | "report_card" | "admit_card";
type ScheduleFilter = "UPCOMING" | "ONGOING" | "COMPLETED";

interface ExamsWorkflowProps {
  isDark: boolean;
  apiBaseUrl: string;
  session: MobileSessionPayload;
  data: MobileParentDashboardData | null;
}

function computeOverallGrade(pct: number): string {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 45) return "C";
  return "D";
}

export function ExamsWorkflowView({
  isDark,
  apiBaseUrl,
  session,
  data,
}: ExamsWorkflowProps) {
  const [subScreen, setSubScreen] = useState<ExamsSubScreen>("hub");
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilter>("UPCOMING");
  const [perfTab, setPerfTab] = useState<"overview" | "trend" | "comparison">("overview");
  const [selectedExamTitle, setSelectedExamTitle] = useState<string>("");

  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const schedules = data?.publishedExamSchedules ?? [];
  const results = data?.examResults ?? [];
  const child = data?.selectedChild;

  const examTitles = useMemo(() => {
    const set = new Set<string>();
    for (const r of results) {
      if (r.examTitle) set.add(r.examTitle);
    }
    return Array.from(set);
  }, [results]);

  const activeExamTitle = selectedExamTitle || examTitles[0] || "Term Examination";
  const activeResults = useMemo(
    () =>
      results.filter((r) =>
        examTitles.length > 0 ? r.examTitle === activeExamTitle : true,
      ),
    [activeExamTitle, examTitles.length, results],
  );

  const summary = useMemo(() => {
    let totalMax = 0;
    let totalObtained = 0;
    const dist = { "A+": 0, A: 0, "B+": 0, B: 0, C: 0 };
    for (const r of activeResults) {
      const max = r.maxMarks ?? 100;
      const obt = r.marksObtained ?? 0;
      totalMax += max;
      totalObtained += obt;
      const pct = max > 0 ? (obt / max) * 100 : 0;
      if (pct >= 90) dist["A+"] += 1;
      else if (pct >= 80) dist.A += 1;
      else if (pct >= 70) dist["B+"] += 1;
      else if (pct >= 60) dist.B += 1;
      else dist.C += 1;
    }
    const pct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
    return {
      totalMax,
      totalObtained,
      pct,
      grade: computeOverallGrade(pct),
      dist,
    };
  }, [activeResults]);

  const filteredSchedules = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return schedules.filter((ex) => {
      if (scheduleFilter === "UPCOMING") return ex.startDate >= today;
      if (scheduleFilter === "ONGOING") return ex.startDate <= today && ex.endDate >= today;
      return ex.endDate < today;
    });
  }, [scheduleFilter, schedules]);

  const openPdfUrl = (path: string) => {
    const root = apiBaseUrl.replace(/\/+$/, "");
    void Linking.openURL(`${root}${path}`).catch(() => {});
  };

  // SCREEN 1: Examinations Hub (Stitch Gradient Design)
  if (subScreen === "hub") {
    const tiles: Array<{
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      target: ExamsSubScreen;
    }> = [
      { label: "Exam Schedule", icon: "calendar-month", color: STITCH_COLORS.gradientStart, target: "schedule" },
      { label: "Admit Card", icon: "badge", color: STITCH_COLORS.skyAccent, target: "admit_card" },
      { label: "Results", icon: "bar-chart", color: STITCH_COLORS.emeraldAccent, target: "results" },
      { label: "Report Card", icon: "description", color: STITCH_COLORS.amberAccent, target: "report_card" },
      { label: "Performance", icon: "trending-up", color: STITCH_COLORS.gradientStart, target: "performance" },
      { label: "Past Results", icon: "history", color: STITCH_COLORS.roseAccent, target: "results" },
    ];

    return (
      <View style={{ gap: 16 }}>
        {/* Glowing Gradient Examinations Hero Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.heroTitle}>Examinations</Text>
            <Text style={styles.heroSub}>
              Track your exams, view results and download report cards.
            </Text>
          </View>
          <MaterialIcons name="fact-check" size={36} color={STITCH_COLORS.neonCyan} />
        </LinearGradient>

        {/* 3x2 Bento Exam Modules */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => setSubScreen(t.target)}
              style={{ width: "31%", flexGrow: 1, minWidth: 96 }}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  paddingVertical: 14,
                  paddingHorizontal: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <MaterialIcons name={t.icon} size={26} color={t.color} />
                <Text
                  style={{ fontSize: 11, fontWeight: "700", color: "#0F172A", textAlign: "center" }}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        {/* Upcoming Exams */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>
              Upcoming Exams
            </Text>
            <Pressable onPress={() => setSubScreen("schedule")}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#FFFFFF" }}>View All</Text>
            </Pressable>
          </View>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              overflow: "hidden",
            }}
          >
            {schedules.length > 0 ? (
              schedules.slice(0, 4).map((ex, idx) => (
                <Pressable
                  key={ex.id}
                  onPress={() => setSubScreen("schedule")}
                  style={{
                    padding: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                    <MaterialIcons
                      name={idx % 2 === 0 ? "science" : "functions"}
                      size={26}
                      color={idx % 2 === 0 ? STITCH_COLORS.amberAccent : STITCH_COLORS.gradientStart}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                        {ex.title}
                      </Text>
                      <Text
                        style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}
                        numberOfLines={1}
                      >
                        {ex.startDate} to {ex.endDate}
                      </Text>
                    </View>
                  </View>
                  <MaterialIcons name="chevron-right" size={22} color="#334155" />
                </Pressable>
              ))
            ) : (
              <View style={{ padding: 16 }}>
                <Text style={{ fontSize: 12, color: "#334155" }}>
                  No upcoming exams scheduled yet.
                </Text>
              </View>
            )}
          </LinearGradient>
        </View>
      </View>
    );
  }

  // SCREEN 2: Exam Schedule (Stitch Gradient Design)
  if (subScreen === "schedule") {
    const subjectIconMeta = (subject: string, idx: number): {
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
    } => {
      const s = subject.toLowerCase();
      if (s.includes("math")) return { icon: "functions", color: STITCH_COLORS.gradientStart };
      if (s.includes("sci")) return { icon: "science", color: STITCH_COLORS.amberAccent };
      if (s.includes("eng")) return { icon: "menu-book", color: STITCH_COLORS.skyAccent };
      if (s.includes("social") || s.includes("hist") || s.includes("geo"))
        return { icon: "public", color: STITCH_COLORS.emeraldAccent };
      if (s.includes("hindi") || s.includes("lang") || s.includes("sans"))
        return { icon: "translate", color: STITCH_COLORS.roseAccent };
      if (s.includes("comp") || s.includes("it"))
        return { icon: "computer", color: STITCH_COLORS.gradientStart };
      const palette: Array<{ icon: keyof typeof MaterialIcons.glyphMap; color: string }> = [
        { icon: "science", color: STITCH_COLORS.amberAccent },
        { icon: "functions", color: STITCH_COLORS.gradientStart },
        { icon: "menu-book", color: STITCH_COLORS.skyAccent },
        { icon: "public", color: STITCH_COLORS.emeraldAccent },
      ];
      return palette[idx % palette.length];
    };

    return (
      <View style={{ gap: 14 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Exam Schedule</Text>
          {schedules[0] ? (
            <Pressable
              onPress={() =>
                openPdfUrl(`/api/school/exams/timetable/pdf?examId=${encodeURIComponent(schedules[0]!.id)}`)
              }
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                borderWidth: 1,
                borderColor: "rgba(157, 77, 255, 0.45)",
                alignItems: "center",
                justifyContent: "center",
              }}
              accessibilityLabel="Download schedule"
            >
              <MaterialIcons name="download" size={20} color="#FFFFFF" />
            </Pressable>
          ) : (
            <View style={{ width: 38 }} />
          )}
        </View>

        {/* 3-Tab Segmented Control */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "UPCOMING", label: "Upcoming" },
              { id: "ONGOING", label: "Ongoing" },
              { id: "COMPLETED", label: "Completed" },
            ] as const
          ).map((f) => {
            const active = scheduleFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setScheduleFilter(f.id)}
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {filteredSchedules.length > 0 ? (
          filteredSchedules.map((exam) => (
            <View key={exam.id} style={{ gap: 12 }}>
              {/* Term Hero Banner */}
              <LinearGradient
                colors={STITCH_GRADIENTS.cta}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={{
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.5)",
                  padding: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <MaterialIcons name="calendar-month" size={28} color={STITCH_COLORS.neonCyan} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroTitle}>{exam.title}</Text>
                  <Text style={[styles.heroSub, { fontVariant: ["tabular-nums"] }]}>
                    {exam.startDate} – {exam.endDate}
                  </Text>
                </View>
              </LinearGradient>

              {/* Exam Datesheet List */}
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  overflow: "hidden",
                }}
              >
                {(exam.papers ?? []).length > 0 ? (
                  (exam.papers ?? []).map((p, idx) => {
                    const meta = subjectIconMeta(p.subjectName, idx);
                    return (
                      <Pressable
                        key={`${p.subjectName}-${idx}`}
                        onPress={() => setSubScreen("admit_card")}
                        style={{
                          padding: 12,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          borderTopWidth: idx > 0 ? 1 : 0,
                          borderTopColor: "rgba(148, 163, 184, 0.4)",
                        }}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                          <MaterialIcons name={meta.icon} size={26} color={meta.color} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                              {p.subjectName}
                            </Text>
                            <Text
                              style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}
                              numberOfLines={1}
                            >
                              {p.examDate}
                              {p.startTime ? ` • ${p.startTime}` : ""}
                            </Text>
                          </View>
                        </View>
                        <MaterialIcons name="chevron-right" size={22} color="#334155" />
                      </Pressable>
                    );
                  })
                ) : (
                  <View style={{ padding: 14 }}>
                    <Text style={{ fontSize: 12, color: "#334155" }}>
                      Paper-wise datesheet will appear once published.
                    </Text>
                  </View>
                )}
              </LinearGradient>
            </View>
          ))
        ) : (
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 16,
            }}
          >
            <Text style={{ fontSize: 12, color: "#334155" }}>
              No {scheduleFilter.toLowerCase()} exams found.
            </Text>
          </LinearGradient>
        )}
      </View>
    );
  }

  // ADMIT CARD SCREEN
  if (subScreen === "admit_card") {
    const firstExam = schedules[0];
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Admit Card (Hall Ticket)</Text>
        </Pressable>
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>
            {firstExam?.title || "School Examination Hall Ticket"}
          </Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            Student: {child?.studentName || session.user.name} ·{" "}
            {child ? `${child.grade} - ${child.section}` : session.school.name}
          </Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            Admission No: {child?.admissionNumber || "—"} · Roll No: {child?.rollNumber || "—"}
          </Text>
          {firstExam && child ? (
            <Pressable
              onPress={() =>
                openPdfUrl(
                  `/api/school/exams/admit-cards/pdf?examId=${encodeURIComponent(firstExam.id)}&studentId=${encodeURIComponent(child.id)}`,
                )
              }
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>⬇️  Download Admit Card PDF</Text>
            </Pressable>
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>
              Hall ticket PDF will be available once an exam schedule is published.
            </Text>
          )}
        </View>
      </View>
    );
  }

  // SCREEN 3: Results
  // SCREEN 3: Results (Stitch Gradient Design)
  if (subScreen === "results") {
    const subjectIconMeta = (subject: string, idx: number): {
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
    } => {
      const s = subject.toLowerCase();
      if (s.includes("math")) return { icon: "functions", color: STITCH_COLORS.gradientStart };
      if (s.includes("sci")) return { icon: "science", color: STITCH_COLORS.amberAccent };
      if (s.includes("eng")) return { icon: "menu-book", color: STITCH_COLORS.skyAccent };
      if (s.includes("social") || s.includes("hist") || s.includes("geo"))
        return { icon: "public", color: STITCH_COLORS.emeraldAccent };
      if (s.includes("hindi") || s.includes("lang") || s.includes("sans"))
        return { icon: "translate", color: STITCH_COLORS.roseAccent };
      if (s.includes("comp") || s.includes("it"))
        return { icon: "computer", color: STITCH_COLORS.gradientStart };
      const palette: Array<{ icon: keyof typeof MaterialIcons.glyphMap; color: string }> = [
        { icon: "functions", color: STITCH_COLORS.gradientStart },
        { icon: "science", color: STITCH_COLORS.amberAccent },
        { icon: "menu-book", color: STITCH_COLORS.skyAccent },
        { icon: "public", color: STITCH_COLORS.emeraldAccent },
      ];
      return palette[idx % palette.length];
    };

    const cycleExam = () => {
      if (examTitles.length <= 1) return;
      const curIdx = examTitles.indexOf(activeExamTitle);
      const nextIdx = (curIdx + 1) % examTitles.length;
      setSelectedExamTitle(examTitles[nextIdx]!);
    };

    return (
      <View style={{ gap: 14 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Results</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Exam Selector Pill */}
        <Pressable onPress={cycleExam}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              borderRadius: 999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              paddingHorizontal: 16,
              paddingVertical: 10,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <MaterialIcons name="calendar-today" size={20} color={STITCH_COLORS.gradientStart} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                {activeExamTitle}
              </Text>
            </View>
            <MaterialIcons name="expand-more" size={22} color="#334155" />
          </LinearGradient>
        </Pressable>

        {/* Glowing Gradient Overall Result Hero Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <MaterialIcons name="emoji-events" size={36} color={STITCH_COLORS.neonCyan} />
            <View>
              <Text style={styles.heroSub}>Overall Result</Text>
              <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] }}>
                {summary.pct}%
              </Text>
            </View>
          </View>
          <View
            style={{
              backgroundColor: STITCH_COLORS.emeraldContainer,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 5,
            }}
          >
            <Text style={{ color: STITCH_COLORS.emeraldAccent, fontSize: 12, fontWeight: "700" }}>
              {summary.grade} Grade
            </Text>
          </View>
        </LinearGradient>

        {/* 3-Column Metrics Summary */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 11, color: "#334155", fontWeight: "600" }}>Total Marks</Text>
            <Text style={{ fontSize: 16, fontWeight: "800", color: "#0F172A", fontVariant: ["tabular-nums"], marginTop: 2 }}>
              {summary.totalMax}
            </Text>
          </LinearGradient>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 11, color: "#334155", fontWeight: "600" }}>Obtained</Text>
            <Text style={{ fontSize: 16, fontWeight: "800", color: "#0F172A", fontVariant: ["tabular-nums"], marginTop: 2 }}>
              {summary.totalObtained}
            </Text>
          </LinearGradient>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 11, color: "#334155", fontWeight: "600" }}>Percentage</Text>
            <Text style={{ fontSize: 16, fontWeight: "800", color: STITCH_COLORS.gradientStart, fontVariant: ["tabular-nums"], marginTop: 2 }}>
              {summary.pct}%
            </Text>
          </LinearGradient>
        </View>

        {/* Subject-wise Marks */}
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
            Subject-wise Marks
          </Text>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              overflow: "hidden",
            }}
          >
            {activeResults.length > 0 ? (
              activeResults.map((r, idx) => {
                const subjName = r.subjectName || r.examTitle || "Subject";
                const meta = subjectIconMeta(subjName, idx);
                const gradeLabel =
                  r.grade || computeOverallGrade(((r.marksObtained ?? 0) / (r.maxMarks ?? 100)) * 100);
                return (
                  <View
                    key={`${subjName}-${idx}`}
                    style={{
                      padding: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      borderTopWidth: idx > 0 ? 1 : 0,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                      <MaterialIcons name={meta.icon} size={22} color={meta.color} />
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", flex: 1 }} numberOfLines={1}>
                        {subjName}
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                        {r.marksObtained ?? "—"} / {r.maxMarks ?? 100}
                      </Text>
                      <View
                        style={{
                          minWidth: 32,
                          alignItems: "center",
                          borderRadius: 999,
                          backgroundColor: STITCH_COLORS.emeraldContainer,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: STITCH_COLORS.emeraldAccent }}>
                          {gradeLabel}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })
            ) : (
              <View style={{ padding: 16 }}>
                <Text style={{ fontSize: 12, color: "#334155" }}>No published marks yet.</Text>
              </View>
            )}
          </LinearGradient>
        </View>
      </View>
    );
  }

  // SCREEN 4: Performance
  // SCREEN 4: Performance (Stitch Gradient Design)
  if (subScreen === "performance") {
    const examComparisons = examTitles.map((title) => {
      const rows = results.filter((r) => r.examTitle === title);
      let maxSum = 0;
      let obtSum = 0;
      for (const r of rows) {
        maxSum += r.maxMarks ?? 100;
        obtSum += r.marksObtained ?? 0;
      }
      const examPct = maxSum > 0 ? Math.round((obtSum / maxSum) * 1000) / 10 : 0;
      return { title, pct: examPct };
    });

    const curCompIdx = examComparisons.findIndex((e) => e.title === activeExamTitle);
    const prevExam =
      curCompIdx >= 0 && curCompIdx + 1 < examComparisons.length
        ? examComparisons[curCompIdx + 1]
        : curCompIdx > 0
          ? examComparisons[curCompIdx - 1]
          : null;
    const delta = prevExam ? Math.round((summary.pct - prevExam.pct) * 10) / 10 : null;

    return (
      <View style={{ gap: 14 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Performance</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* 3-Tab Segmented Control */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "trend", label: "Subject Trend" },
              { id: "comparison", label: "Comparison" },
            ] as const
          ).map((t) => {
            const active = perfTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setPerfTab(t.id)}
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                  }}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Overall Performance & Grade Distribution Card */}
        {perfTab === "overview" && (
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 16,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <MaterialIcons name="bar-chart" size={24} color={STITCH_COLORS.gradientStart} />
              <View>
                <Text style={{ fontSize: 15, fontWeight: "700", color: "#0F172A" }}>
                  Your Performance
                </Text>
                <Text style={{ fontSize: 12, color: "#334155" }}>{activeExamTitle}</Text>
              </View>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <View
                style={{
                  width: 94,
                  height: 94,
                  borderRadius: 47,
                  borderWidth: 9,
                  borderColor: STITCH_COLORS.emeraldAccent,
                  backgroundColor: "rgba(255, 255, 255, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontSize: 17, fontWeight: "800", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {summary.pct}%
                </Text>
                <Text style={{ fontSize: 10, fontWeight: "600", color: "#334155" }}>Overall</Text>
              </View>

              <View style={{ flex: 1, gap: 6 }}>
                {[
                  { label: "A+ (90–100)", count: summary.dist["A+"], color: STITCH_COLORS.emeraldAccent },
                  { label: "A (80–89)", count: summary.dist.A, color: STITCH_COLORS.skyAccent },
                  { label: "B+ (70–79)", count: summary.dist["B+"], color: STITCH_COLORS.amberAccent },
                  { label: "B / C (<70)", count: summary.dist.B + summary.dist.C, color: STITCH_COLORS.roseAccent },
                ].map((row) => (
                  <View key={row.label} style={styles.rowBetween}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: row.color }} />
                      <Text style={{ fontSize: 12, color: "#334155" }}>{row.label}</Text>
                    </View>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                      {row.count}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </LinearGradient>
        )}

        {/* Subject Performance / Comparison Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 10,
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: "700", color: "#0F172A" }}>
            {perfTab === "comparison" ? "Exam Comparison" : "Subject Performance"}
          </Text>

          {perfTab === "comparison" ? (
            examComparisons.length > 0 ? (
              examComparisons.map((ex) => (
                <View key={ex.title} style={{ gap: 5 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }}>{ex.title}</Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart, fontVariant: ["tabular-nums"] }}>
                      {ex.pct}%
                    </Text>
                  </View>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: "rgba(255, 255, 255, 0.7)", overflow: "hidden" }}>
                    <LinearGradient
                      colors={[STITCH_COLORS.gradientStart, STITCH_COLORS.neonCyan]}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={{ height: 8, borderRadius: 4, width: `${Math.min(100, Math.round(ex.pct))}%` }}
                    />
                  </View>
                </View>
              ))
            ) : (
              <Text style={{ fontSize: 12, color: "#334155" }}>No exam terms to compare yet.</Text>
            )
          ) : activeResults.length > 0 ? (
            activeResults.map((r, idx) => {
              const subjPct = Math.min(
                100,
                Math.round(((r.marksObtained ?? 0) / Math.max(1, r.maxMarks ?? 100)) * 100),
              );
              return (
                <View key={`${r.subjectName ?? idx}`} style={{ gap: 5 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }}>
                      {r.subjectName || r.examTitle}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart, fontVariant: ["tabular-nums"] }}>
                      {subjPct}%
                    </Text>
                  </View>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: "rgba(255, 255, 255, 0.7)", overflow: "hidden" }}>
                    <LinearGradient
                      colors={[STITCH_COLORS.gradientStart, STITCH_COLORS.neonCyan]}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={{ height: 8, borderRadius: 4, width: `${subjPct}%` }}
                    />
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={{ fontSize: 12, color: "#334155" }}>No subject performance data yet.</Text>
          )}
        </LinearGradient>

        {/* Improvement Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 14,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
            <MaterialIcons name="trending-up" size={26} color={STITCH_COLORS.gradientStart} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }}>Improvement</Text>
              <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }} numberOfLines={1}>
                {prevExam ? `vs. ${prevExam.title} (${prevExam.pct}%)` : `Current Term (${activeExamTitle})`}
              </Text>
            </View>
          </View>
          <View
            style={{
              backgroundColor: delta !== null && delta < 0 ? STITCH_COLORS.amberContainer : STITCH_COLORS.emeraldContainer,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color: delta !== null && delta < 0 ? STITCH_COLORS.amberAccent : STITCH_COLORS.emeraldAccent,
                fontVariant: ["tabular-nums"],
              }}
            >
              {delta !== null
                ? `${delta >= 0 ? "+" : ""}${delta}% ${delta >= 0 ? "↑" : "↓"}`
                : `${summary.grade} Grade`}
            </Text>
          </View>
        </LinearGradient>
      </View>
    );
  }

  // SCREEN 5: Report Card (Stitch Gradient Design)
  const studentDisplayName = child?.studentName || session.user.name;
  const studentInitials = studentDisplayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "S";

  return (
    <View style={{ gap: 14 }}>
      {/* Contextual Header */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable
          onPress={() => setSubScreen("hub")}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            borderWidth: 1,
            borderColor: "rgba(157, 77, 255, 0.45)",
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityLabel="Go back"
        >
          <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Report Card</Text>
        <Pressable
          onPress={() => {
            if (child?.id) {
              openPdfUrl(`/api/school/exams/report-card/pdf?studentId=${encodeURIComponent(child.id)}`);
            } else {
              void Share.share({
                message: `${session.school.name} Report Card — ${studentDisplayName} (${activeExamTitle}): ${summary.pct}% (${summary.grade})`,
              }).catch(() => {});
            }
          }}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            borderWidth: 1,
            borderColor: "rgba(157, 77, 255, 0.45)",
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityLabel="Download report card"
        >
          <MaterialIcons name="download" size={20} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* Official Report Card Sheet */}
      <View
        style={{
          borderRadius: 20,
          backgroundColor: "#FFFFFF",
          borderWidth: 1,
          borderColor: "rgba(34, 211, 238, 0.5)",
          padding: 16,
          gap: 12,
        }}
      >
        {/* School Header */}
        <View
          style={{
            alignItems: "center",
            gap: 2,
            paddingBottom: 10,
            borderBottomWidth: 1,
            borderBottomColor: "#CBD5E1",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <MaterialIcons name="school" size={24} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 16, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
              {session.school.name}
            </Text>
          </View>
          <Text style={{ fontSize: 12, fontWeight: "600", color: "#334155" }}>
            {activeExamTitle} Report Card
          </Text>
        </View>

        {/* Student Identity Row */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            borderRadius: 14,
            backgroundColor: "#E0E7FF",
            padding: 12,
          }}
        >
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: STITCH_COLORS.gradientStart,
              borderWidth: 1.5,
              borderColor: STITCH_COLORS.neonCyan,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "800" }}>
              {studentInitials}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ fontSize: 12, color: "#334155", flex: 1 }} numberOfLines={1}>
                Name: <Text style={{ fontWeight: "700", color: "#0F172A" }}>{studentDisplayName}</Text>
              </Text>
              <Text style={{ fontSize: 12, color: "#334155" }}>
                Class: <Text style={{ fontWeight: "700", color: "#0F172A" }}>{child?.grade || "—"}</Text>
              </Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ fontSize: 12, color: "#334155", flex: 1 }}>
                Section: <Text style={{ fontWeight: "700", color: "#0F172A" }}>{child?.section || "—"}</Text>
              </Text>
              <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}>
                Roll: <Text style={{ fontWeight: "700", color: "#0F172A" }}>{child?.rollNumber || "—"}</Text>
              </Text>
            </View>
          </View>
        </View>

        {/* Marks Table */}
        <View
          style={{
            borderRadius: 14,
            borderWidth: 1,
            borderColor: "#94A3B8",
            overflow: "hidden",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "#C7D2FE",
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          >
            <Text style={{ flex: 2, fontSize: 11, fontWeight: "700", color: "#0F172A" }}>Subject</Text>
            <Text style={{ flex: 1, fontSize: 11, fontWeight: "700", color: "#0F172A", textAlign: "center" }}>Max</Text>
            <Text style={{ flex: 1, fontSize: 11, fontWeight: "700", color: "#0F172A", textAlign: "center" }}>Obt.</Text>
            <Text style={{ flex: 1, fontSize: 11, fontWeight: "700", color: "#0F172A", textAlign: "center" }}>Grade</Text>
          </View>

          {activeResults.length > 0 ? (
            activeResults.map((r, idx) => (
              <View
                key={`${r.subjectName ?? idx}`}
                style={{
                  flexDirection: "row",
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.55)",
                }}
              >
                <Text style={{ flex: 2, fontSize: 12, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                  {r.subjectName || r.examTitle}
                </Text>
                <Text style={{ flex: 1, fontSize: 12, color: "#334155", textAlign: "center", fontVariant: ["tabular-nums"] }}>
                  {r.maxMarks ?? 100}
                </Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: "#0F172A", textAlign: "center", fontVariant: ["tabular-nums"] }}>
                  {r.marksObtained ?? "—"}
                </Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: STITCH_COLORS.emeraldAccent, textAlign: "center" }}>
                  {r.grade || computeOverallGrade(((r.marksObtained ?? 0) / (r.maxMarks ?? 100)) * 100)}
                </Text>
              </View>
            ))
          ) : (
            <View style={{ padding: 12 }}>
              <Text style={{ fontSize: 12, color: "#475569", textAlign: "center" }}>
                No published marks for {activeExamTitle} yet.
              </Text>
            </View>
          )}

          {/* Total Row */}
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "#C7D2FE",
              paddingHorizontal: 10,
              paddingVertical: 8,
              borderTopWidth: 1,
              borderTopColor: "#94A3B8",
            }}
          >
            <Text style={{ flex: 2, fontSize: 12, fontWeight: "700", color: "#0F172A" }}>Total</Text>
            <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: "#0F172A", textAlign: "center", fontVariant: ["tabular-nums"] }}>
              {summary.totalMax}
            </Text>
            <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart, textAlign: "center", fontVariant: ["tabular-nums"] }}>
              {summary.totalObtained}
            </Text>
            <Text style={{ flex: 1, fontSize: 12, color: "#334155", textAlign: "center" }}>—</Text>
          </View>
        </View>

        {/* Footer Result Summary */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 4 }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
            Percentage: {summary.pct}%
          </Text>
          <View
            style={{
              backgroundColor: STITCH_COLORS.emeraldContainer,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 5,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.emeraldAccent }}>
              Grade: {summary.grade}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#6366F1",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  heroSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 2 },
  heroIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  catTile: {
    width: "31%",
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  linkText: { fontSize: 12, fontWeight: "800", color: "#6366F1" },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  smallIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  backRow: { paddingVertical: 4 },
  backText: { fontSize: 16, fontWeight: "800" },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  bannerSoft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    padding: 12,
  },
  primaryBtn: {
    backgroundColor: "#6366F1",
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  gradeBadge: {
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  kpiRow: { flexDirection: "row", gap: 8 },
  kpiBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 2,
  },
  kpiValue: { fontSize: 18, fontWeight: "900" },
  gradePill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  attHeroRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  perfRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 8,
    borderColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
  perfRingPct: { fontSize: 20, fontWeight: "900", color: "#10B981" },
  barTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4, backgroundColor: "#6366F1" },
  tableHeader: { flexDirection: "row", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  th: { fontSize: 11.5, fontWeight: "800" },
  tableRow: { flexDirection: "row", paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: 1 },
});
