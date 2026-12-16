import React, { useCallback } from "react";
import { Easing, Platform } from "react-native";
import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import { BookOpen, Bus, Coins, GraduationCap, Home, User } from "lucide-react-native";
import { isModuleEnabled } from "@scholonix/mobile-shared";
import { FloatingTabBar } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusTabsLayout() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const entitlements = useCampusSessionStore((s) => s.entitlements);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());

  const showFees =
    activeRole !== "TEACHER" &&
    (!entitlements || isModuleEnabled(entitlements, "feeLedgers"));
  const showTransportTab =
    !entitlements ||
    isModuleEnabled(entitlements, "students") ||
    isModuleEnabled(entitlements, "transportLiveGps");

  const renderTabBar = useCallback(
    (
      props: Parameters<
        NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
      >[0],
    ) => <FloatingTabBar {...props} mode={mode} />,
    [mode],
  );

  return (
    <Tabs
      backBehavior="history"
      tabBar={renderTabBar}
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
                  duration: 240,
                  easing: Easing.out(Easing.cubic),
                },
              },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("tabs.home"),
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="academics"
        options={{
          title: t("tabs.academics"),
          tabBarIcon: ({ color, size }) => <GraduationCap size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="fees"
        options={{
          title: t("tabs.fees"),
          href: showFees ? undefined : null,
          tabBarIcon: ({ color, size }) => <Coins size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="transport"
        options={{
          title: t("tabs.transport"),
          href: showTransportTab ? undefined : null,
          tabBarIcon: ({ color, size }) => <Bus size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="subjects"
        options={{
          title: t("tabs.subjects"),
          tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="updates"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t("tabs.profile"),
          href: null,
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="results"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="homework"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="events"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="resources"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
