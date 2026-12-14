import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import type {
  MobileSessionPayload,
  MobileTeacherDashboardData,
} from "@scholonix/mobile-shared";
import {
  getStitchPalette,
  STITCH_COLORS,
  STITCH_GRADIENTS,
} from "../theme/stitch-theme";

export type TeacherMobileScreen =
  | "home"
  | "classes"
  | "timetable"
  | "students"
  | "events"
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
  const [selectedClassIndex, setSelectedClassIndex] = useState(0);
  const stitch = getStitchPalette(isDark);
  const card = stitch.surfaceContainerLowest;
  const border = isDark ? stitch.border : "rgba(109, 40, 217, 0.16)";
  const textPrimary = stitch.textPrimary;
  const textMuted = stitch.textMuted;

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
                  {item.className} {item.sectionName ? `- ${item.sectionName}` : ""} ·{" "}
                  {item.subjectName}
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
            <View
              key={`${slot.day}-${slot.periodNumber}-${idx}`}
              style={[styles.listRow, { borderTopColor: border }]}
            >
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
                <Text style={[styles.itemTitle, { color: textPrimary }]}>
                  {stu.studentName}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  {stu.className ?? "Class"} {stu.sectionName ?? ""} ·{" "}
                  {stu.subjectName ?? stu.relationType}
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
                <Text style={[styles.itemTitle, { color: textPrimary }]}>
                  {task.title}
                </Text>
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

  // HOME SCREEN FOR TEACHER / STAFF (Stitch Gradient Bento Dashboard)
  const featuredClasses = assignments.slice(0, 2);
  const nextSlot = timetable[0];

  const quickModules: Array<{
    key: string;
    icon: keyof typeof MaterialIcons.glyphMap;
    iconColor: string;
    label: string;
    target: TeacherMobileScreen;
    enabled: boolean;
  }> = [
    {
      key: "attendance",
      icon: "fact-check",
      iconColor: STITCH_COLORS.gradientStart,
      label: "Attendance",
      target: "students",
      enabled: session.entitlements.modules.attendance !== false,
    },
    {
      key: "homework",
      icon: "edit-note",
      iconColor: STITCH_COLORS.amberAccent,
      label: "Homework",
      target: "tasks",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "grading",
      icon: "grading",
      iconColor: STITCH_COLORS.emeraldAccent,
      label: "Grading",
      target: "classes",
      enabled: session.entitlements.modules.examsResults !== false,
    },
    {
      key: "timetable",
      icon: "calendar-today",
      iconColor: STITCH_COLORS.skyAccent,
      label: "Timetable",
      target: "timetable",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "students",
      icon: "group",
      iconColor: STITCH_COLORS.gradientStart,
      label: "Students",
      target: "students",
      enabled: session.entitlements.modules.students !== false,
    },
    {
      key: "materials",
      icon: "folder-open",
      iconColor: STITCH_COLORS.skyAccent,
      label: "Materials",
      target: "classes",
      enabled: session.entitlements.modules.resources !== false,
    },
    {
      key: "notices",
      icon: "campaign",
      iconColor: STITCH_COLORS.roseAccent,
      label: "Notices",
      target: "tasks",
      enabled: session.entitlements.modules.communications !== false,
    },
    {
      key: "events",
      icon: "emoji-events",
      iconColor: STITCH_COLORS.emeraldAccent,
      label: "Events",
      target: "events",
      enabled: session.entitlements.modules.academics !== false,
    },
    {
      key: "leaves",
      icon: "event-busy",
      iconColor: STITCH_COLORS.amberAccent,
      label: "Leaves",
      target: "tasks",
      enabled: session.entitlements.modules.staff !== false,
    },
  ];

  return (
    <View style={{ gap: 16 }}>
      {/* Bento 2-Column My Classes Switcher */}
      <View style={{ gap: 8 }}>
        <View style={styles.headerRow}>
          <Text style={styles.stitchSectionTitleWhite}>My Classes</Text>
          <Pressable onPress={() => onNavigate("classes")}>
            <Text style={styles.stitchSectionLinkWhite}>View All</Text>
          </Pressable>
        </View>

        {featuredClasses.length > 0 ? (
          <View style={styles.stitchClassesGrid}>
            {featuredClasses.map((item, idx) => {
              const active = selectedClassIndex === idx;
              const classStudentCount = students.filter(
                (s) => s.className === item.className,
              ).length;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setSelectedClassIndex(idx);
                    onNavigate("classes");
                  }}
                  style={[
                    styles.stitchClassCardWrap,
                    featuredClasses.length === 1 && { width: "100%" },
                  ]}
                >
                  <LinearGradient
                    colors={STITCH_GRADIENTS.pastelCard}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      styles.stitchClassCard,
                      {
                        borderColor: active
                          ? STITCH_COLORS.neonCyan
                          : "rgba(34, 211, 238, 0.4)",
                        borderWidth: active ? 2 : 1,
                      },
                    ]}
                  >
                    <View style={styles.headerRow}>
                      <MaterialIcons
                        name={idx === 0 ? "groups" : "fact-check"}
                        size={26}
                        color={
                          idx === 0 ? STITCH_COLORS.gradientStart : STITCH_COLORS.skyAccent
                        }
                      />
                      <View
                        style={[
                          styles.stitchStatusPill,
                          {
                            backgroundColor: item.isClassTeacher
                              ? STITCH_COLORS.emeraldContainer
                              : STITCH_COLORS.amberContainer,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.stitchStatusPillText,
                            {
                              color: item.isClassTeacher
                                ? STITCH_COLORS.emeraldAccent
                                : STITCH_COLORS.amberAccent,
                            },
                          ]}
                        >
                          {item.isClassTeacher
                            ? "Class Teacher"
                            : `${item.weeklyPeriods}p/wk`}
                        </Text>
                      </View>
                    </View>
                    <View>
                      <Text style={styles.stitchBentoTitle} numberOfLines={1}>
                        {item.className}
                        {item.sectionName ? ` – Sec ${item.sectionName}` : ""}
                      </Text>
                      <Text style={styles.stitchBentoSub} numberOfLines={1}>
                        {classStudentCount > 0
                          ? `${classStudentCount} Students • ${item.subjectName}`
                          : item.subjectName}
                      </Text>
                    </View>
                  </LinearGradient>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Pressable onPress={() => onNavigate("classes")}>
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.stitchClassCard, { borderColor: STITCH_COLORS.neonCyan, borderWidth: 1 }]}
            >
              <Text style={styles.stitchBentoTitle}>My Classes &amp; Subjects</Text>
              <Text style={styles.stitchBentoSub}>
                {students.length} Assigned Students • Tap to view allocations
              </Text>
            </LinearGradient>
          </Pressable>
        )}
      </View>

      {/* Hero Today's Teaching Schedule Card */}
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
                <Text style={styles.stitchHeroTitle}>Today&apos;s Teaching Schedule</Text>
                <Text style={styles.stitchHeroSub}>
                  {timetable.length} Classes • {tasks.length} Tasks
                </Text>
              </View>
            </View>
            <MaterialIcons name="chevron-right" size={24} color="#FFFFFF" />
          </View>

          <View style={styles.stitchNextClassPill}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
              <MaterialIcons name="schedule" size={18} color={STITCH_COLORS.neonCyan} />
              <Text style={styles.stitchNextClassText} numberOfLines={1}>
                {nextSlot
                  ? `Next: ${nextSlot.className}${nextSlot.sectionName ? `-${nextSlot.sectionName}` : ""} ${nextSlot.subjectName}`
                  : "View Teaching Timetable"}
              </Text>
            </View>
            <Text style={styles.stitchNextClassTime}>
              {nextSlot?.startTime || "Schedule"}
            </Text>
          </View>
        </LinearGradient>
      </Pressable>

      {/* Compact 4-Column Quick Modules */}
      <View style={{ gap: 8 }}>
        <View style={styles.headerRow}>
          <Text style={styles.stitchSectionTitleWhite}>Quick Modules</Text>
          <Pressable onPress={() => onNavigate("classes")}>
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

      {/* Apple Grouped Inset List: Upcoming Tasks */}
      <View style={{ gap: 8 }}>
        <View style={styles.headerRow}>
          <Text style={styles.stitchSectionTitleWhite}>Upcoming Tasks</Text>
          <Pressable onPress={() => onNavigate("tasks")}>
            <Text style={styles.stitchSectionLinkWhite}>View All</Text>
          </Pressable>
        </View>

        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedListCard}
        >
          {tasks.slice(0, 3).map((task, idx) => (
            <Pressable
              key={task.id}
              onPress={() => onNavigate("tasks")}
              style={[
                styles.stitchTaskRow,
                idx > 0 && {
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                },
              ]}
            >
              <MaterialIcons
                name={idx === 0 ? "assignment-turned-in" : "campaign"}
                size={26}
                color={idx === 0 ? STITCH_COLORS.roseAccent : STITCH_COLORS.gradientStart}
              />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={styles.stitchTaskTitle} numberOfLines={1}>
                    {task.title}
                  </Text>
                  <View
                    style={[
                      styles.stitchStatusPill,
                      { backgroundColor: STITCH_COLORS.roseContainer },
                    ]}
                  >
                    <Text
                      style={[
                        styles.stitchStatusPillText,
                        { color: STITCH_COLORS.roseAccent },
                      ]}
                    >
                      {task.status}
                    </Text>
                  </View>
                </View>
                <Text style={styles.stitchTaskSub} numberOfLines={1}>
                  {task.dueDate ? `Due ${task.dueDate}` : "Assigned duty"}
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color="#334155" />
            </Pressable>
          ))}

          {tasks.length === 0 ? (
            <Pressable
              onPress={() => onNavigate("tasks")}
              style={styles.stitchTaskRow}
            >
              <MaterialIcons
                name="assignment-turned-in"
                size={24}
                color={STITCH_COLORS.gradientStart}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.stitchTaskTitle}>All Tasks Up to Date</Text>
                <Text style={styles.stitchTaskSub}>
                  Tap to review assigned duties and staff updates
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

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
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
  stitchClassesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stitchClassCardWrap: {
    width: "48%",
    flexGrow: 1,
  },
  stitchClassCard: {
    borderRadius: 16,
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
  stitchTaskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
  stitchTaskTitle: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#0F172A",
  },
  stitchTaskSub: {
    fontSize: 12,
    color: "#334155",
  },
});
