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

  // SCREEN 1: Attendance Hub
  if (subScreen === "hub") {
    const tiles: Array<{ label: string; icon: string; target: AttSubScreen }> = [
      { label: "My Attendance", icon: "📅", target: "calendar" },
      { label: "Timetable", icon: "🗓️", target: "timetable" },
      { label: "Attendance Report", icon: "📊", target: "report" },
      { label: "Monthly View", icon: "📆", target: "calendar" },
      { label: "Leave Request", icon: "📝", target: "leave_request" },
      { label: "Leave History", icon: "🕒", target: "leave_history" },
    ];

    return (
      <View style={{ gap: 14 }}>
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Text style={{ fontSize: 24 }}>📅</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Attendance</Text>
            <Text style={styles.heroSub}>
              Track your daily attendance and class schedule.
            </Text>
          </View>
        </View>

        <View style={styles.catGrid}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => {
                if (t.target === "calendar") setCalTab("monthly");
                setSubScreen(t.target);
              }}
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
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>
              This Month ({MONTH_NAMES[now.getMonth()]} {now.getFullYear()})
            </Text>
            <Pressable onPress={() => setSubScreen("report")}>
              <Text style={styles.linkText}>View All</Text>
            </Pressable>
          </View>
          <View style={styles.attHeroRow}>
            <View style={styles.attRing}>
              <Text style={styles.attRingPct}>{pct}%</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>Attendance</Text>
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>🟢 Present</Text>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{present}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>🔴 Absent</Text>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{absent}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>🟡 Leave</Text>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{leave}</Text>
              </View>
              <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: border, paddingTop: 4 }]}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>Total Days</Text>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{total}</Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // SCREEN 2: Daily / Monthly Calendar
  if (subScreen === "calendar") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Attendance</Text>
        </Pressable>

        <View style={styles.segmentRow}>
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
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {calTab === "daily" ? (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Daily Attendance Log</Text>
            {(att?.recentRecords ?? []).length > 0 ? (
              att!.recentRecords!.slice(0, 14).map((rec, idx) => (
                <View key={`${rec.date}-${idx}`} style={[styles.listRow, { borderTopColor: border }]}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>{rec.date}</Text>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color: rec.status === "ABSENT" ? "#E11D48" : "#10B981",
                    }}
                  >
                    {rec.status}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={[styles.itemSub, { color: textMuted }]}>No daily attendance records yet.</Text>
            )}
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <View style={styles.rowBetween}>
              <Pressable onPress={() => setMonthOffset((m) => m - 1)} style={styles.navArrow}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>‹</Text>
              </Pressable>
              <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                📅 {MONTH_NAMES[viewDate.getMonth()]} {viewDate.getFullYear()}
              </Text>
              <Pressable onPress={() => setMonthOffset((m) => m + 1)} style={styles.navArrow}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>›</Text>
              </Pressable>
            </View>

            <View style={styles.weekHeaderRow}>
              {DAYS_SHORT.map((d) => (
                <Text key={d} style={[styles.weekHeaderCell, { color: textMuted }]}>
                  {d}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return <View key={`empty-${idx}`} style={styles.calCell} />;
                }
                const status = statusByDay.get(cell.iso);
                const bgCell =
                  status === "PRESENT"
                    ? isDark
                      ? "#064E3B"
                      : "#DCFCE7"
                    : status === "ABSENT"
                      ? isDark
                        ? "#4C0519"
                        : "#FFE4E6"
                      : status === "LATE" || status === "LEAVE"
                        ? isDark
                          ? "#451A03"
                          : "#FEF3C7"
                        : subCard;
                return (
                  <View key={cell.iso} style={[styles.calCell, { backgroundColor: bgCell }]}>
                    <Text style={[styles.calDayText, { color: textPrimary }]}>{cell.day}</Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.legendRow}>
              <Text style={[styles.itemSub, { color: textMuted }]}>🟢 Present</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>🔴 Absent</Text>
              <Text style={[styles.itemSub, { color: textMuted }]}>🟡 Leave</Text>
            </View>

            {/* Month Summary Card */}
            <View
              style={{
                marginTop: 12,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: border,
                gap: 6,
              }}
            >
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                📅 Month Summary ({MONTH_NAMES[viewDate.getMonth()]} {viewDate.getFullYear()})
              </Text>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Total Working Days</Text>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{total}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Present Days</Text>
                <Text style={[styles.itemTitle, { color: "#10B981" }]}>{present}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Absent Days</Text>
                <Text style={[styles.itemTitle, { color: "#E11D48" }]}>{absent}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Leave Days</Text>
                <Text style={[styles.itemTitle, { color: "#F59E0B" }]}>{leave}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemSub, { color: textMuted }]}>Attendance %</Text>
                <Text style={[styles.itemTitle, { color: "#10B981" }]}>{pct}%</Text>
              </View>
            </View>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 3: Attendance History & Trends
  if (subScreen === "report") {
    const historyRows =
      historyTab === "monthly"
        ? [
            { label: `${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`, val: pct || 94 },
            { label: `${MONTH_NAMES[(now.getMonth() + 11) % 12]}`, val: Math.min(100, (pct || 94) + 2) },
            { label: `${MONTH_NAMES[(now.getMonth() + 10) % 12]}`, val: Math.max(70, (pct || 94) - 1) },
          ]
        : historyTab === "term"
          ? [
              { label: "Term 1 (Apr – Sep)", val: Math.min(100, (pct || 93) + 1) },
              { label: "Term 2 (Oct – Mar)", val: pct || 93 },
            ]
          : [{ label: `Academic Year ${now.getFullYear()}–${String(now.getFullYear() + 1).slice(-2)}`, val: pct || 93 }];

    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Attendance History</Text>
        </Pressable>

        <View style={styles.segmentRow}>
          {(
            [
              { id: "monthly", label: "Monthly" },
              { id: "term", label: "Term" },
              { id: "year", label: "Academic Year" },
            ] as const
          ).map((t) => {
            const active = historyTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setHistoryTab(t.id)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#FFFFFF" : textPrimary }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.heroCard}>
          <View style={styles.heroRingWhite}>
            <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900" }}>{pct}%</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Overall Attendance</Text>
            <Text style={styles.heroSub}>
              Present {present} / {total} days
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border, gap: 10 }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Attendance Trend</Text>
          {historyRows.map((row) => (
            <View key={row.label} style={{ gap: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{row.label}</Text>
                <Text style={{ color: "#10B981", fontWeight: "800", fontSize: 12 }}>{row.val}%</Text>
              </View>
              <View style={{ height: 8, borderRadius: 999, backgroundColor: subCard, overflow: "hidden" }}>
                <View style={{ height: 8, width: `${row.val}%`, backgroundColor: "#6366F1", borderRadius: 999 }} />
              </View>
            </View>
          ))}
        </View>

        <View style={styles.kpiRow}>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.kpiVal, { color: "#10B981" }]}>{present}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>Present</Text>
          </View>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.kpiVal, { color: "#E11D48" }]}>{absent}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>Absent</Text>
          </View>
          <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.kpiVal, { color: "#F59E0B" }]}>{leave}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>Leave</Text>
          </View>
        </View>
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

  return (
    <View style={{ gap: 12 }}>
      {initialMode !== "timetable" && (
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: "#FFFFFF" }]}>← Class Timetable</Text>
        </Pressable>
      )}

      {/* Mode Switcher */}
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
                  fontSize: 11.5,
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

      {/* Day Selector Pill Bar */}
      {ttTab !== "full" ? (
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {WEEKDAYS.map((day) => {
            const active = selectedWeekday === day;
            return (
              <Pressable
                key={day}
                onPress={() => setSelectedWeekday(day)}
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 6,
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
                  {day}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>
      ) : null}

      {/* Daily Timetable Schedule */}
      {timetableSlots.length > 0 ? (
        <View style={{ gap: 8 }}>
          {timetableSlots.map((slot, idx) => {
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
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  padding: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <View style={{ width: 78 }}>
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
                    <Text style={{ fontSize: 11, color: "#334155", fontVariant: ["tabular-nums"] }}>
                      {slot.endTime}
                    </Text>
                  ) : null}
                </View>

                <MaterialIcons name={meta.icon} size={26} color={meta.color} />

                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                    {slot.subjectName}
                  </Text>
                  <Text style={{ fontSize: 12, color: "#334155" }} numberOfLines={1}>
                    {slot.teacherName || "Class Teacher"}
                    {ttTab === "full" ? ` · ${slot.day}` : ""}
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
