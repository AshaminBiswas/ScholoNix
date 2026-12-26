import React, { useEffect } from "react";
import { Easing, Platform } from "react-native";
import { Tabs, useRouter, useSegments, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  CalendarDays,
  Home,
  MessageSquare,
  Navigation,
  ClipboardCheck,
  Settings,
  User,
  Users,
} from "lucide-react-native";
import { resolveActiveStaffAppMode } from "@scholonix/mobile-shared";
import { FloatingTabBar } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverTabsLayout() {
  const { t } = useTranslation();
  const { mode, colors } = useAppTheme();
  const user = useDriverStore((s) => s.user);
  const token = useDriverStore((s) => s.token);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const isTeacher = staffMode === "TEACHER";
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!token || !user) return;
    const segmentList: readonly string[] = segments;
    const leaf = segmentList[1];
    if (isTeacher && (!leaf || leaf === "index" || leaf === "manifest")) {
      router.replace("/(driver)/teacher-home" as Href);
    } else if (
      !isTeacher &&
      leaf &&
      leaf.startsWith("teacher-") &&
      leaf !== "teacher-calendar-events"
    ) {
      router.replace("/(driver)");
    }
  }, [isTeacher, router, segments, token, user]);

  return (
    <Tabs
      backBehavior="history"
      tabBar={(tabProps) => {
        const activeRouteName = tabProps.state.routes[tabProps.state.index]?.name;
        if (isTeacher && activeRouteName === "teacher-messages") {
          return null;
        }
        return <FloatingTabBar mode={mode} {...tabProps} />;
      }}
      screenOptions={{
        headerShown: false,
        lazy: true,
        freezeOnBlur: true,
        animation: Platform.OS === "web" ? "none" : "shift",
        transitionSpec:
          Platform.OS === "web"
            ? undefined
            : {
                animation: "timing",
                config: {
                  duration: 220,
                  easing: Easing.bezier(0.2, 0, 0, 1),
                },
              },
        tabBarActiveTintColor: colors.brandAccent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.tabBarBorder,
          height: Platform.OS === "ios" ? 78 : 64,
          paddingBottom: Platform.OS === "ios" ? 20 : 8,
          paddingTop: 6,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("tabs.trip"),
          href: isTeacher ? null : undefined,
          tabBarIcon: ({ color, size }) => <Navigation size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="manifest"
        options={{
          title: t("tabs.manifest"),
          href: isTeacher ? null : undefined,
          tabBarIcon: ({ color, size }) => <ClipboardCheck size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="teacher-home"
        options={{
          title: t("tabs.teacherHome"),
          href: isTeacher ? undefined : null,
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="teacher-schedule"
        options={{
          title: t("tabs.teacherSchedule"),
          href: isTeacher ? undefined : null,
          tabBarIcon: ({ color, size }) => <CalendarDays size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="teacher-academics"
        options={{
          title: t("tabs.teacherAcademics"),
          href: isTeacher ? undefined : null,
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="teacher-messages"
        options={{
          title: t("tabs.teacherMessages"),
          href: isTeacher ? undefined : null,
          tabBarIcon: ({ color, size }) => <MessageSquare size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: isTeacher ? t("tabs.teacherProfile") : t("tabs.settings"),
          href: undefined,
          tabBarIcon: ({ color, size }) =>
            isTeacher ? <User size={size} color={color} /> : <Settings size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="teacher-more"
        options={{
          title: t("tabs.teacherMore"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-marks"
        options={{
          title: t("tabs.teacherMarks"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-exams"
        options={{
          title: t("teacher.quickExams"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-exam-submissions"
        options={{
          title: "Exam Submissions",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-exam-evaluation"
        options={{
          title: "Exam Evaluation",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-exam-results"
        options={{
          title: "Exam Results",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-exam-settings"
        options={{
          title: "Exam Settings",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-exam-schedule"
        options={{
          title: "Exam Schedule",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-create-exam"
        options={{
          title: "Create Exam",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-question-bank"
        options={{
          title: t("teacher.toolQuestionBank"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-add-question"
        options={{
          title: "Add Question",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-create-set"
        options={{
          title: "Create Set",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-favorite-questions"
        options={{
          title: "Favorite Questions",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-homework"
        options={{
          title: t("teacher.hwPageTitle"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-resources"
        options={{
          title: t("tabs.teacherResources"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-leave"
        options={{
          title: "Leave Application",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-lesson-plans"
        options={{
          title: "Lesson Plan",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-syllabus"
        options={{
          title: "Syllabus",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-grade-result"
        options={{
          title: "Grade & Result",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-assessments"
        options={{
          title: "Assessments",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-performance"
        options={{
          title: "Performance",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-reports"
        options={{
          title: "Reports",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-student-notes"
        options={{
          title: "Student Notes",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-tasks"
        options={{
          title: t("teacher.pendingTasksTitle"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-students"
        options={{
          title: t("teacher.studentsTitle"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-subjects"
        options={{
          title: t("teacher.subjectsTitle"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-attendance"
        options={{
          title: t("campus.attendance"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-attendance-reports"
        options={{
          title: t("teacher.toolReports"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-attendance-history"
        options={{
          title: "History",
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-attendance-settings"
        options={{
          title: t("teacher.toolSettings"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-notice-board"
        options={{
          title: t("teacher.toolNotice"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-circulars"
        options={{
          title: t("teacher.toolCirculars"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-calendar-events"
        options={{
          title: t("calendarEvents.title"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-duty-roster"
        options={{
          title: t("dutyRoster.title"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-staff-directory"
        options={{
          title: t("staffDirectory.title"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-library"
        options={{
          title: t("libraryPortal.title"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-documents"
        options={{
          title: t("documentsPortal.title"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-help-support"
        options={{
          title: t("helpSupport.title"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-app-settings"
        options={{
          title: t("appSettings.title"),
          href: null,
        }}
      />
      <Tabs.Screen
        name="teacher-edit-profile"
        options={{
          title: t("editProfile.title"),
          href: null,
        }}
      />
    </Tabs>
  );
}
