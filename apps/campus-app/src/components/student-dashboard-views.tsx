import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type {
  MobileParentDashboardData,
  MobileSessionPayload,
} from "@scholonix/mobile-shared";
import type { ParentMobileScreen } from "./parent-views";

export type StudentScreenTarget = ParentMobileScreen | "timetable";

interface StudentViewProps {
  isDark: boolean;
  session: MobileSessionPayload;
  data: MobileParentDashboardData | null;
  onNavigate: (screen: StudentScreenTarget) => void;
}

export function StudentHomeDashboardView({
  isDark,
  session,
  data,
  onNavigate,
}: StudentViewProps) {
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const tileBg = isDark ? "#162038" : "#FFFFFF";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const attPct = data?.attendanceSummary
    ? `${Math.round(data.attendanceSummary.attendancePercentage)}%`
    : "—";
  const pendingHw = (data?.homework ?? []).filter(
    (h) => (h.status || "").toUpperCase() !== "COMPLETED",
  ).length;
  const upcomingEvent = data?.upcomingEvents?.[0];
  const latestExam = data?.examResults?.[0];

  const gridItems: Array<{
    key: string;
    icon: string;
    label: string;
    target: StudentScreenTarget;
    enabled: boolean;
  }> = [
    {
      key: "academics",
      icon: "📖",
      label: "Study Material",
      target: "resources",
      enabled: session.entitlements.modules.resources !== false,
    },
    {
      key: "attendance",
      icon: "📅",
      label: "Attendance",
      target: "attendance",
      enabled: session.entitlements.modules.attendance !== false,
    },
    {
      key: "homework",
      icon: "📁",
      label: "Homework",
      target: "homework",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "exams",
      icon: "🅰️",
      label: "Exams",
      target: "exams",
      enabled: session.entitlements.modules.examsResults !== false,
    },
    {
      key: "fees",
      icon: "💳",
      label: "Fees",
      target: "fees",
      enabled: session.entitlements.modules.feeLedgers !== false,
    },
    {
      key: "transport",
      icon: "🚌",
      label: "Transport",
      target: "transport",
      enabled: session.entitlements.modules.transportLiveGps !== false,
    },
    {
      key: "notice",
      icon: "📣",
      label: "Notice",
      target: "notices",
      enabled: session.entitlements.modules.communications !== false,
    },
    {
      key: "calendar",
      icon: "🗓️",
      label: "Calendar",
      target: "timetable",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "more",
      icon: "🎧",
      label: "Helpdesk",
      target: "support",
      enabled: true,
    },
  ];

  return (
    <View style={{ gap: 14 }}>
      {/* Good Morning Hero Card */}
      <View style={styles.heroCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Good Morning!</Text>
          <Text style={styles.heroSub}>Keep learning and doing your best!</Text>
        </View>
        <View style={styles.heroIconWrap}>
          <Text style={{ fontSize: 28 }}>🎓</Text>
        </View>
      </View>

      {/* 3x3 Quick Action Grid */}
      <View style={styles.gridWrap}>
        {gridItems.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => onNavigate(item.target)}
            style={[
              styles.gridTile,
              {
                backgroundColor: tileBg,
                borderColor: border,
                opacity: item.enabled ? 1 : 0.45,
              },
            ]}
          >
            <View
              style={[
                styles.gridIconCircle,
                { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" },
              ]}
            >
              <Text style={{ fontSize: 20 }}>{item.icon}</Text>
            </View>
            <Text style={[styles.gridLabel, { color: textPrimary }]} numberOfLines={1}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* This Week at a Glance */}
      <Text style={[styles.sectionTitle, { color: textPrimary }]}>
        This Week at a Glance
      </Text>
      <View style={styles.glanceRow}>
        <Pressable
          onPress={() => onNavigate("attendance")}
          style={[styles.glanceCard, { backgroundColor: card, borderColor: border }]}
        >
          <View style={styles.ringBadge}>
            <Text style={styles.ringBadgeText}>{attPct}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>Attendance</Text>
            <Text style={styles.greenVal}>{attPct}</Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => onNavigate("homework")}
          style={[styles.glanceCard, { backgroundColor: card, borderColor: border }]}
        >
          <View style={[styles.ringBadge, { borderColor: "#6366F1" }]}>
            <Text style={[styles.ringBadgeText, { color: "#6366F1" }]}>
              {pendingHw}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>Homework</Text>
            <Text style={styles.roseVal}>{pendingHw} Pending</Text>
          </View>
        </Pressable>
      </View>

      {/* Upcoming */}
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Upcoming</Text>
          <Pressable onPress={() => onNavigate("timetable")}>
            <Text style={styles.linkText}>View All</Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => onNavigate("academics")}
          style={[styles.upcomingRow, { borderTopColor: border }]}
        >
          <View
            style={[
              styles.smallIconBox,
              { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" },
            ]}
          >
            <Text style={{ fontSize: 18 }}>📅</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>
              {upcomingEvent?.title ||
                (latestExam ? `Exam: ${latestExam.examTitle}` : "Class Timetable & Schedule")}
            </Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              {upcomingEvent?.startDate || "Check upcoming classes and assignments"}
            </Text>
          </View>
          <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
        </Pressable>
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
});
