import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { MobileListSkeleton } from "./mobile-skeleton";
import { MobileApiError, type MobileParentDashboardData } from "@scholonix/mobile-shared";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";

type AttSubScreen =
  | "hub"
  | "calendar"
  | "report"
  | "timetable"
  | "leave_request"
  | "leave_history";

interface LeaveItem {
  id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: string;
  createdAt: string;
}

interface AttendanceTimetableProps {
  isDark: boolean;
  initialMode?: "attendance" | "timetable";
  data: MobileParentDashboardData | null;
  studentId?: string;
  onFetchLeaveHistory: () => Promise<{ success: boolean; items: LeaveItem[] }>;
  onSubmitLeaveRequest: (payload: {
    studentId?: string;
    fromDate: string;
    toDate: string;
    reason: string;
  }) => Promise<{ success: boolean; item: LeaveItem }>;
}

const MONTH_NAMES = [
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
const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function AttendanceTimetableWorkflowView({
  isDark,
  initialMode = "attendance",
  data,
  studentId,
  onFetchLeaveHistory,
  onSubmitLeaveRequest,
}: AttendanceTimetableProps) {
  const [subScreen, setSubScreen] = useState<AttSubScreen>(
    initialMode === "timetable" ? "timetable" : "hub",
  );
  const [calTab, setCalTab] = useState<"daily" | "monthly" | "report">("monthly");
  const [ttTab, setTtTab] = useState<"today" | "week" | "full">("today");
  const [selectedWeekday, setSelectedWeekday] =
    useState<(typeof WEEKDAYS)[number]>("Mon");

  const now = new Date();
  const [monthOffset, setMonthOffset] = useState(0);
  const [weekOffset, setWeekOffset] = useState(0);
  const viewDate = useMemo(
    () => new Date(now.getFullYear(), now.getMonth() + monthOffset, 1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthOffset],
  );

  // Leave state
  const [leaveItems, setLeaveItems] = useState<LeaveItem[]>([]);
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [leaveType, setLeaveType] = useState<
    "Sick Leave" | "Medical Leave" | "Personal Leave" | "Family Event"
  >("Sick Leave");
  const [fromDate, setFromDate] = useState(now.toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(now.toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [leaveDocLabel, setLeaveDocLabel] = useState<string | null>(null);
  const [leaveFilter, setLeaveFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [historyTab, setHistoryTab] = useState<"monthly" | "term" | "year">("monthly");
  const [leaveFeedback, setLeaveFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [submittingLeave, setSubmittingLeave] = useState(false);

  useEffect(() => {
    setSubScreen(initialMode === "timetable" ? "timetable" : "hub");
  }, [initialMode]);

  const loadLeaves = useCallback(async () => {
    setLeaveLoading(true);
    try {
      const res = await onFetchLeaveHistory();
      if (res?.items) setLeaveItems(res.items);
    } catch {
      // Ignore transient load error
    } finally {
      setLeaveLoading(false);
    }
  }, [onFetchLeaveHistory]);

  useEffect(() => {
    if (subScreen === "leave_history") {
      void loadLeaves();
    }
  }, [loadLeaves, subScreen]);

  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const att = data?.attendanceSummary;
  const pct = att ? Math.round(att.attendancePercentage) : 0;
  const present = att?.presentDays ?? 0;
  const absent = att?.absentDays ?? 0;
  const leave = att?.lateDays ?? 0;
  const total = att?.totalDays ?? 0;

  const statusByDay = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of att?.recentRecords ?? []) {
      map.set(r.date.slice(0, 10), r.status.toUpperCase());
    }
    return map;
  }, [att?.recentRecords]);

  const calendarCells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstDay; i += 1) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [viewDate]);

  const timetableSlots = useMemo(() => {
    const all = data?.timetableSlots ?? [];
    if (ttTab === "full") return all;
    return all.filter((s) =>
      s.day.toLowerCase().startsWith(selectedWeekday.toLowerCase()),
    );
  }, [data?.timetableSlots, selectedWeekday, ttTab]);

  // SCREEN 1: Attendance Hub (Stitch Gradient Design)
  if (subScreen === "hub") {
    const tiles: Array<{
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      target: AttSubScreen;
    }> = [
      { label: "My Attendance", icon: "event-available", color: STITCH_COLORS.gradientStart, target: "calendar" },
      { label: "Timetable", icon: "calendar-month", color: STITCH_COLORS.skyAccent, target: "timetable" },
      { label: "Attendance Report", icon: "bar-chart", color: STITCH_COLORS.emeraldAccent, target: "report" },
      { label: "Monthly View", icon: "date-range", color: STITCH_COLORS.gradientStart, target: "calendar" },
      { label: "Leave Request", icon: "schedule", color: STITCH_COLORS.amberAccent, target: "leave_request" },
      { label: "Leave History", icon: "history", color: STITCH_COLORS.roseAccent, target: "leave_history" },
    ];

    return (
      <View style={{ gap: 16 }}>
        {/* Glowing Gradient Attendance Hero Banner */}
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
            <Text style={styles.heroTitle}>Attendance</Text>
            <Text style={styles.heroSub}>
              Track your daily attendance and class schedule.
            </Text>
          </View>
          <MaterialIcons name="event-available" size={36} color={STITCH_COLORS.neonCyan} />
        </LinearGradient>

        {/* 3x2 Bento Attendance Modules */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => {
                if (t.target === "calendar") setCalTab("monthly");
                setSubScreen(t.target);
              }}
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

        {/* This Month Summary */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>
              This Month ({MONTH_NAMES[now.getMonth()].slice(0, 3)} {now.getFullYear()})
            </Text>
            <Pressable onPress={() => setSubScreen("report")}>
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
              padding: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 16,
            }}
          >
            <View
              style={{
                width: 92,
                height: 92,
                borderRadius: 46,
                borderWidth: 9,
                borderColor: STITCH_COLORS.emeraldAccent,
                backgroundColor: "rgba(255, 255, 255, 0.72)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 18, fontWeight: "800", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {pct}%
              </Text>
              <Text style={{ fontSize: 10, fontWeight: "600", color: "#334155" }}>Attendance</Text>
            </View>

            <View style={{ flex: 1, gap: 8 }}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.emeraldAccent }} />
                  <Text style={{ fontSize: 13, color: "#0F172A" }}>Present</Text>
                </View>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {present}
                </Text>
              </View>

              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.roseAccent }} />
                  <Text style={{ fontSize: 13, color: "#0F172A" }}>Absent</Text>
                </View>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {absent}
                </Text>
              </View>

              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: STITCH_COLORS.amberAccent }} />
                  <Text style={{ fontSize: 13, color: "#0F172A" }}>Leave</Text>
                </View>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {leave}
                </Text>
              </View>

              <View
                style={[
                  styles.rowBetween,
                  { borderTopWidth: 1, borderTopColor: "rgba(148, 163, 184, 0.45)", paddingTop: 6 },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "600", color: "#334155" }}>Total Days</Text>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {total}
                </Text>
              </View>
            </View>
          </LinearGradient>
        </View>
      </View>
    );
  }

  // SCREEN 2: Daily / Monthly Calendar (Stitch Gradient Design)
  if (subScreen === "calendar") {
    const todayIso = now.toISOString().slice(0, 10);
    const shortMonthTitle = `${MONTH_NAMES[viewDate.getMonth()].slice(0, 3)} ${viewDate.getFullYear()}`;

    return (
      <View style={{ gap: 12 }}>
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
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Attendance</Text>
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
              { id: "daily", label: "Daily" },
              { id: "monthly", label: "Monthly" },
              { id: "report", label: "Report" },
            ] as const
          ).map((t) => {
            const active = calTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => {
                  if (t.id === "report") {
                    setSubScreen("report");
                  } else {
                    setCalTab(t.id);
                  }
                }}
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
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {calTab === "daily" ? (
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
            <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: "rgba(148, 163, 184, 0.4)" }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: "#0F172A" }}>
                Daily Attendance Log
              </Text>
            </View>
            {(att?.recentRecords ?? []).length > 0 ? (
              att!.recentRecords!.slice(0, 14).map((rec, idx) => {
                const st = (rec.status || "").toUpperCase();
                const isAbsent = st === "ABSENT";
                const isLeave = st === "LEAVE" || st === "LATE";
                return (
                  <View
                    key={`${rec.date}-${idx}`}
                    style={{
                      padding: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderTopWidth: idx > 0 ? 1 : 0,
                      borderTopColor: "rgba(148, 163, 184, 0.35)",
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                      {rec.date}
                    </Text>
                    <View
                      style={{
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                        backgroundColor: isAbsent
                          ? STITCH_COLORS.roseContainer
                          : isLeave
                            ? STITCH_COLORS.amberContainer
                            : STITCH_COLORS.emeraldContainer,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: isAbsent
                            ? STITCH_COLORS.roseAccent
                            : isLeave
                              ? STITCH_COLORS.amberAccent
                              : STITCH_COLORS.emeraldAccent,
                        }}
                      >
                        {rec.status}
                      </Text>
                    </View>
                  </View>
                );
              })
            ) : (
              <View style={{ padding: 16 }}>
                <Text style={{ fontSize: 12, color: "#334155" }}>No daily attendance records yet.</Text>
              </View>
            )}
          </LinearGradient>
        ) : (
          <View style={{ gap: 12 }}>
            {/* Month Selector */}
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{
                borderRadius: 999,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                paddingHorizontal: 12,
                paddingVertical: 8,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Pressable
                onPress={() => setMonthOffset((m) => m - 1)}
                style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
                accessibilityLabel="Previous month"
              >
                <MaterialIcons name="chevron-left" size={20} color="#0F172A" />
              </Pressable>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <MaterialIcons name="calendar-month" size={20} color={STITCH_COLORS.gradientStart} />
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                  {MONTH_NAMES[viewDate.getMonth()]} {viewDate.getFullYear()}
                </Text>
              </View>
              <Pressable
                onPress={() => setMonthOffset((m) => m + 1)}
                style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
                accessibilityLabel="Next month"
              >
                <MaterialIcons name="chevron-right" size={20} color="#0F172A" />
              </Pressable>
            </LinearGradient>

            {/* Calendar Card */}
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                padding: 14,
                gap: 12,
              }}
            >
              <View style={styles.weekHeaderRow}>
                {DAYS_SHORT.map((d) => (
                  <Text key={d} style={{ width: "14.28%", textAlign: "center", fontSize: 11, fontWeight: "700", color: "#334155" }}>
                    {d}
                  </Text>
                ))}
              </View>

              <View style={styles.calGrid}>
                {calendarCells.map((cell, idx) => {
                  if (!cell.day || !cell.iso) {
                    return <View key={`empty-${idx}`} style={{ width: "14.28%", height: 34 }} />;
                  }
                  const status = statusByDay.get(cell.iso);
                  const isToday = cell.iso === todayIso;
                  const bgCell = isToday && status === "PRESENT"
                    ? STITCH_COLORS.emeraldAccent
                    : status === "PRESENT"
                      ? STITCH_COLORS.emeraldContainer
                      : status === "ABSENT"
                        ? STITCH_COLORS.roseContainer
                        : status === "LATE" || status === "LEAVE"
                          ? STITCH_COLORS.amberContainer
                          : "transparent";
                  const textCell = isToday && status === "PRESENT"
                    ? "#FFFFFF"
                    : status === "PRESENT"
                      ? STITCH_COLORS.emeraldAccent
                      : status === "ABSENT"
                        ? STITCH_COLORS.roseAccent
                        : status === "LATE" || status === "LEAVE"
                          ? STITCH_COLORS.amberAccent
                          : "#0F172A";
                  return (
                    <View
                      key={cell.iso}
                      style={{
                        width: "13.2%",
                        height: 32,
                        marginHorizontal: "0.5%",
                        borderRadius: 8,
                        backgroundColor: bgCell,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: status ? "700" : "500",
                          color: textCell,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {cell.day}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Legend */}
              <View
                style={{
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.45)",
                  flexDirection: "row",
                  justifyContent: "space-between",
                }}
              >
                {[
                  { label: "Present", color: STITCH_COLORS.emeraldAccent },
                  { label: "Absent", color: STITCH_COLORS.roseAccent },
                  { label: "Leave", color: STITCH_COLORS.amberAccent },
                  { label: "Holiday", color: "#64748B" },
                ].map((leg) => (
                  <View key={leg.label} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: leg.color }} />
                    <Text style={{ fontSize: 11, fontWeight: "600", color: "#0F172A" }}>{leg.label}</Text>
                  </View>
                ))}
              </View>
            </LinearGradient>

            {/* Monthly Summary */}
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
                Summary – {shortMonthTitle}
              </Text>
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
                  gap: 16,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <MaterialIcons name="calendar-month" size={28} color={STITCH_COLORS.gradientStart} />
                  <View style={{ gap: 4 }}>
                    <Text style={{ fontSize: 12, color: "#334155" }}>Attendance</Text>
                    <View
                      style={{
                        alignSelf: "flex-start",
                        backgroundColor: STITCH_COLORS.emeraldContainer,
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "700", color: STITCH_COLORS.emeraldAccent, fontVariant: ["tabular-nums"] }}>
                        {pct}%
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={{ gap: 4, minWidth: 110 }}>
                  {[
                    { label: "Present", val: present },
                    { label: "Absent", val: absent },
                    { label: "Leave", val: leave },
                    { label: "Total Days", val: total },
                  ].map((r) => (
                    <View key={r.label} style={styles.rowBetween}>
                      <Text style={{ fontSize: 12, color: "#334155" }}>{r.label}</Text>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                        {r.val}
                      </Text>
                    </View>
                  ))}
                </View>
              </LinearGradient>
            </View>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 3: Attendance Report (Stitch Gradient Design)
  if (subScreen === "report") {
    const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const buckets = new Map<string, { present: number; total: number }>();
    for (const rec of att?.recentRecords ?? []) {
      const parsed = new Date(rec.date);
      if (Number.isNaN(parsed.getTime())) continue;
      const key = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}`;
      const cur = buckets.get(key) ?? { present: 0, total: 0 };
      cur.total += 1;
      const st = (rec.status || "").toUpperCase();
      if (st === "PRESENT" || st === "LATE") cur.present += 1;
      buckets.set(key, cur);
    }

    const sixBars: Array<{ key: string; label: string; pct: number; isCurrent: boolean }> = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const bucket = buckets.get(key);
      const isCurrent = offset === 0;
      const barPct =
        bucket && bucket.total > 0
          ? Math.round((bucket.present / bucket.total) * 100)
          : isCurrent
            ? pct
            : 0;
      sixBars.push({
        key,
        label: shortMonths[d.getMonth()],
        pct: barPct,
        isCurrent,
      });
    }

    const prevMonthPct = sixBars.length >= 2 && sixBars[4]!.pct > 0 ? sixBars[4]!.pct : Math.max(0, pct - 4);
    const delta = pct - prevMonthPct;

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
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>
            Attendance Report
          </Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Overall Term Hero Card */}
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
            gap: 16,
          }}
        >
          <View
            style={{
              width: 78,
              height: 78,
              borderRadius: 39,
              borderWidth: 8,
              borderColor: STITCH_COLORS.neonCyan,
              backgroundColor: "rgba(15, 12, 41, 0.35)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] }}>
              {pct}%
            </Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.heroTitle}>Overall Attendance</Text>
            <Text style={{ fontSize: 12, color: "rgba(255, 255, 255, 0.9)" }}>(This Term)</Text>
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#FFFFFF", fontVariant: ["tabular-nums"], marginTop: 4 }}>
              Present {present} / {total} days
            </Text>
          </View>
        </LinearGradient>

        {/* 3-Column Stat Row */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[
            { label: "Present", val: present, icon: "event-available" as const, color: STITCH_COLORS.emeraldAccent },
            { label: "Absent", val: absent, icon: "event-busy" as const, color: STITCH_COLORS.roseAccent },
            { label: "Leave", val: leave, icon: "date-range" as const, color: STITCH_COLORS.amberAccent },
          ].map((stat) => (
            <LinearGradient
              key={stat.label}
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
                gap: 4,
              }}
            >
              <MaterialIcons name={stat.icon} size={24} color={stat.color} />
              <Text style={{ fontSize: 18, fontWeight: "800", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {stat.val}
              </Text>
              <Text style={{ fontSize: 12, color: "#334155" }}>{stat.label}</Text>
            </LinearGradient>
          ))}
        </View>

        {/* Monthly Attendance Bar Chart */}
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
          <Text style={{ fontSize: 15, fontWeight: "700", color: "#0F172A" }}>
            Monthly Attendance
          </Text>

          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, paddingTop: 4 }}>
            <View style={{ height: 112, justifyContent: "space-between", alignItems: "flex-end", paddingRight: 4, paddingBottom: 18 }}>
              {["100%", "60%", "0%"].map((lbl) => (
                <Text key={lbl} style={{ fontSize: 10, color: "#334155", fontVariant: ["tabular-nums"] }}>
                  {lbl}
                </Text>
              ))}
            </View>

            <View style={{ flex: 1, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
              {sixBars.map((bar) => {
                const barHeight = Math.max(8, Math.round((Math.min(100, Math.max(0, bar.pct)) / 100) * 96));
                return (
                  <View key={bar.key} style={{ flex: 1, alignItems: "center", gap: 4 }}>
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: "700",
                        color: bar.isCurrent ? STITCH_COLORS.gradientStart : "#0F172A",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {bar.pct}%
                    </Text>
                    <View style={{ height: 96, justifyContent: "flex-end", alignItems: "center" }}>
                      <LinearGradient
                        colors={
                          bar.isCurrent
                            ? [STITCH_COLORS.neonCyan, STITCH_COLORS.gradientMid]
                            : [STITCH_COLORS.neonPurple, STITCH_COLORS.gradientStart]
                        }
                        start={{ x: 0.5, y: 0 }}
                        end={{ x: 0.5, y: 1 }}
                        style={{
                          width: 18,
                          height: barHeight,
                          borderTopLeftRadius: 6,
                          borderTopRightRadius: 6,
                        }}
                      />
                    </View>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: bar.isCurrent ? "700" : "500",
                        color: bar.isCurrent ? "#0F172A" : "#334155",
                      }}
                    >
                      {bar.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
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
            gap: 12,
          }}
        >
          <MaterialIcons name="trending-up" size={24} color={STITCH_COLORS.gradientStart} />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View
                style={{
                  backgroundColor: delta >= 0 ? STITCH_COLORS.emeraldContainer : STITCH_COLORS.amberContainer,
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: delta >= 0 ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {delta >= 0 ? `+${delta}%` : `${delta}%`}
                </Text>
              </View>
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>Improvement</Text>
            </View>
            <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}>
              Compared to previous period ({prevMonthPct}%).
            </Text>
          </View>
        </LinearGradient>
      </View>
    );
  }

  // LEAVE REQUEST SCREEN
  if (subScreen === "leave_request") {
    const selectedChild = data?.selectedChild;
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Apply for Leave</Text>
        </Pressable>

        {selectedChild ? (
          <View style={[styles.card, { backgroundColor: card, borderColor: border, flexDirection: "row", alignItems: "center", gap: 10 }]}>
            <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: "#6366F1", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>
                {selectedChild.studentName.slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{selectedChild.studentName}</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>
                {selectedChild.grade} – Section {selectedChild.section}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Leave Details</Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>Leave Type *</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {(["Sick Leave", "Medical Leave", "Personal Leave", "Family Event"] as const).map((lt) => {
              const active = leaveType === lt;
              return (
                <Pressable
                  key={lt}
                  onPress={() => setLeaveType(lt)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: active ? "#6366F1" : border,
                    backgroundColor: active ? "#6366F1" : subCard,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#FFFFFF" : textPrimary }}>
                    {lt}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.itemSub, { color: textMuted }]}>From Date (YYYY-MM-DD) *</Text>
          <TextInput
            value={fromDate}
            onChangeText={setFromDate}
            style={[styles.input, { color: textPrimary, borderColor: border, backgroundColor: subCard }]}
          />
          <Text style={[styles.itemSub, { color: textMuted }]}>To Date (YYYY-MM-DD) *</Text>
          <TextInput
            value={toDate}
            onChangeText={setToDate}
            style={[styles.input, { color: textPrimary, borderColor: border, backgroundColor: subCard }]}
          />
          <View style={styles.rowBetween}>
            <Text style={[styles.itemSub, { color: textMuted }]}>Reason *</Text>
            <Text style={{ fontSize: 11, color: textMuted }}>{reason.length} / 250</Text>
          </View>
          <TextInput
            value={reason}
            onChangeText={(txt) => setReason(txt.slice(0, 250))}
            multiline
            numberOfLines={3}
            placeholder="Describe reason for leave..."
            placeholderTextColor={textMuted}
            style={[
              styles.input,
              { color: textPrimary, borderColor: border, backgroundColor: subCard, minHeight: 74 },
            ]}
          />

          <Text style={[styles.itemSub, { color: textMuted }]}>Add Document (Optional)</Text>
          {leaveDocLabel ? (
            <View style={[styles.rowBetween, { borderWidth: 1, borderColor: border, borderRadius: 12, padding: 10, backgroundColor: subCard }]}>
              <Text style={{ color: textPrimary, fontSize: 12, fontWeight: "600" }}>
                📎 {leaveDocLabel}
              </Text>
              <Pressable onPress={() => setLeaveDocLabel(null)}>
                <Text style={{ color: "#E11D48", fontWeight: "800" }}>✕</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setLeaveDocLabel("Medical_Certificate.pdf")}
              style={{ borderWidth: 1, borderStyle: "dashed", borderColor: border, borderRadius: 12, padding: 10, backgroundColor: subCard }}
            >
              <Text style={{ color: "#6366F1", fontSize: 12, fontWeight: "700" }}>
                📎 Attach Medical Certificate note (optional)
              </Text>
            </Pressable>
          )}

          {leaveFeedback ? (
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: leaveFeedback.ok ? "#10B981" : "#E11D48",
              }}
            >
              {leaveFeedback.text}
            </Text>
          ) : null}

          <Pressable
            onPress={async () => {
              setLeaveFeedback(null);
              if (reason.trim().length < 3) {
                setLeaveFeedback({ ok: false, text: "Please enter a brief leave reason." });
                return;
              }
              setSubmittingLeave(true);
              try {
                const fullReason = `[${leaveType}] ${reason.trim()}${
                  leaveDocLabel ? ` (Attachment: ${leaveDocLabel})` : ""
                }`;
                const res = await onSubmitLeaveRequest({
                  studentId,
                  fromDate: fromDate.trim(),
                  toDate: toDate.trim(),
                  reason: fullReason,
                });
                if (res?.item) {
                  setLeaveItems((prev) => [res.item, ...prev]);
                  setReason("");
                  setLeaveDocLabel(null);
                  setLeaveFeedback({ ok: true, text: "Leave request submitted successfully." });
                }
              } catch (err) {
                setLeaveFeedback({
                  ok: false,
                  text: err instanceof MobileApiError ? err.message : "Could not submit leave.",
                });
              } finally {
                setSubmittingLeave(false);
              }
            }}
            disabled={submittingLeave}
            style={styles.primaryBtn}
          >
            {submittingLeave ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>➤ Submit Leave Request</Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  // LEAVE HISTORY SCREEN
  if (subScreen === "leave_history") {
    const pendingCount = leaveItems.filter((i) => i.status.toUpperCase() === "PENDING").length;
    const approvedCount = leaveItems.filter((i) => i.status.toUpperCase() === "APPROVED").length;
    const rejectedCount = leaveItems.filter((i) => i.status.toUpperCase() === "REJECTED").length;
    const visibleLeaves =
      leaveFilter === "ALL"
        ? leaveItems
        : leaveItems.filter((i) => i.status.toUpperCase() === leaveFilter);

    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Leave Requests</Text>
        </Pressable>

        <View style={styles.segmentRow}>
          {(
            [
              { id: "ALL", label: `All (${leaveItems.length})` },
              { id: "PENDING", label: `Pending (${pendingCount})` },
              { id: "APPROVED", label: `Approved (${approvedCount})` },
              { id: "REJECTED", label: `Rejected (${rejectedCount})` },
            ] as const
          ).map((tab) => {
            const active = leaveFilter === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setLeaveFilter(tab.id)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 10.5, fontWeight: "700", color: active ? "#FFFFFF" : textPrimary }} numberOfLines={1}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {leaveLoading ? (
          <MobileListSkeleton isDark={isDark} rows={3} />
        ) : visibleLeaves.length > 0 ? (
          visibleLeaves.map((lv) => {
            const st = lv.status.toUpperCase();
            const stColor = st === "APPROVED" ? "#10B981" : st === "REJECTED" ? "#E11D48" : "#F59E0B";
            return (
              <View key={lv.id} style={[styles.card, { backgroundColor: card, borderColor: border }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    {lv.fromDate} → {lv.toDate}
                  </Text>
                  <Text style={{ color: stColor, fontWeight: "800", fontSize: 12 }}>{lv.status}</Text>
                </View>
                <Text style={[styles.itemSub, { color: textMuted }]}>{lv.reason}</Text>
              </View>
            );
          })
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>No leave requests in this filter.</Text>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 4 & 5: Timetable & Class Timetable (Stitch Gradient Design)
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

  const shiftWeekday = (delta: number) => {
    const curIdx = WEEKDAYS.indexOf(selectedWeekday);
    const nextIdx = (curIdx + delta + WEEKDAYS.length) % WEEKDAYS.length;
    setSelectedWeekday(WEEKDAYS[nextIdx]!);
  };

  const weekRangeLabel = (() => {
    const todayWeekdayIdx = (now.getDay() + 6) % 7;
    const monday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - todayWeekdayIdx + weekOffset * 7,
    );
    const friday = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + 4,
    );
    const monDay = String(monday.getDate()).padStart(2, "0");
    const friDay = String(friday.getDate()).padStart(2, "0");
    const monMonth = MONTH_NAMES[monday.getMonth()].slice(0, 3);
    const friMonth = MONTH_NAMES[friday.getMonth()].slice(0, 3);
    if (monMonth === friMonth) {
      return `${monDay} – ${friDay} ${friMonth} ${friday.getFullYear()}`;
    }
    return `${monDay} ${monMonth} – ${friDay} ${friMonth} ${friday.getFullYear()}`;
  })();

  const weekdayDateLabel = (() => {
    const curWeekdayIdx = WEEKDAYS.indexOf(selectedWeekday);
    const todayWeekdayIdx = (now.getDay() + 6) % 7; // Mon=0..Sun=6
    const diff = curWeekdayIdx - todayWeekdayIdx;
    const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
    const dayNum = String(targetDate.getDate()).padStart(2, "0");
    const monthShort = MONTH_NAMES[targetDate.getMonth()].slice(0, 3);
    return `${selectedWeekday}, ${dayNum} ${monthShort} ${targetDate.getFullYear()}`;
  })();

  return (
    <View style={{ gap: 12 }}>
      {/* Contextual Header */}
      {initialMode !== "timetable" && (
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
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>
            {ttTab === "week" ? "Class Timetable" : "Timetable"}
          </Text>
          <View style={{ width: 38 }} />
        </View>
      )}

      {/* 3-Tab Segmented Control */}
      <LinearGradient
        colors={STITCH_GRADIENTS.pastelCard}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
      >
        {(
          [
            { id: "today", label: "Today" },
            { id: "week", label: "This Week" },
            { id: "full", label: "Full Schedule" },
          ] as const
        ).map((t) => {
          const active = ttTab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTtTab(t.id)}
              style={{
                flex: 1,
                borderRadius: 9999,
                paddingVertical: 7,
                paddingHorizontal: 8,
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
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </LinearGradient>

      {/* Date Selector (Today) or Week Selector + Weekday Pills (This Week) */}
      {ttTab === "today" ? (
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 999,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            paddingHorizontal: 12,
            paddingVertical: 8,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Pressable
            onPress={() => shiftWeekday(-1)}
            style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
            accessibilityLabel="Previous day"
          >
            <MaterialIcons name="chevron-left" size={20} color="#0F172A" />
          </Pressable>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialIcons name="calendar-month" size={20} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
              {weekdayDateLabel}
            </Text>
          </View>
          <Pressable
            onPress={() => shiftWeekday(1)}
            style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
            accessibilityLabel="Next day"
          >
            <MaterialIcons name="chevron-right" size={20} color="#0F172A" />
          </Pressable>
        </LinearGradient>
      ) : ttTab === "week" ? (
        <View style={{ gap: 10 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              borderRadius: 999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              paddingHorizontal: 12,
              paddingVertical: 8,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Pressable
              onPress={() => setWeekOffset((w) => w - 1)}
              style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
              accessibilityLabel="Previous week"
            >
              <MaterialIcons name="chevron-left" size={20} color="#0F172A" />
            </Pressable>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <MaterialIcons name="calendar-month" size={20} color={STITCH_COLORS.gradientStart} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                {weekRangeLabel}
              </Text>
            </View>
            <Pressable
              onPress={() => setWeekOffset((w) => w + 1)}
              style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
              accessibilityLabel="Next week"
            >
              <MaterialIcons name="chevron-right" size={20} color="#0F172A" />
            </Pressable>
          </LinearGradient>

          <View style={{ flexDirection: "row", gap: 6 }}>
            {WEEKDAYS.slice(0, 5).map((day) => {
              const active = selectedWeekday === day;
              return (
                <Pressable
                  key={day}
                  onPress={() => setSelectedWeekday(day)}
                  style={{ flex: 1 }}
                >
                  <LinearGradient
                    colors={active ? STITCH_GRADIENTS.cta : STITCH_GRADIENTS.pastelCard}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={{
                      borderRadius: 999,
                      paddingVertical: 7,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: active ? "#FFFFFF" : "#0F172A",
                      }}
                    >
                      {day}
                    </Text>
                  </LinearGradient>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Daily Periods List / Class Timetable Table */}
      {timetableSlots.length > 0 ? (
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
          {ttTab === "week" && (
            <View
              style={{
                flexDirection: "row",
                backgroundColor: "rgba(255, 255, 255, 0.5)",
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderBottomColor: "rgba(148, 163, 184, 0.4)",
              }}
            >
              <Text style={{ width: 108, fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                Time
              </Text>
              <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                Subject
              </Text>
            </View>
          )}
          {timetableSlots.map((slot, idx) => {
            const lower = (slot.subjectName || "").toLowerCase();
            const isBreak = lower.includes("break") || lower.includes("recess") || lower.includes("lunch");
            const timeLabel =
              slot.startTime && slot.endTime
                ? `${slot.startTime} – ${slot.endTime}`
                : slot.startTime || `Period ${slot.periodNumber}`;

            if (isBreak) {
              return (
                <View
                  key={`${slot.day}-${slot.periodNumber}-${idx}`}
                  style={{
                    padding: 12,
                    backgroundColor: "rgba(255, 255, 255, 0.42)",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <Text
                    style={{
                      width: 96,
                      fontSize: 11,
                      fontWeight: "600",
                      color: STITCH_COLORS.gradientStart,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {timeLabel}
                  </Text>
                  <MaterialIcons name="local-cafe" size={22} color={STITCH_COLORS.gradientStart} />
                  <Text style={{ fontSize: 14, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                    {slot.subjectName || "Break"}
                  </Text>
                </View>
              );
            }

            const meta = subjectIconMeta(slot.subjectName || "", idx);
            return (
              <View
                key={`${slot.day}-${slot.periodNumber}-${idx}`}
                style={{
                  padding: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                }}
              >
                <Text
                  style={{
                    width: 96,
                    fontSize: 11,
                    fontWeight: "600",
                    color: "#334155",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {timeLabel}
                </Text>
                <MaterialIcons name={meta.icon} size={24} color={meta.color} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                    {slot.subjectName}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={1}>
                    {slot.teacherName || "Class Teacher"}
                    {ttTab === "full" ? ` · ${slot.day}` : ""}
                  </Text>
                </View>
              </View>
            );
          })}
        </LinearGradient>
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
            No classes scheduled for {selectedWeekday}.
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
    gap: 12,
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#6366F1",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  heroSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 2 },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroRingWhite: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 5,
    borderColor: "#FFFFFF",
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
  smallIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  attHeroRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  attRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 8,
    borderColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
  attRingPct: { fontSize: 20, fontWeight: "900", color: "#10B981" },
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
  listRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
  },
  navArrow: { paddingHorizontal: 10, paddingVertical: 4 },
  weekHeaderRow: { flexDirection: "row" },
  weekHeaderCell: { flex: 1, textAlign: "center", fontSize: 11, fontWeight: "700" },
  calGrid: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  calCell: {
    width: "13.2%",
    aspectRatio: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  calDayText: { fontSize: 12, fontWeight: "700" },
  legendRow: { flexDirection: "row", justifyContent: "space-around", paddingTop: 4 },
  kpiRow: { flexDirection: "row", gap: 8 },
  kpiBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 2,
  },
  kpiVal: { fontSize: 20, fontWeight: "900" },
  input: { borderWidth: 1, borderRadius: 14, padding: 11, fontSize: 13.5 },
  primaryBtn: {
    backgroundColor: "#6366F1",
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
});
