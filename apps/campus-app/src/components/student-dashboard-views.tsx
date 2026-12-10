import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import type {
  MobileParentDashboardData,
  MobileSessionPayload,
} from "@scholonix/mobile-shared";
import type { ParentMobileScreen } from "./parent-views";
import {
  getStitchPalette,
  STITCH_COLORS,
  STITCH_GRADIENTS,
} from "../theme/stitch-theme";

export type StudentScreenTarget = ParentMobileScreen | "timetable";

interface StudentViewProps {
  isDark: boolean;
  session: MobileSessionPayload;
  data: MobileParentDashboardData | null;
  onNavigate: (screen: StudentScreenTarget) => void;
}

export function StudentHomeDashboardView({
  session,
  data,
  onNavigate,
}: StudentViewProps) {
  const attSummary = data?.attendanceSummary;
  const attPct = attSummary
    ? `${Math.round(attSummary.attendancePercentage)}%`
    : "—";
  const presentDays = attSummary?.presentDays ?? 0;
  const totalDays = attSummary?.totalDays ?? 0;

  const pendingHomeworkList = (data?.homework ?? []).filter(
    (h) => (h.status || "").toUpperCase() !== "COMPLETED",
  );
  const pendingHw = pendingHomeworkList.length;
  const hwSubjectsText =
    pendingHomeworkList
      .slice(0, 2)
      .map((h) => h.subjectName)
      .filter(Boolean)
      .join(" & ") || "All caught up";

  const slots = data?.timetableSlots ?? [];
  const nextSlot = slots[0];
  const classesCount = slots.length;

  const quickModules: Array<{
    key: string;
    icon: keyof typeof MaterialIcons.glyphMap;
    iconColor: string;
    label: string;
    target: StudentScreenTarget;
    enabled: boolean;
  }> = [
    {
      key: "exams",
      icon: "assignment",
      iconColor: STITCH_COLORS.roseAccent,
      label: "Exams",
      target: "exams",
      enabled: session.entitlements.modules.examsResults !== false,
    },
    {
      key: "results",
      icon: "bar-chart",
      iconColor: STITCH_COLORS.skyAccent,
      label: "Results",
      target: "academics",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "fees",
      icon: "credit-card",
      iconColor: STITCH_COLORS.gradientStart,
      label: "Fees",
      target: "fees",
      enabled: session.entitlements.modules.feeLedgers !== false,
    },
    {
      key: "timetable",
      icon: "calendar-today",
      iconColor: STITCH_COLORS.emeraldAccent,
      label: "Timetable",
      target: "timetable",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "materials",
      icon: "folder-open",
      iconColor: STITCH_COLORS.amberAccent,
      label: "Materials",
      target: "resources",
      enabled: session.entitlements.modules.resources !== false,
    },
    {
      key: "notice",
      icon: "campaign",
      iconColor: STITCH_COLORS.roseAccent,
      label: "Notice",
      target: "notices",
      enabled: session.entitlements.modules.communications !== false,
    },
    {
      key: "transport",
      icon: "directions-bus",
      iconColor: STITCH_COLORS.gradientStart,
      label: "Transport",
      target: "transport",
      enabled: session.entitlements.modules.transportLiveGps !== false,
    },
    {
      key: "support",
      icon: "support-agent",
      iconColor: STITCH_COLORS.skyAccent,
      label: "Helpdesk",
      target: "support",
      enabled: true,
    },
  ];

  return (
    <View style={{ gap: 16 }}>
      {/* Hero Schedule & Next Class Card */}
      <Pressable onPress={() => onNavigate("timetable")}>
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.stitchHeroScheduleCard}
        >
          <View style={styles.stitchScheduleTopRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
              <MaterialIcons name="calendar-month" size={28} color="#FFFFFF" />
              <View style={{ flex: 1 }}>
                <Text style={styles.stitchHeroTitle}>Today&apos;s Schedule</Text>
                <Text style={styles.stitchHeroSub}>
                  {classesCount} Classes • {pendingHw} Assignments
                </Text>
              </View>
            </View>
            <MaterialIcons name="chevron-right" size={24} color="#FFFFFF" />
          </View>

          <View style={styles.stitchNextClassPill}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <MaterialIcons name="schedule" size={18} color={STITCH_COLORS.neonCyan} />
              <Text style={styles.stitchNextClassText} numberOfLines={1}>
                {nextSlot ? `Next: ${nextSlot.subjectName}` : "View Class Timetable"}
              </Text>
            </View>
            <Text style={styles.stitchNextClassTime}>
              {nextSlot?.startTime || "Schedule"}
            </Text>
          </View>
        </LinearGradient>
      </Pressable>

      {/* Bento Featured 2-Column Highlight Cards */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable onPress={() => onNavigate("attendance")} style={{ flex: 1 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.stitchBentoCard}
          >
            <View style={styles.rowBetween}>
              <MaterialIcons
                name="event-available"
                size={26}
                color={STITCH_COLORS.gradientStart}
              />
              <View
                style={[
                  styles.stitchStatusPill,
                  { backgroundColor: STITCH_COLORS.emeraldContainer },
                ]}
              >
                <Text
                  style={[
                    styles.stitchStatusPillText,
                    { color: STITCH_COLORS.emeraldAccent },
                  ]}
                >
                  {attPct !== "—" ? attPct : "Present"}
                </Text>
              </View>
            </View>
            <View>
              <Text style={styles.stitchBentoTitle}>Attendance</Text>
              <Text style={styles.stitchBentoSub}>
                {totalDays > 0 ? `${presentDays} / ${totalDays} Days` : "View attendance"}
              </Text>
            </View>
          </LinearGradient>
        </Pressable>

        <Pressable onPress={() => onNavigate("homework")} style={{ flex: 1 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.stitchBentoCard}
          >
            <View style={styles.rowBetween}>
              <MaterialIcons
                name="menu-book"
                size={26}
                color={STITCH_COLORS.skyAccent}
              />
              <View
                style={[
                  styles.stitchStatusPill,
                  { backgroundColor: STITCH_COLORS.amberContainer },
                ]}
              >
                <Text
                  style={[
                    styles.stitchStatusPillText,
                    { color: STITCH_COLORS.amberAccent },
                  ]}
                >
                  {pendingHw} Due
                </Text>
              </View>
            </View>
            <View>
              <Text style={styles.stitchBentoTitle}>Homework</Text>
              <Text style={styles.stitchBentoSub} numberOfLines={1}>
                {hwSubjectsText}
              </Text>
            </View>
          </LinearGradient>
        </Pressable>
      </View>

      {/* Compact 4-Column Quick Modules */}
      <View style={{ gap: 8 }}>
        <View style={styles.rowBetween}>
          <Text style={styles.stitchSectionTitleWhite}>Quick Modules</Text>
          <Pressable onPress={() => onNavigate("academics")}>
            <Text style={styles.stitchSectionLinkWhite}>All {quickModules.length}</Text>
          </Pressable>
        </View>

        <View style={styles.stitchQuickGrid}>
          {quickModules.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => onNavigate(item.target)}
              style={[
                styles.stitchQuickTileWrap,
                { opacity: item.enabled ? 1 : 0.45 },
              ]}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.stitchQuickTile}
              >
                <MaterialIcons name={item.icon} size={26} color={item.iconColor} />
                <Text style={styles.stitchQuickTileLabel} numberOfLines={1}>
                  {item.label}
                </Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Apple Grouped Inset List: Today's Classes */}
      <View style={{ gap: 8 }}>
        <View style={styles.rowBetween}>
          <Text style={styles.stitchSectionTitleWhite}>Today&apos;s Classes</Text>
          <Pressable onPress={() => onNavigate("timetable")}>
            <Text style={styles.stitchSectionLinkWhite}>View All</Text>
          </Pressable>
        </View>

        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedListCard}
        >
          {(slots.length > 0 ? slots.slice(0, 3) : []).map((slot, idx) => (
            <Pressable
              key={`${slot.day}-${slot.periodNumber}-${slot.subjectName}-${idx}`}
              onPress={() => onNavigate("timetable")}
              style={[
                styles.stitchClassRow,
                idx > 0 && {
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                },
              ]}
            >
              <MaterialIcons
                name={idx === 0 ? "calculate" : "science"}
                size={26}
                color={idx === 0 ? STITCH_COLORS.gradientStart : STITCH_COLORS.amberAccent}
              />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={styles.stitchClassTitle} numberOfLines={1}>
                    {slot.subjectName}
                  </Text>
                  {idx === 0 ? (
                    <View style={styles.stitchUpNextBadge}>
                      <Text style={styles.stitchUpNextText}>Up Next</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.stitchClassSub} numberOfLines={1}>
                  {slot.startTime || `Period ${slot.periodNumber}`}
                  {slot.endTime ? ` – ${slot.endTime}` : ""}
                  {slot.teacherName ? ` • ${slot.teacherName}` : ""}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color="#334155" />
            </Pressable>
          ))}

          {slots.length === 0 ? (
            <Pressable
              onPress={() => onNavigate("timetable")}
              style={styles.stitchClassRow}
            >
              <MaterialIcons
                name="calendar-today"
                size={24}
                color={STITCH_COLORS.gradientStart}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.stitchClassTitle}>
                  Class Timetable &amp; Schedule
                </Text>
                <Text style={styles.stitchClassSub}>
                  Tap to view your full weekly timetable
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color="#334155" />
            </Pressable>
          ) : null}
        </LinearGradient>
      </View>
    </View>
  );
}

export function StudentAcademicsScreen({
  isDark,
  data,
  onNavigate,
}: {
  isDark: boolean;
  data: MobileParentDashboardData | null;
  onNavigate?: (screen: ParentMobileScreen) => void;
}) {
  const [tab, setTab] = useState<"subjects" | "material" | "assignments">("subjects");
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const subjects = useMemo(() => {
    const map = new Map<string, { subject: string; teacher: string }>();
    for (const slot of data?.timetableSlots ?? []) {
      if (!map.has(slot.subjectName)) {
        map.set(slot.subjectName, {
          subject: slot.subjectName,
          teacher: slot.teacherName || "Subject Faculty",
        });
      }
    }
    return Array.from(map.values());
  }, [data?.timetableSlots]);

  const homework = data?.homework ?? [];
  const results = data?.examResults ?? [];

  const academicOverview = useMemo(() => {
    if (results.length === 0) return { pct: 0, grade: "—", count: subjects.length };
    const totalMax = results.reduce((acc, r) => acc + (r.maxMarks || 100), 0);
    const totalObt = results.reduce((acc, r) => acc + (r.marksObtained || 0), 0);
    const pct = totalMax > 0 ? Math.round((totalObt / totalMax) * 1000) / 10 : 0;
    const grade =
      pct >= 90 ? "A+" : pct >= 80 ? "A" : pct >= 70 ? "B+" : pct >= 60 ? "B" : "C";
    return { pct, grade, count: Math.max(subjects.length, results.length) };
  }, [results, subjects.length]);

  return (
    <View style={{ gap: 12 }}>
      <View style={[styles.bannerSoft, { backgroundColor: isDark ? "#1E1B4B" : "#EDE9FE" }]}>
        <Text style={[styles.itemSub, { color: isDark ? "#E0E7FF" : "#4C1D95", flex: 1 }]}>
          Track academics, exam results, report cards, homework and study materials.
        </Text>
        <Text style={{ fontSize: 28 }}>🎓</Text>
      </View>

      {onNavigate ? (
        <View style={styles.gridWrap}>
          {(
            [
              { icon: "🅰️", label: "Exam Results", target: "exams" },
              { icon: "📄", label: "Report Card", target: "exams" },
              { icon: "📝", label: "Homework", target: "homework" },
              { icon: "📊", label: "Progress", target: "exams" },
              { icon: "📚", label: "Study Material", target: "resources" },
              { icon: "🗓️", label: "Exam Schedule", target: "exams" },
            ] as const
          ).map((item) => (
            <Pressable
              key={item.label}
              onPress={() => onNavigate(item.target)}
              style={[styles.gridTile, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.gridIconCircle, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 18 }}>{item.icon}</Text>
              </View>
              <Text style={[styles.gridLabel, { color: textPrimary }]} numberOfLines={1}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Academic Overview</Text>
          {onNavigate ? (
            <Pressable onPress={() => onNavigate("subjects")}>
              <Text style={styles.linkText}>Subjects &amp; Progress ›</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.glanceRow}>
          <View style={[styles.glanceCard, { backgroundColor: subCard, borderColor: border }]}>
            <View style={styles.ringBadge}>
              <Text style={styles.ringBadgeText}>
                {results.length > 0 ? `${academicOverview.pct}%` : "—"}
              </Text>
            </View>
            <View>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>Overall Score</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>
                Grade: {academicOverview.grade}
              </Text>
            </View>
          </View>
          <View style={[styles.glanceCard, { backgroundColor: subCard, borderColor: border }]}>
            <Text style={{ fontSize: 22 }}>📘</Text>
            <View>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                {academicOverview.count} Subjects
              </Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>
                {homework.length} Homework
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.segmentRow}>
        {(
          [
            { id: "subjects", label: "Subjects" },
            { id: "material", label: "Results" },
            { id: "assignments", label: "Assignments" },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: active ? "#FFFFFF" : textPrimary,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === "subjects" && (
        <View style={{ gap: 8 }}>
          {subjects.length > 0 ? (
            subjects.map((s) => (
              <View
                key={s.subject}
                style={[styles.subjectCard, { backgroundColor: card, borderColor: border }]}
              >
                <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                  <Text style={{ fontSize: 18 }}>📘</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>{s.subject}</Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>Teacher: {s.teacher}</Text>
                </View>
                <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
              </View>
            ))
          ) : (
            <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              <Text style={[styles.itemSub, { color: textMuted }]}>
                Subjects appear once class timetable slots are published.
              </Text>
            </View>
          )}
        </View>
      )}

      {tab === "material" && (
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Exam Results</Text>
          {results.length > 0 ? (
            results.map((r, idx) => (
              <View key={`${r.examTitle}-${idx}`} style={[styles.listRow, { borderTopColor: border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    {r.subjectName || r.examTitle}
                  </Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>{r.examTitle}</Text>
                </View>
                <Text style={styles.linkText}>
                  {r.marksObtained ?? "—"}/{r.maxMarks ?? "—"} {r.grade ? `(${r.grade})` : ""}
                </Text>
              </View>
            ))
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>No published results yet.</Text>
          )}
        </View>
      )}

      {tab === "assignments" && (
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>
            Homework &amp; Assignments ({homework.length})
          </Text>
          {homework.length > 0 ? (
            homework.map((hw) => (
              <View key={hw.id} style={[styles.listRow, { borderTopColor: border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>{hw.title}</Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>
                    {hw.subjectName || "Classwork"} {hw.dueDate ? `· Due ${hw.dueDate}` : ""}
                  </Text>
                </View>
                <Text style={styles.linkText}>{hw.status || "Pending"}</Text>
              </View>
            ))
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>
              No homework assignments posted.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

export function StudentAttendanceScreen({
  isDark,
  data,
}: {
  isDark: boolean;
  data: MobileParentDashboardData | null;
}) {
  const [tab, setTab] = useState<"overview" | "monthly">("overview");
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const att = data?.attendanceSummary;
  const pct = att ? Math.round(att.attendancePercentage) : 0;

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.segmentRow}>
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "monthly", label: "Monthly" },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: active ? "#FFFFFF" : textPrimary,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <View style={styles.attHeroRow}>
          <View style={styles.attRingLarge}>
            <Text style={styles.attRingLargePct}>{pct}%</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>Attendance</Text>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>🟢 Present</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{att?.presentDays ?? 0}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>🔴 Absent</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{att?.absentDays ?? 0}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>🟡 Leave</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{att?.lateDays ?? 0}</Text>
            </View>
            <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: border, paddingTop: 4 }]}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>Total</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{att?.totalDays ?? 0}</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Text style={[styles.sectionTitle, { color: textPrimary }]}>Recent Attendance</Text>
        {(att?.recentRecords ?? []).length > 0 ? (
          att!.recentRecords!.slice(0, 10).map((rec, idx) => (
            <View key={`${rec.date}-${idx}`} style={[styles.listRow, { borderTopColor: border }]}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{rec.date}</Text>
              <Text style={[styles.linkText, { color: rec.status === "ABSENT" ? "#E11D48" : "#10B981" }]}>
                {rec.status}
              </Text>
            </View>
          ))
        ) : (
          <Text style={[styles.itemSub, { color: textMuted }]}>No attendance entries recorded yet.</Text>
        )}
      </View>
    </View>
  );
}

export function StudentFeesScreen({
  isDark,
  data,
}: {
  isDark: boolean;
  data: MobileParentDashboardData | null;
}) {
  const [tab, setTab] = useState<"overview" | "history">("overview");
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const fee = data?.feeSummary;
  const total = fee?.totalAmount ?? 0;
  const paid = fee?.paidAmount ?? 0;
  const due = fee?.dueAmount ?? 0;

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.segmentRow}>
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "history", label: "History" },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: active ? "#FFFFFF" : textPrimary,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.feesHero}>
        <Text style={{ fontSize: 28 }}>🪙</Text>
        <View>
          <Text style={{ color: "#E0E7FF", fontSize: 12, fontWeight: "700" }}>
            Total Fees (Annual)
          </Text>
          <Text style={{ color: "#FFFFFF", fontSize: 24, fontWeight: "900" }}>
            ₹ {total.toLocaleString()}
          </Text>
        </View>
      </View>

      {tab === "overview" ? (
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.itemSub, { color: textMuted }]}>✅ Paid</Text>
            <Text style={[styles.itemTitle, { color: "#10B981" }]}>₹ {paid.toLocaleString()}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.itemSub, { color: textMuted }]}>🟠 Due</Text>
            <Text style={[styles.itemTitle, { color: "#E11D48" }]}>₹ {due.toLocaleString()}</Text>
          </View>
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Payment History</Text>
          {(fee?.recentReceipts ?? []).length > 0 ? (
            fee!.recentReceipts!.map((r, idx) => (
              <View key={`${r.receiptNumber ?? idx}`} style={[styles.listRow, { borderTopColor: border }]}>
                <View>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    {r.receiptNumber || "Fee Receipt"}
                  </Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>
                    {r.paidAt || r.status || "Paid"}
                  </Text>
                </View>
                <Text style={[styles.itemTitle, { color: "#10B981" }]}>
                  ₹ {(r.amount ?? 0).toLocaleString()}
                </Text>
              </View>
            ))
          ) : (
            <Text style={[styles.itemSub, { color: textMuted }]}>No receipts recorded yet.</Text>
          )}
        </View>
      )}
    </View>
  );
}

export function StudentTimetableScreen({
  isDark,
  data,
}: {
  isDark: boolean;
  data: MobileParentDashboardData | null;
}) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
  const [selectedDay, setSelectedDay] = useState<(typeof days)[number]>("Mon");
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const daySlots = useMemo(() => {
    const all = data?.timetableSlots ?? [];
    return all.filter((s) => s.day.toLowerCase().startsWith(selectedDay.toLowerCase()));
  }, [data?.timetableSlots, selectedDay]);

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.segmentRow}>
        {days.map((day) => {
          const active = selectedDay === day;
          return (
            <Pressable
              key={day}
              onPress={() => setSelectedDay(day)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: active ? "#6366F1" : subCard,
                  borderColor: active ? "#6366F1" : border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: active ? "#FFFFFF" : textPrimary,
                }}
              >
                {day}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {daySlots.length > 0 ? (
        daySlots.map((slot, idx) => (
          <View
            key={`${slot.day}-${slot.periodNumber}-${idx}`}
            style={[styles.subjectCard, { backgroundColor: card, borderColor: border }]}
          >
            <View style={{ width: 78 }}>
              <Text style={[styles.itemSub, { color: textMuted, fontWeight: "700" }]}>
                {slot.startTime || `Period ${slot.periodNumber}`}
              </Text>
              {slot.endTime ? (
                <Text style={[styles.itemSub, { color: textMuted }]}>{slot.endTime}</Text>
              ) : null}
            </View>
            <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
              <Text style={{ fontSize: 18 }}>📘</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{slot.subjectName}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>
                {slot.teacherName || "Class Teacher"}
              </Text>
            </View>
          </View>
        ))
      ) : (
        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            No classes scheduled for {selectedDay}.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#6366F1",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 19, fontWeight: "900" },
  heroSub: { color: "#E0E7FF", fontSize: 12.5, fontWeight: "600", marginTop: 4 },
  heroIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  gridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gridTile: {
    width: "31%",
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  gridIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  gridLabel: { fontSize: 11.5, fontWeight: "700", textAlign: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  glanceRow: { flexDirection: "row", gap: 10 },
  glanceCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  ringBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3.5,
    borderColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
  ringBadgeText: { fontSize: 11, fontWeight: "900", color: "#10B981" },
  greenVal: { fontSize: 13, fontWeight: "800", color: "#10B981" },
  roseVal: { fontSize: 13, fontWeight: "800", color: "#E11D48" },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  linkText: { fontSize: 12, fontWeight: "800", color: "#6366F1" },
  upcomingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10, borderTopWidth: 1 },
  smallIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  bannerSoft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 14,
  },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  listRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
  },
  attHeroRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  attRingLarge: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 8,
    borderColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
  attRingLargePct: { fontSize: 22, fontWeight: "900", color: "#10B981" },
  feesHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#6366F1",
  },
  stitchHeroScheduleCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.5)",
    padding: 16,
    gap: 12,
    boxShadow: "0px 10px 24px rgba(15, 12, 41, 0.3)",
    elevation: 6,
  },
  stitchScheduleTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  stitchHeroTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
  },
  stitchHeroSub: {
    color: "rgba(255, 255, 255, 0.92)",
    fontSize: 12,
  },
  stitchNextClassPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 9999,
    backgroundColor: "rgba(15, 12, 41, 0.35)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  stitchNextClassText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "500",
  },
  stitchNextClassTime: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  stitchBentoCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    padding: 12,
    gap: 8,
  },
  stitchStatusPill: {
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  stitchStatusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  stitchBentoTitle: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#0F172A",
  },
  stitchBentoSub: {
    fontSize: 12,
    color: "#334155",
  },
  stitchSectionTitleWhite: {
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#FFFFFF",
  },
  stitchSectionLinkWhite: {
    fontSize: 12,
    fontWeight: "600",
    color: "rgba(255, 255, 255, 0.95)",
  },
  stitchQuickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stitchQuickTileWrap: {
    width: "23%",
    flexGrow: 1,
    minWidth: 72,
  },
  stitchQuickTile: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  stitchQuickTileLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
  },
  stitchGroupedListCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    overflow: "hidden",
  },
  stitchClassRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
  stitchClassTitle: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#0F172A",
  },
  stitchClassSub: {
    fontSize: 12,
    color: "#334155",
  },
  stitchUpNextBadge: {
    backgroundColor: "#E9D5FF",
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  stitchUpNextText: {
    fontSize: 11,
    fontWeight: "700",
    color: STITCH_COLORS.gradientStart,
  },
});
