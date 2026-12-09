import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type {
  MobileSessionPayload,
  MobileTeacherDashboardData,
} from "@scholonix/mobile-shared";

export type TeacherMobileScreen =
  | "home"
  | "classes"
  | "timetable"
  | "students"
  | "tasks"
  | "profile";

interface TeacherDashboardProps {
  isDark: boolean;
  session: MobileSessionPayload;
  teacherData: MobileTeacherDashboardData | null;
  activeScreen: TeacherMobileScreen;
  onNavigate: (screen: TeacherMobileScreen) => void;
}

export function TeacherDashboardView({
  isDark,
  session,
  teacherData,
  activeScreen,
  onNavigate,
}: TeacherDashboardProps) {
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const teacher = teacherData?.teacher;
  const assignments = teacherData?.classAssignments ?? [];
  const students = teacherData?.linkedStudents ?? [];
  const timetable = teacherData?.timetableSlots ?? [];
  const tasks = teacherData?.assignedTasks ?? [];

  if (activeScreen === "classes") {
    return (
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Text style={[styles.sectionTitle, { color: textPrimary }]}>
          Class &amp; Subject Responsibilities ({assignments.length})
        </Text>
        {assignments.length > 0 ? (
          assignments.map((item) => (
            <View key={item.id} style={[styles.listRow, { borderTopColor: border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>
                  {item.className} {item.sectionName ? `- ${item.sectionName}` : ""} · {item.subjectName}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  {item.academicYear} · {item.weeklyPeriods} periods/week
                </Text>
              </View>
              {item.isClassTeacher ? (
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>Class Teacher</Text>
                </View>
              ) : null}
            </View>
          ))
        ) : (
          <Text style={[styles.itemSub, { color: textMuted }]}>
            No class allocations assigned yet.
          </Text>
        )}
      </View>
    );
  }

  if (activeScreen === "timetable") {
    return (
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Text style={[styles.sectionTitle, { color: textPrimary }]}>
          Teaching Timetable ({timetable.length})
        </Text>
        {timetable.length > 0 ? (
          timetable.map((slot, idx) => (
            <View key={`${slot.day}-${slot.periodNumber}-${idx}`} style={[styles.listRow, { borderTopColor: border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>
                  {slot.day} · Period {slot.periodNumber} — {slot.subjectName}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  {slot.className} {slot.sectionName ? `- ${slot.sectionName}` : ""}
                  {slot.startTime ? ` · ${slot.startTime}-${slot.endTime ?? ""}` : ""}
                </Text>
              </View>
            </View>
          ))
        ) : (
          <Text style={[styles.itemSub, { color: textMuted }]}>
            No timetable slots scheduled for your profile yet.
          </Text>
        )}
      </View>
    );
  }

  if (activeScreen === "students") {
    return (
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Text style={[styles.sectionTitle, { color: textPrimary }]}>
          Assigned Students ({students.length})
        </Text>
        {students.length > 0 ? (
          students.map((stu) => (
            <View key={stu.id} style={[styles.listRow, { borderTopColor: border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{stu.studentName}</Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  {stu.className ?? "Class"} {stu.sectionName ?? ""} · {stu.subjectName ?? stu.relationType}
                </Text>
              </View>
              {stu.isClassTeacher ? (
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>Mentee</Text>
                </View>
              ) : null}
            </View>
          ))
        ) : (
          <Text style={[styles.itemSub, { color: textMuted }]}>
            No students linked to your classes yet.
          </Text>
        )}
      </View>
    );
  }

  if (activeScreen === "tasks") {
    return (
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <Text style={[styles.sectionTitle, { color: textPrimary }]}>
          Assigned Tasks &amp; Duties ({tasks.length})
        </Text>
        {tasks.length > 0 ? (
          tasks.map((task) => (
            <View key={task.id} style={[styles.listRow, { borderTopColor: border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{task.title}</Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  {task.status} {task.dueDate ? `· Due ${task.dueDate}` : ""}
                </Text>
              </View>
            </View>
          ))
        ) : (
          <Text style={[styles.itemSub, { color: textMuted }]}>
            No pending staff tasks assigned.
          </Text>
        )}
      </View>
    );
  }

  // HOME SCREEN FOR TEACHER / STAFF
  const quickActions: Array<{
    key: string;
    icon: string;
    label: string;
    target: TeacherMobileScreen;
    enabled: boolean;
  }> = [
    {
      key: "classes",
      icon: "🏫",
      label: "My Classes",
      target: "classes",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "timetable",
      icon: "🗓️",
      label: "Timetable",
      target: "timetable",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "students",
      icon: "🎓",
      label: "Students",
      target: "students",
      enabled: session.entitlements.modules.students !== false,
    },
    {
      key: "attendance",
      icon: "📅",
      label: "Attendance",
      target: "classes",
      enabled: session.entitlements.modules.attendance !== false,
    },
    {
      key: "marks",
      icon: "📊",
      label: "Exam Marks",
      target: "classes",
      enabled: session.entitlements.modules.examsResults !== false,
    },
    {
      key: "tasks",
      icon: "✅",
      label: "Tasks & Duties",
      target: "tasks",
      enabled: session.entitlements.modules.staff !== false,
    },
  ];

  return (
    <View style={{ gap: 14 }}>
      {/* Hero Banner */}
      <View style={styles.heroBanner}>
        <View style={styles.heroIconBox}>
          <Text style={{ fontSize: 22 }}>👩‍🏫</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroBannerTitle}>
            {teacher?.designation || session.user.role} Workspace
          </Text>
          <Text style={styles.heroBannerSub}>
            {teacher
              ? `${teacher.department} · ${teacher.weeklyLoadPeriods} periods/wk`
              : `${session.school.name} · Role-Based Access`}
          </Text>
        </View>
      </View>

      {/* KPI Row */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.kpiLabel, { color: textMuted }]}>Classes</Text>
          <Text style={[styles.kpiValue, { color: "#6D28D9" }]}>{assignments.length}</Text>
        </View>
        <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.kpiLabel, { color: textMuted }]}>Students</Text>
          <Text style={[styles.kpiValue, { color: "#10B981" }]}>{students.length}</Text>
        </View>
        <View style={[styles.kpiBox, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.kpiLabel, { color: textMuted }]}>Tasks</Text>
          <Text style={[styles.kpiValue, { color: "#F59E0B" }]}>{tasks.length}</Text>
        </View>
      </View>

      {/* Action Grid */}
      <View style={styles.gridWrap}>
        {quickActions.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => onNavigate(item.target)}
            style={[
              styles.gridTile,
              {
                backgroundColor: subCard,
                borderColor: border,
                opacity: item.enabled ? 1 : 0.45,
              },
            ]}
          >
            <View
              style={[
                styles.gridIconCircle,
                { backgroundColor: isDark ? "#2E1065" : "#EDE9FE" },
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

      {/* Responsibilities Preview */}
      <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
        <View style={styles.headerRow}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>
            Assigned Classes &amp; Subjects
          </Text>
          <Pressable onPress={() => onNavigate("classes")}>
            <Text style={styles.viewAllText}>View All</Text>
          </Pressable>
        </View>
        {assignments.length > 0 ? (
          assignments.slice(0, 3).map((item) => (
            <View key={item.id} style={[styles.listRow, { borderTopColor: border }]}>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                {item.className} {item.sectionName ? `- ${item.sectionName}` : ""} · {item.subjectName}
              </Text>
              <Text style={[styles.itemSub, { color: "#6D28D9", fontWeight: "700" }]}>
                {item.weeklyPeriods}p/wk
              </Text>
            </View>
          ))
        ) : (
          <Text style={[styles.itemSub, { color: textMuted }]}>
            All assigned classes, timetable periods, and duties appear here.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 16,
    backgroundColor: "#6D28D9",
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroBannerTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  heroBannerSub: { color: "#EDE9FE", fontSize: 12, fontWeight: "600", marginTop: 2 },
  kpiRow: { flexDirection: "row", gap: 10 },
  kpiBox: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  kpiLabel: { fontSize: 11, fontWeight: "700" },
  kpiValue: { fontSize: 20, fontWeight: "800" },
  gridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gridTile: {
    width: "31%",
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  gridIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  gridLabel: { fontSize: 11.5, fontWeight: "700", textAlign: "center" },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  viewAllText: { fontSize: 12, fontWeight: "800", color: "#6D28D9" },
  listRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  badgePill: {
    backgroundColor: "#EDE9FE",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { color: "#6D28D9", fontSize: 10, fontWeight: "800" },
});
