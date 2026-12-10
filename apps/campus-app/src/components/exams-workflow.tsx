import React, { useMemo, useState } from "react";
import { Linking, Pressable, Share, StyleSheet, Text, View } from "react-native";
import type { MobileParentDashboardData, MobileSessionPayload } from "@scholonix/mobile-shared";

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

  // SCREEN 1: Examinations Hub
  if (subScreen === "hub") {
    const tiles: Array<{ label: string; icon: string; target: ExamsSubScreen }> = [
      { label: "Exam Schedule", icon: "📅", target: "schedule" },
      { label: "Admit Card", icon: "🪪", target: "admit_card" },
      { label: "Results", icon: "📊", target: "results" },
      { label: "Report Card", icon: "📄", target: "report_card" },
      { label: "Performance", icon: "📈", target: "performance" },
      { label: "Previous Results", icon: "🕒", target: "results" },
    ];

    return (
      <View style={{ gap: 14 }}>
        <View style={styles.heroCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Examinations</Text>
            <Text style={styles.heroSub}>
              Track your exams, view results and download report cards.
            </Text>
          </View>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 28 }}>📋</Text>
          </View>
        </View>

        <View style={styles.catGrid}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => setSubScreen(t.target)}
              style={[styles.catTile, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 20 }}>{t.icon}</Text>
              </View>
              <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Upcoming Exams</Text>
            <Pressable onPress={() => setSubScreen("schedule")}>
              <Text style={styles.linkText}>View All</Text>
            </Pressable>
          </View>
          {schedules.length > 0 ? (
            schedules.slice(0, 3).map((ex) => (
              <Pressable
                key={ex.id}
                onPress={() => setSubScreen("schedule")}
                style={[styles.listRow, { borderTopColor: border }]}
              >
                <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                  <Text style={{ fontSize: 18 }}>📝</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>{ex.title}</Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>
                    {ex.startDate} to {ex.endDate}
                  </Text>
                </View>
                <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
              </Pressable>
            ))
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>
              No upcoming exams scheduled yet.
            </Text>
          )}
        </View>
      </View>
    );
  }

  // SCREEN 2: Exam Schedule
  if (subScreen === "schedule") {
    return (
      <View style={{ gap: 12 }}>
        <View style={styles.rowBetween}>
          <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
            <Text style={[styles.backText, { color: textPrimary }]}>← Exam Schedule</Text>
          </Pressable>
          {schedules[0] ? (
            <Pressable
              onPress={() =>
                openPdfUrl(`/api/school/exams/timetable/pdf?examId=${encodeURIComponent(schedules[0]!.id)}`)
              }
            >
              <Text style={styles.linkText}>⬇️ PDF</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.segmentRow}>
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
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filteredSchedules.length > 0 ? (
          filteredSchedules.map((exam) => (
            <View key={exam.id} style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              <View style={[styles.bannerSoft, { backgroundColor: isDark ? "#1E1B4B" : "#EDE9FE" }]}>
                <Text style={{ fontSize: 20 }}>📅</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>{exam.title}</Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>
                    {exam.startDate} – {exam.endDate}
                  </Text>
                </View>
              </View>
              {(exam.papers ?? []).map((p, idx) => (
                <View key={`${p.subjectName}-${idx}`} style={[styles.listRow, { borderTopColor: border }]}>
                  <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                    <Text style={{ fontSize: 16 }}>📘</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: textPrimary }]}>{p.subjectName}</Text>
                    <Text style={[styles.itemSub, { color: textMuted }]}>
                      📅 {p.examDate} {p.startTime ? `· ⏰ ${p.startTime}` : ""}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              No {scheduleFilter.toLowerCase()} exams found.
            </Text>
          </View>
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
  if (subScreen === "results") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Results</Text>
        </Pressable>

        {examTitles.length > 1 ? (
          <View style={styles.segmentRow}>
            {examTitles.slice(0, 3).map((title) => {
              const active = title === activeExamTitle;
              return (
                <Pressable
                  key={title}
                  onPress={() => setSelectedExamTitle(title)}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? "#6366F1" : subCard,
                      borderColor: active ? "#6366F1" : border,
                    },
                  ]}
                >
                  <Text
                    style={{ fontSize: 11, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}
                    numberOfLines={1}
                  >
                    {title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.heroCard}>
          <Text style={{ fontSize: 30 }}>🏆</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroSub}>Overall Result · {activeExamTitle}</Text>
            <Text style={{ color: "#FFFFFF", fontSize: 26, fontWeight: "900" }}>
              {summary.pct}%
            </Text>
          </View>
          <View style={styles.gradeBadge}>
            <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "900" }}>
              {summary.grade} Grade
            </Text>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>Total Marks</Text>
            <Text style={[styles.kpiValue, { color: textPrimary }]}>{summary.totalMax}</Text>
          </View>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>Obtained</Text>
            <Text style={[styles.kpiValue, { color: "#6366F1" }]}>{summary.totalObtained}</Text>
          </View>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>Percentage</Text>
            <Text style={[styles.kpiValue, { color: "#10B981" }]}>{summary.pct}%</Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Subject-wise Marks</Text>
          {activeResults.length > 0 ? (
            activeResults.map((r, idx) => (
              <View key={`${r.subjectName ?? idx}`} style={[styles.listRow, { borderTopColor: border }]}>
                <Text style={[styles.itemTitle, { color: textPrimary, flex: 1 }]}>
                  {r.subjectName || r.examTitle}
                </Text>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>
                  {r.marksObtained ?? "—"} / {r.maxMarks ?? 100}
                </Text>
                <View style={[styles.gradePill, { backgroundColor: isDark ? "#064E3B" : "#DCFCE7" }]}>
                  <Text style={{ fontSize: 11, fontWeight: "800", color: isDark ? "#6EE7B7" : "#15803D" }}>
                    {r.grade || computeOverallGrade(((r.marksObtained ?? 0) / (r.maxMarks ?? 100)) * 100)}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>No published marks yet.</Text>
          )}
        </View>
      </View>
    );
  }

  // SCREEN 4: Performance
  if (subScreen === "performance") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Performance</Text>
        </Pressable>

        <View style={styles.segmentRow}>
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
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>
            Your Performance · {activeExamTitle}
          </Text>
          <View style={styles.attHeroRow}>
            <View style={styles.perfRing}>
              <Text style={styles.perfRingPct}>{summary.pct}%</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>Overall</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.itemSub, { color: textMuted }]}>🟢 A+ (90-100): {summary.dist["A+"]}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>🟢 A (80-89): {summary.dist.A}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>🟡 B+ (70-79): {summary.dist["B+"]}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>🟠 B (60-69): {summary.dist.B}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>🔴 C (&lt;60): {summary.dist.C}</Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Subject Performance</Text>
          {activeResults.length > 0 ? (
            activeResults.map((r, idx) => {
              const pct = Math.min(
                100,
                Math.round(((r.marksObtained ?? 0) / Math.max(1, r.maxMarks ?? 100)) * 100),
              );
              return (
                <View key={`${r.subjectName ?? idx}`} style={{ gap: 4 }}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.itemTitle, { color: textPrimary }]}>
                      {r.subjectName || r.examTitle}
                    </Text>
                    <Text style={styles.linkText}>{pct}%</Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: subCard }]}>
                    <View style={[styles.barFill, { width: `${pct}%` }]} />
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>No subject performance data yet.</Text>
          )}
        </View>
      </View>
    );
  }

  // SCREEN 5: Report Card
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.rowBetween}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Report Card</Text>
        </Pressable>
        <Pressable
          onPress={() =>
            void Share.share({
              message: `${session.school.name} Report Card — ${child?.studentName || session.user.name} (${activeExamTitle}): ${summary.pct}% (${summary.grade})`,
            }).catch(() => {})
          }
        >
          <Text style={styles.linkText}>Share</Text>
        </Pressable>
      </View>

      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Text style={[styles.sectionTitle, { color: "#6366F1", textAlign: "center" }]}>
          {session.school.name}
        </Text>
        <Text style={[styles.itemTitle, { color: textPrimary, textAlign: "center" }]}>
          {activeExamTitle} — Report Card
        </Text>

        <View style={[styles.bannerSoft, { backgroundColor: subCard, flexDirection: "column", alignItems: "flex-start", gap: 4 }]}>
          <Text style={[styles.itemTitle, { color: textPrimary }]}>
            Name: {child?.studentName || session.user.name}
          </Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            Class: {child ? `${child.grade} · Section ${child.section}` : "—"} · Roll No: {child?.rollNumber || "—"}
          </Text>
        </View>

        <View style={[styles.tableHeader, { backgroundColor: isDark ? "#1E293B" : "#EEF2FF" }]}>
          <Text style={[styles.th, { color: textPrimary, flex: 2 }]}>Subject</Text>
          <Text style={[styles.th, { color: textPrimary, flex: 1, textAlign: "right" }]}>Max</Text>
          <Text style={[styles.th, { color: textPrimary, flex: 1, textAlign: "right" }]}>Obt</Text>
          <Text style={[styles.th, { color: textPrimary, flex: 1, textAlign: "right" }]}>Grade</Text>
        </View>

        {activeResults.map((r, idx) => (
          <View key={`${r.subjectName ?? idx}`} style={[styles.tableRow, { borderTopColor: border }]}>
            <Text style={[styles.itemSub, { color: textPrimary, flex: 2, fontWeight: "700" }]}>
              {r.subjectName || r.examTitle}
            </Text>
            <Text style={[styles.itemSub, { color: textMuted, flex: 1, textAlign: "right" }]}>
              {r.maxMarks ?? 100}
            </Text>
            <Text style={[styles.itemSub, { color: textPrimary, flex: 1, textAlign: "right", fontWeight: "700" }]}>
              {r.marksObtained ?? "—"}
            </Text>
            <Text style={[styles.itemSub, { color: "#10B981", flex: 1, textAlign: "right", fontWeight: "800" }]}>
              {r.grade || computeOverallGrade(((r.marksObtained ?? 0) / (r.maxMarks ?? 100)) * 100)}
            </Text>
          </View>
        ))}

        <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: border, paddingTop: 10 }]}>
          <Text style={[styles.itemTitle, { color: textPrimary }]}>
            Percentage: {summary.pct}%
          </Text>
          <View style={[styles.gradePill, { backgroundColor: isDark ? "#064E3B" : "#DCFCE7" }]}>
            <Text style={{ fontSize: 12, fontWeight: "900", color: isDark ? "#6EE7B7" : "#15803D" }}>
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
