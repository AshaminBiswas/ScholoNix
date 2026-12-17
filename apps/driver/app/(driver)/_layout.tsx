import React, { useEffect } from "react";
import { Easing } from "react-native";
import { Tabs, useRouter, useSegments, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  Award,
  BookOpenCheck,
  ClipboardCheck,
  LayoutDashboard,
  Navigation,
  Settings,
} from "lucide-react-native";
import { resolveActiveStaffAppMode } from "@scholonix/mobile-shared";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverTabsLayout() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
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
        name="settings"
        options={{
          title: t("tabs.settings"),
          tabBarIcon: ({ color, size }) => <Settings size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
