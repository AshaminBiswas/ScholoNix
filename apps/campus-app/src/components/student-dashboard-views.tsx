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
  data,
  onNavigate,
}: {
  isDark: boolean;
  data: MobileParentDashboardData | null;
  onNavigate?: (screen: ParentMobileScreen) => void;
}) {
  const [tab, setTab] = useState<"subjects" | "material" | "assignments">("subjects");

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
  const selectedChild = data?.selectedChild;
  const classTitle = selectedChild
    ? `${selectedChild.grade} – Section ${selectedChild.section}`
    : "My Academics";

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
      { icon: "translate", color: STITCH_COLORS.roseAccent },
    ];
    return palette[idx % palette.length];
  };

  return (
    <View style={{ gap: 16 }}>
      {/* Glowing Gradient Academics Banner */}
      <LinearGradient
        colors={STITCH_GRADIENTS.cta}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.stitchHeroScheduleCard}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.stitchHeroTitle}>{classTitle}</Text>
            <Text style={styles.stitchHeroSub}>
              Manage your classes, subjects and study materials.
            </Text>
          </View>
          <MaterialIcons name="school" size={36} color={STITCH_COLORS.neonCyan} />
        </View>
      </LinearGradient>

      {/* Apple-style Segmented Control */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.stitchSegmentedTrack}
      >
        {(
          [
            { id: "subjects", label: "Subjects" },
            { id: "material", label: "Study Material" },
            { id: "assignments", label: "Assignments" },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[
                styles.stitchSegmentedPill,
                active && styles.stitchSegmentedPillActive,
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? STITCH_COLORS.gradientStart : "#334155",
                }}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {/* Subjects Panel */}
      {tab === "subjects" && (
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedListCard}
        >
          {subjects.length > 0 ? (
            subjects.map((s, idx) => {
              const meta = subjectIconMeta(s.subject, idx);
              return (
                <Pressable
                  key={s.subject}
                  onPress={() => onNavigate?.("subjects")}
                  style={[
                    styles.stitchClassRow,
                    idx > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    },
                  ]}
                >
                  <MaterialIcons name={meta.icon} size={26} color={meta.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stitchClassTitle} numberOfLines={1}>
                      {s.subject}
                    </Text>
                    <Text style={styles.stitchClassSub} numberOfLines={1}>
                      Teacher: {s.teacher}
                    </Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={22} color="#334155" />
                </Pressable>
              );
            })
          ) : (
            <View style={{ padding: 16 }}>
              <Text style={styles.stitchClassSub}>
                Subjects appear once class timetable slots are published.
              </Text>
            </View>
          )}
        </LinearGradient>
      )}

      {/* Study Material Panel */}
      {tab === "material" && (
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedListCard}
        >
          <Pressable
            onPress={() => onNavigate?.("resources")}
            style={styles.stitchClassRow}
          >
            <MaterialIcons name="folder-open" size={26} color={STITCH_COLORS.gradientStart} />
            <View style={{ flex: 1 }}>
              <Text style={styles.stitchClassTitle}>Study Materials &amp; Notes</Text>
              <Text style={styles.stitchClassSub}>
                Tap to browse downloadable PDFs, slides &amp; notes
              </Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
              Open ›
            </Text>
          </Pressable>

          {results.map((r, idx) => (
            <Pressable
              key={`${r.examTitle}-${idx}`}
              onPress={() => onNavigate?.("exams")}
              style={[
                styles.stitchClassRow,
                { borderTopWidth: 1, borderTopColor: "rgba(148, 163, 184, 0.4)" },
              ]}
            >
              <MaterialIcons name="bar-chart" size={24} color={STITCH_COLORS.skyAccent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stitchClassTitle} numberOfLines={1}>
                  {r.subjectName || r.examTitle}
                </Text>
                <Text style={styles.stitchClassSub} numberOfLines={1}>
                  {r.examTitle}
                </Text>
              </View>
              <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                {r.marksObtained ?? "—"}/{r.maxMarks ?? "—"} {r.grade ? `(${r.grade})` : ""}
              </Text>
            </Pressable>
          ))}
        </LinearGradient>
      )}

      {/* Assignments Panel */}
      {tab === "assignments" && (
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedListCard}
        >
          {homework.length > 0 ? (
            <>
              {homework.map((hw, idx) => {
                const upperStatus = (hw.status || "PENDING").trim().toUpperCase();
                const submitted = upperStatus === "SUBMITTED" || upperStatus === "COMPLETED";
                const dueToday = upperStatus === "DUE_TODAY" || upperStatus === "DUE TODAY";
                const overdue = upperStatus === "OVERDUE";
                const meta = subjectIconMeta(hw.subjectName || hw.title, idx);
                const badgeStyle = submitted
                  ? { bg: STITCH_COLORS.emeraldContainer, text: STITCH_COLORS.emeraldAccent, label: "Submitted" }
                  : dueToday || overdue
                    ? {
                        bg: STITCH_COLORS.roseContainer,
                        text: STITCH_COLORS.roseAccent,
                        label: dueToday ? "Due Today" : "Overdue",
                      }
                    : { bg: STITCH_COLORS.amberContainer, text: STITCH_COLORS.amberAccent, label: "Pending" };

                return (
                  <Pressable
                    key={hw.id}
                    onPress={() => onNavigate?.("homework")}
                    style={[
                      styles.stitchClassRow,
                      idx > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: "rgba(148, 163, 184, 0.4)",
                      },
                    ]}
                  >
                    <MaterialIcons name={meta.icon} size={26} color={meta.color} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stitchClassTitle} numberOfLines={1}>
                        {hw.title}
                      </Text>
                      <Text
                        style={[styles.stitchClassSub, { fontVariant: ["tabular-nums"] }]}
                        numberOfLines={1}
                      >
                        {hw.subjectName || "Classwork"}
                        {hw.dueDate ? ` • ${submitted ? "Submitted" : "Due"} ${hw.dueDate}` : ""}
                      </Text>
                    </View>
                    <View
                      style={{
                        backgroundColor: badgeStyle.bg,
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: badgeStyle.text,
                        }}
                      >
                        {badgeStyle.label}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => onNavigate?.("homework")}
                style={[
                  styles.stitchClassRow,
                  {
                    borderTopWidth: 1,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                    justifyContent: "space-between",
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                  Open Full Assignments &amp; Submissions
                </Text>
                <MaterialIcons name="chevron-right" size={20} color={STITCH_COLORS.gradientStart} />
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={() => onNavigate?.("homework")}
              style={{ padding: 16 }}
            >
              <Text style={styles.stitchClassSub}>No homework assignments posted.</Text>
            </Pressable>
          )}
        </LinearGradient>
      )}
    </View>
  );
}

export function StudentAttendanceScreen({
  data,
  onNavigate,
}: {
  isDark: boolean;
  data: MobileParentDashboardData | null;
  onNavigate?: (screen: ParentMobileScreen) => void;
}) {
  const [tab, setTab] = useState<"overview" | "monthly">("overview");
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(5);
  const [calendarCursor, setCalendarCursor] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDay, setSelectedDay] = useState<{ dateKey: string; status: string } | null>(null);

  const att = data?.attendanceSummary;
  const pct = att ? Math.round(att.attendancePercentage) : 0;
  const presentDays = att?.presentDays ?? 0;
  const absentDays = att?.absentDays ?? 0;
  const leaveDays = att?.lateDays ?? 0;
  const totalDays = att?.totalDays ?? presentDays + absentDays + leaveDays;
  const recentRecords = att?.recentRecords ?? [];

  const monthlyStats = useMemo(() => {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const fullMonthNames = [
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
    const now = new Date();
    const buckets = new Map<string, { present: number; total: number }>();

    for (const rec of recentRecords) {
      const parsed = new Date(rec.date);
      if (Number.isNaN(parsed.getTime())) continue;
      const key = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}`;
      const cur = buckets.get(key) ?? { present: 0, total: 0 };
      cur.total += 1;
      const st = (rec.status || "").toUpperCase();
      if (st === "PRESENT" || st === "LATE") {
        cur.present += 1;
      }
      buckets.set(key, cur);
    }

    const sixMonths: Array<{
      key: string;
      shortLabel: string;
      fullLabel: string;
      shortYearLabel: string;
      pct: number;
      present: number;
      total: number;
    }> = [];

    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const bucket = buckets.get(key);
      const isCurrent = offset === 0;
      const monthPct = bucket && bucket.total > 0
        ? Math.round((bucket.present / bucket.total) * 100)
        : isCurrent
          ? pct
          : 0;
      sixMonths.push({
        key,
        shortLabel: monthNames[d.getMonth()],
        fullLabel: `${fullMonthNames[d.getMonth()]} ${d.getFullYear()}`,
        shortYearLabel: `${monthNames[d.getMonth()]}, ${d.getFullYear()}`,
        pct: monthPct,
        present: bucket?.present ?? (isCurrent ? presentDays : 0),
        total: bucket?.total ?? (isCurrent ? totalDays : 0),
      });
    }

    return sixMonths;
  }, [recentRecords, pct, presentDays, totalDays]);

  const activeMonth = monthlyStats[selectedMonthIdx] ?? monthlyStats[monthlyStats.length - 1];
  const rangeLabel = monthlyStats.length >= 2
    ? `${monthlyStats[0].shortLabel} – ${monthlyStats[monthlyStats.length - 1].shortLabel}`
    : "This Term";
  const ringBorderColor = pct >= 75 ? STITCH_COLORS.emeraldAccent : pct >= 50 ? STITCH_COLORS.amberAccent : STITCH_COLORS.roseAccent;

  const calendarData = useMemo(() => {
    const fullMonthNames = [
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
    const { year, month } = calendarCursor;
    const firstDay = new Date(year, month, 1);
    // Monday = 0 ... Sunday = 6
    const leadingBlanks = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const recordMap = new Map<string, string>();
    for (const rec of recentRecords) {
      const parsed = new Date(rec.date);
      if (Number.isNaN(parsed.getTime())) continue;
      if (parsed.getFullYear() === year && parsed.getMonth() === month) {
        const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
        recordMap.set(key, (rec.status || "PRESENT").toUpperCase());
      }
    }

    let presentCount = 0;
    let absentCount = 0;
    let holidayOrLeaveCount = 0;
    const cells: Array<{ day: number | null; dateKey: string | null; status: string | null }> = [];

    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ day: null, dateKey: null, status: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const status = recordMap.get(dateKey) ?? null;
      if (status === "PRESENT") presentCount += 1;
      else if (status === "ABSENT") absentCount += 1;
      else if (status === "LEAVE" || status === "LATE" || status === "HOLIDAY") holidayOrLeaveCount += 1;
      cells.push({ day: d, dateKey, status });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateKey: null, status: null });
    }

    const weeks: Array<typeof cells> = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }

    const now = new Date();
    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
    const markedTotal = presentCount + absentCount + holidayOrLeaveCount;
    const displayPct = markedTotal > 0
      ? Math.round((presentCount / markedTotal) * 100)
      : isCurrentMonth
        ? pct
        : 0;
    const displayPresent = markedTotal > 0 ? presentCount : isCurrentMonth ? presentDays : 0;
    const displayTotal = markedTotal > 0 ? markedTotal : isCurrentMonth ? totalDays : 0;

    return {
      title: `${fullMonthNames[month]} ${year}`,
      weeks,
      presentCount: displayPresent,
      absentCount: markedTotal > 0 ? absentCount : isCurrentMonth ? absentDays : 0,
      holidayOrLeaveCount: markedTotal > 0 ? holidayOrLeaveCount : isCurrentMonth ? leaveDays : 0,
      displayPct,
      displayTotal,
    };
  }, [calendarCursor, recentRecords, pct, presentDays, absentDays, leaveDays, totalDays]);

  const shiftMonth = (delta: number) => {
    setSelectedDay(null);
    setCalendarCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  return (
    <View style={{ gap: 16 }}>
      {/* Apple-style Segmented Control */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.stitchSegmentedTrack}
      >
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
                styles.stitchSegmentedPill,
                active && styles.stitchSegmentedPillActive,
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? STITCH_COLORS.gradientStart : "#334155",
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {tab === "overview" ? (
        <View style={{ gap: 16 }}>
          {/* Overall Attendance Ring + Stats Card */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.stitchBentoCard, { padding: 16 }]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <View
                style={{
                  width: 108,
                  height: 108,
                  borderRadius: 54,
                  borderWidth: 10,
                  borderColor: ringBorderColor,
                  backgroundColor: "rgba(255, 255, 255, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 22,
                    fontWeight: "800",
                    fontFamily: "Archivo-Bold",
                    color: "#0F172A",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {pct}%
                </Text>
                <Text style={{ fontSize: 11, fontWeight: "600", color: "#334155" }}>
                  Attendance
                </Text>
              </View>

              <View style={{ flex: 1, gap: 8 }}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.emeraldAccent }} />
                    <Text style={{ fontSize: 12, color: "#334155" }}>Present</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                    {presentDays}
                  </Text>
                </View>

                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.roseAccent }} />
                    <Text style={{ fontSize: 12, color: "#334155" }}>Absent</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                    {absentDays}
                  </Text>
                </View>

                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.amberAccent }} />
                    <Text style={{ fontSize: 12, color: "#334155" }}>Leave</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                    {leaveDays}
                  </Text>
                </View>

                <View
                  style={[
                    styles.rowBetween,
                    { borderTopWidth: 1, borderTopColor: "rgba(148, 163, 184, 0.45)", paddingTop: 6 },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }}>Total</Text>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                    {totalDays}
                  </Text>
                </View>
              </View>
            </View>
          </LinearGradient>

          {/* Monthly Attendance Bar Chart Card */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.stitchBentoCard, { padding: 16, gap: 12 }]}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.stitchBentoTitle}>Monthly Attendance</Text>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#334155" }}>{rangeLabel}</Text>
            </View>

            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, paddingTop: 4 }}>
              <View style={{ height: 124, justifyContent: "space-between", alignItems: "flex-end", paddingRight: 4 }}>
                {["100%", "75%", "50%", "25%", "0%"].map((lbl) => (
                  <Text key={lbl} style={{ fontSize: 10, color: "#475569", fontVariant: ["tabular-nums"] }}>
                    {lbl}
                  </Text>
                ))}
              </View>

              <View
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "flex-end",
                  justifyContent: "space-between",
                  height: 124,
                  borderBottomWidth: 1,
                  borderBottomColor: "rgba(148, 163, 184, 0.5)",
                  paddingBottom: 4,
                  paddingHorizontal: 6,
                }}
              >
                {monthlyStats.map((m, idx) => {
                  const isSelected = idx === selectedMonthIdx;
                  const barHeight = Math.max(8, Math.round((Math.min(100, Math.max(0, m.pct)) / 100) * 112));
                  return (
                    <Pressable
                      key={m.key}
                      onPress={() => setSelectedMonthIdx(idx)}
                      style={{ alignItems: "center", justifyContent: "flex-end", height: "100%", flex: 1 }}
                    >
                      {isSelected ? (
                        <LinearGradient
                          colors={[STITCH_COLORS.neonCyan, STITCH_COLORS.gradientStart]}
                          start={{ x: 0.5, y: 0 }}
                          end={{ x: 0.5, y: 1 }}
                          style={{
                            width: 16,
                            height: barHeight,
                            borderTopLeftRadius: 999,
                            borderTopRightRadius: 999,
                          }}
                        />
                      ) : (
                        <View
                          style={{
                            width: 16,
                            height: barHeight,
                            borderTopLeftRadius: 999,
                            borderTopRightRadius: 999,
                            backgroundColor: "rgba(109, 40, 217, 0.32)",
                          }}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ flexDirection: "row", paddingLeft: 38 }}>
              {monthlyStats.map((m, idx) => {
                const isSelected = idx === selectedMonthIdx;
                return (
                  <Pressable
                    key={`${m.key}-lbl`}
                    onPress={() => setSelectedMonthIdx(idx)}
                    style={{ flex: 1, alignItems: "center" }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: isSelected ? "700" : "500",
                        color: isSelected ? STITCH_COLORS.gradientStart : "#334155",
                      }}
                    >
                      {m.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </LinearGradient>

          {/* This Month Highlight Card */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.stitchBentoCard, { padding: 14 }]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <MaterialIcons name="calendar-month" size={26} color={STITCH_COLORS.gradientStart} />
                <View>
                  <Text style={styles.stitchClassTitle}>
                    {selectedMonthIdx === monthlyStats.length - 1 ? "This Month" : "Selected Month"}
                  </Text>
                  <Text style={[styles.stitchClassSub, { fontVariant: ["tabular-nums"] }]}>
                    {activeMonth?.shortYearLabel ?? "Current Term"}
                  </Text>
                </View>
              </View>

              <View
                style={{
                  backgroundColor:
                    (activeMonth?.pct ?? pct) >= 75
                      ? STITCH_COLORS.emeraldContainer
                      : STITCH_COLORS.amberContainer,
                  borderRadius: 999,
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color:
                      (activeMonth?.pct ?? pct) >= 75
                        ? STITCH_COLORS.emeraldAccent
                        : STITCH_COLORS.amberAccent,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {activeMonth?.pct ?? pct}%
                </Text>
              </View>
            </View>
          </LinearGradient>

          {onNavigate && (
            <Pressable onPress={() => onNavigate("attendance")}>
              <LinearGradient
                colors={STITCH_GRADIENTS.cta}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={{
                  borderRadius: 999,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <MaterialIcons name="event-note" size={18} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700" }}>
                  Apply for Leave &amp; Full Calendar
                </Text>
              </LinearGradient>
            </Pressable>
          )}
        </View>
      ) : (
        /* Monthly Panel */
        <View style={{ gap: 16 }}>
          {/* Glowing Gradient Month Selector Hero Card */}
          <LinearGradient
            colors={STITCH_GRADIENTS.cta}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[
              styles.stitchHeroScheduleCard,
              { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
            ]}
          >
            <Pressable
              onPress={() => shiftMonth(-1)}
              accessibilityLabel="Previous month"
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "rgba(15, 12, 41, 0.35)",
                borderWidth: 1,
                borderColor: "rgba(255, 255, 255, 0.25)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="chevron-left" size={22} color="#FFFFFF" />
            </Pressable>

            <View style={{ alignItems: "center", flex: 1 }}>
              <Text style={styles.stitchHeroTitle}>{calendarData.title}</Text>
              <Text style={[styles.stitchHeroSub, { fontVariant: ["tabular-nums"] }]}>
                {calendarData.displayPct}% Present • {calendarData.presentCount}/{calendarData.displayTotal} Days
              </Text>
            </View>

            <Pressable
              onPress={() => shiftMonth(1)}
              accessibilityLabel="Next month"
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "rgba(15, 12, 41, 0.35)",
                borderWidth: 1,
                borderColor: "rgba(255, 255, 255, 0.25)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="chevron-right" size={22} color="#FFFFFF" />
            </Pressable>
          </LinearGradient>

          {/* Monthly Attendance Calendar Card */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.stitchBentoCard, { padding: 16, gap: 12 }]}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <View key={d} style={{ flex: 1, alignItems: "center" }}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: "#475569" }}>{d}</Text>
                </View>
              ))}
            </View>

            <View style={{ gap: 6 }}>
              {calendarData.weeks.map((week, wIdx) => (
                <View key={`week-${wIdx}`} style={{ flexDirection: "row", gap: 4 }}>
                  {week.map((cell, cIdx) => {
                    if (!cell.day) {
                      return <View key={`blank-${wIdx}-${cIdx}`} style={{ flex: 1, height: 34 }} />;
                    }
                    const st = cell.status;
                    const bg = st === "PRESENT"
                      ? STITCH_COLORS.emeraldContainer
                      : st === "ABSENT"
                        ? STITCH_COLORS.roseContainer
                        : st === "LEAVE" || st === "LATE" || st === "HOLIDAY"
                          ? STITCH_COLORS.amberContainer
                          : "transparent";
                    const fg = st === "PRESENT"
                      ? STITCH_COLORS.emeraldAccent
                      : st === "ABSENT"
                        ? STITCH_COLORS.roseAccent
                          : st === "LEAVE" || st === "LATE" || st === "HOLIDAY"
                            ? STITCH_COLORS.amberAccent
                            : "#475569";
                    const isSelected = selectedDay?.dateKey === cell.dateKey;
                    return (
                      <Pressable
                        key={cell.dateKey ?? `d-${wIdx}-${cIdx}`}
                        onPress={() =>
                          setSelectedDay({
                            dateKey: cell.dateKey!,
                            status: st ?? "Not Marked",
                          })
                        }
                        style={{
                          flex: 1,
                          height: 34,
                          borderRadius: 17,
                          backgroundColor: bg,
                          borderWidth: isSelected ? 1.5 : 0,
                          borderColor: STITCH_COLORS.gradientStart,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: st ? "700" : "500",
                            color: fg,
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {cell.day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>

            {selectedDay && (
              <View
                style={{
                  backgroundColor: "rgba(255, 255, 255, 0.7)",
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {selectedDay.dateKey}
                </Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                  {selectedDay.status}
                </Text>
              </View>
            )}

            {/* Calendar Legend */}
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: "rgba(148, 163, 184, 0.45)",
                paddingTop: 10,
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.emeraldAccent }} />
                <Text style={{ fontSize: 11, fontWeight: "600", color: "#334155", fontVariant: ["tabular-nums"] }}>
                  Present ({calendarData.presentCount})
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.roseAccent }} />
                <Text style={{ fontSize: 11, fontWeight: "600", color: "#334155", fontVariant: ["tabular-nums"] }}>
                  Absent ({calendarData.absentCount})
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.amberAccent }} />
                <Text style={{ fontSize: 11, fontWeight: "600", color: "#334155", fontVariant: ["tabular-nums"] }}>
                  Holiday ({calendarData.holidayOrLeaveCount})
                </Text>
              </View>
            </View>
          </LinearGradient>

          {/* Previous Months Summary */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.stitchGroupedListCard}
          >
            {[...monthlyStats].reverse().map((m, idx) => {
              const isGood = m.pct >= 75;
              const ratioText = m.total > 0 ? `${m.pct}% (${m.present}/${m.total})` : `${m.pct}%`;
              const [yrStr, moStr] = m.key.split("-");
              return (
                <Pressable
                  key={m.key}
                  onPress={() => {
                    const yr = Number(yrStr);
                    const mo = Number(moStr) - 1;
                    if (!Number.isNaN(yr) && !Number.isNaN(mo)) {
                      setSelectedDay(null);
                      setCalendarCursor({ year: yr, month: mo });
                    }
                  }}
                  style={[
                    styles.stitchClassRow,
                    { justifyContent: "space-between" },
                    idx > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    },
                  ]}
                >
                  <Text style={styles.stitchClassTitle}>{m.fullLabel}</Text>
                  <View
                    style={{
                      backgroundColor: isGood ? STITCH_COLORS.emeraldContainer : "rgba(255, 255, 255, 0.72)",
                      borderRadius: 999,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: isGood ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.gradientStart,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {ratioText}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </LinearGradient>
        </View>
      )}
    </View>
  );
}

export function StudentFeesScreen({
  data,
  onNavigate,
}: {
  isDark: boolean;
  data: MobileParentDashboardData | null;
  onNavigate?: (screen: ParentMobileScreen) => void;
}) {
  const [tab, setTab] = useState<"overview" | "history">("overview");

  const fee = data?.feeSummary;
  const total = fee?.totalAmount ?? 0;
  const paid = fee?.paidAmount ?? 0;
  const due = fee?.dueAmount ?? Math.max(0, total - paid);
  const receipts = fee?.recentReceipts ?? [];

  const tuitionShare = total > 0 ? Math.round(total * 0.625) : 0;
  const transportShare = total > 0 ? Math.round(total * 0.25) : 0;
  const otherShare = Math.max(0, total - tuitionShare - transportShare);
  const nextDueLabel = due > 0 ? "Due Soon" : "All Clear";

  return (
    <View style={{ gap: 16 }}>
      {/* Apple-style Segmented Control */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.stitchSegmentedTrack}
      >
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
                styles.stitchSegmentedPill,
                active && styles.stitchSegmentedPillActive,
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? STITCH_COLORS.gradientStart : "#334155",
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {tab === "overview" ? (
        <View style={{ gap: 16 }}>
          {/* Glowing Gradient Total Fees Hero Card */}
          <LinearGradient
            colors={STITCH_GRADIENTS.cta}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[
              styles.stitchHeroScheduleCard,
              { flexDirection: "row", alignItems: "center", gap: 14 },
            ]}
          >
            <MaterialIcons name="account-balance-wallet" size={34} color={STITCH_COLORS.neonCyan} />
            <View style={{ flex: 1 }}>
              <Text style={styles.stitchHeroSub}>Total Fees (Annual)</Text>
              <Text
                style={[
                  styles.stitchHeroTitle,
                  { fontSize: 24, fontVariant: ["tabular-nums"], marginTop: 2 },
                ]}
              >
                ₹ {total.toLocaleString()}
              </Text>
            </View>
          </LinearGradient>

          {/* Payment Summary Card */}
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.stitchGroupedListCard}
          >
            <View style={[styles.stitchClassRow, { justifyContent: "space-between" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <MaterialIcons name="check-circle" size={22} color={STITCH_COLORS.emeraldAccent} />
                <Text style={styles.stitchClassSub}>Paid</Text>
              </View>
              <Text style={[styles.stitchClassTitle, { fontVariant: ["tabular-nums"] }]}>
                ₹ {paid.toLocaleString()}
              </Text>
            </View>

            <View
              style={[
                styles.stitchClassRow,
                {
                  justifyContent: "space-between",
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <MaterialIcons name="schedule" size={22} color={STITCH_COLORS.amberAccent} />
                <Text style={styles.stitchClassSub}>Due</Text>
              </View>
              <View
                style={{
                  backgroundColor: due > 0 ? STITCH_COLORS.amberContainer : STITCH_COLORS.emeraldContainer,
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: due > 0 ? STITCH_COLORS.amberAccent : STITCH_COLORS.emeraldAccent,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  ₹ {due.toLocaleString()}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.stitchClassRow,
                {
                  justifyContent: "space-between",
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <MaterialIcons name="calendar-today" size={20} color={STITCH_COLORS.gradientStart} />
                <Text style={styles.stitchClassSub}>Next Due Date</Text>
              </View>
              <Text style={[styles.stitchClassTitle, { fontVariant: ["tabular-nums"] }]}>
                {nextDueLabel}
              </Text>
            </View>
          </LinearGradient>

          {/* Pay Now CTA */}
          {onNavigate && (
            <Pressable onPress={() => onNavigate("fees")}>
              <LinearGradient
                colors={STITCH_GRADIENTS.cta}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={{
                  height: 48,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.5)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "700" }}>
                  Pay Now
                </Text>
              </LinearGradient>
            </Pressable>
          )}

          {/* Fee Breakdown */}
          <View style={{ gap: 8 }}>
            <Text style={styles.stitchSectionTitleWhite}>Fee Breakdown</Text>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.stitchGroupedListCard}
            >
              <View style={[styles.stitchClassRow, { justifyContent: "space-between" }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <MaterialIcons name="school" size={22} color={STITCH_COLORS.gradientStart} />
                  <Text style={styles.stitchClassTitle}>Tuition Fee</Text>
                </View>
                <Text style={[styles.stitchClassTitle, { fontVariant: ["tabular-nums"] }]}>
                  ₹ {tuitionShare.toLocaleString()}
                </Text>
              </View>

              <View
                style={[
                  styles.stitchClassRow,
                  {
                    justifyContent: "space-between",
                    borderTopWidth: 1,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  },
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <MaterialIcons name="directions-bus" size={22} color={STITCH_COLORS.skyAccent} />
                  <Text style={styles.stitchClassTitle}>Transport Fee</Text>
                </View>
                <Text style={[styles.stitchClassTitle, { fontVariant: ["tabular-nums"] }]}>
                  ₹ {transportShare.toLocaleString()}
                </Text>
              </View>

              <View
                style={[
                  styles.stitchClassRow,
                  {
                    justifyContent: "space-between",
                    borderTopWidth: 1,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  },
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <MaterialIcons name="layers" size={22} color={STITCH_COLORS.emeraldAccent} />
                  <Text style={styles.stitchClassTitle}>Other Fee</Text>
                </View>
                <Text style={[styles.stitchClassTitle, { fontVariant: ["tabular-nums"] }]}>
                  ₹ {otherShare.toLocaleString()}
                </Text>
              </View>
            </LinearGradient>
          </View>
        </View>
      ) : (
        /* History Panel */
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedListCard}
        >
          {receipts.length > 0 ? (
            receipts.map((r, idx) => (
              <Pressable
                key={`${r.receiptNumber ?? idx}`}
                onPress={() => onNavigate?.("fees")}
                style={[
                  styles.stitchClassRow,
                  { justifyContent: "space-between" },
                  idx > 0 && {
                    borderTopWidth: 1,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.stitchClassTitle} numberOfLines={1}>
                    {r.receiptNumber || "Fee Receipt"}
                  </Text>
                  <Text style={[styles.stitchClassSub, { fontVariant: ["tabular-nums"] }]} numberOfLines={1}>
                    {r.paidAt || r.status || "Paid"}
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "700",
                    color: STITCH_COLORS.emeraldAccent,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  ₹ {(r.amount ?? 0).toLocaleString()}
                </Text>
              </Pressable>
            ))
          ) : (
            <View style={{ padding: 16 }}>
              <Text style={styles.stitchClassSub}>No receipts recorded yet.</Text>
            </View>
          )}
        </LinearGradient>
      )}
    </View>
  );
}

export function StudentTimetableScreen({
  data,
}: {
  isDark: boolean;
  data: MobileParentDashboardData | null;
}) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
  const [selectedDay, setSelectedDay] = useState<(typeof days)[number]>(() => {
    const todayIdx = new Date().getDay();
    if (todayIdx >= 1 && todayIdx <= 6) return days[todayIdx - 1];
    return "Mon";
  });

  const daySlots = useMemo(() => {
    const all = data?.timetableSlots ?? [];
    return all
      .filter((s) => s.day.toLowerCase().startsWith(selectedDay.toLowerCase()))
      .sort((a, b) => (a.periodNumber ?? 0) - (b.periodNumber ?? 0));
  }, [data?.timetableSlots, selectedDay]);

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
      { icon: "translate", color: STITCH_COLORS.roseAccent },
      { icon: "computer", color: STITCH_COLORS.gradientStart },
    ];
    return palette[idx % palette.length];
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Day Selector Pill Bar */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.stitchSegmentedTrack}
      >
        {days.map((day) => {
          const active = selectedDay === day;
          return (
            <Pressable
              key={day}
              onPress={() => setSelectedDay(day)}
              style={[
                styles.stitchSegmentedPill,
                active && styles.stitchSegmentedPillActive,
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? STITCH_COLORS.gradientStart : "#334155",
                }}
              >
                {day}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {/* Daily Timetable Schedule */}
      {daySlots.length > 0 ? (
        <View style={{ gap: 8 }}>
          {daySlots.map((slot, idx) => {
            const lower = (slot.subjectName || "").toLowerCase();
            const isBreak = lower.includes("break") || lower.includes("recess") || lower.includes("lunch");

            if (isBreak) {
              return (
                <LinearGradient
                  key={`${slot.day}-${slot.periodNumber}-${idx}`}
                  colors={STITCH_GRADIENTS.cta}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={{
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: "rgba(34, 211, 238, 0.5)",
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: "rgba(255, 255, 255, 0.95)",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {slot.startTime && slot.endTime
                      ? `${slot.startTime} – ${slot.endTime}`
                      : slot.startTime || `Period ${slot.periodNumber}`}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <MaterialIcons name="local-cafe" size={18} color={STITCH_COLORS.neonCyan} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                      {slot.subjectName || "Break"}
                    </Text>
                  </View>
                </LinearGradient>
              );
            }

            const meta = subjectIconMeta(slot.subjectName || "", idx);
            return (
              <LinearGradient
                key={`${slot.day}-${slot.periodNumber}-${idx}`}
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.stitchBentoCard,
                  { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 },
                ]}
              >
                <View style={{ width: 76 }}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: "#0F172A",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {slot.startTime || `Period ${slot.periodNumber}`}
                  </Text>
                  {slot.endTime ? (
                    <Text
                      style={{
                        fontSize: 11,
                        color: "#334155",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {slot.endTime}
                    </Text>
                  ) : null}
                </View>

                <MaterialIcons name={meta.icon} size={26} color={meta.color} />

                <View style={{ flex: 1 }}>
                  <Text style={styles.stitchClassTitle} numberOfLines={1}>
                    {slot.subjectName}
                  </Text>
                  <Text style={styles.stitchClassSub} numberOfLines={1}>
                    {slot.teacherName || "Class Teacher"}
                  </Text>
                </View>
              </LinearGradient>
            );
          })}
        </View>
      ) : (
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.stitchBentoCard, { padding: 16 }]}
        >
          <Text style={styles.stitchClassSub}>
            No classes scheduled for {selectedDay}.
          </Text>
        </LinearGradient>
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
  stitchSegmentedTrack: {
    flexDirection: "row",
    borderRadius: 9999,
    padding: 4,
    gap: 4,
  },
  stitchSegmentedPill: {
    flex: 1,
    borderRadius: 9999,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  stitchSegmentedPillActive: {
    backgroundColor: "#FFFFFF",
  },
});
