import React, { useEffect } from "react";
import { Easing, Platform } from "react-native";
import { Tabs, useRouter, useSegments, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  Award,
  BookOpenCheck,
  ClipboardCheck,
  FolderOpen,
  LayoutDashboard,
  Navigation,
  Settings,
  User,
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
    } else if (!isTeacher && leaf && leaf.startsWith("teacher-")) {
      router.replace("/(driver)");
    }
  }, [isTeacher, router, segments, token, user]);

  return (
    <Tabs
      backBehavior="history"
      tabBar={(tabProps) => <FloatingTabBar mode={mode} {...tabProps} />}
      screenOptions={{
        headerShown: false,
        animation: "shift",
        transitionSpec: {
          animation: "timing",
          config: {
            duration: 240,
            easing: Easing.out(Easing.cubic),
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
          tabBarIcon: ({ color, size }) => <LayoutDashboard size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="teacher-academics"
        options={{
          title: t("tabs.teacherAcademics"),
          href: isTeacher ? undefined : null,
          tabBarIcon: ({ color, size }) => <BookOpenCheck size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="teacher-marks"
        options={{
          title: t("tabs.teacherMarks"),
          href: isTeacher ? undefined : null,
          tabBarIcon: ({ color, size }) => <Award size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="teacher-resources"
        options={{
          title: t("tabs.teacherResources"),
          href: isTeacher ? undefined : null,
          tabBarIcon: ({ color, size }) => <FolderOpen size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: isTeacher ? t("tabs.teacherProfile") : t("tabs.settings"),
          tabBarIcon: ({ color, size }) =>
            isTeacher ? <User size={size} color={color} /> : <Settings size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
