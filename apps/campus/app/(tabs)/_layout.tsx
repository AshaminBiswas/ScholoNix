import React, { useCallback, useEffect, useState } from "react";
import { Easing, Platform } from "react-native";
import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import { BookOpen, Coins, GraduationCap, Home, MessageSquare, User } from "lucide-react-native";
import { isModuleEnabled } from "@scholonix/mobile-shared";
import {
  AppPermissionsModal,
  FloatingTabBar,
  type AppPermissionItem,
} from "@scholonix/mobile-ui";
import {
  checkCampusPermissions,
  openCampusPermissionSettings,
  requestAllCampusPermissions,
  type CampusPermissionSnapshot,
} from "../../src/lib/permissions";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusTabsLayout() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const entitlements = useCampusSessionStore((s) => s.entitlements);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const locale = useCampusSessionStore((s) => s.locale);
  const needsPermissionPrompt = useCampusSessionStore((s) => s.needsPermissionPrompt);
  const dismissPermissionPrompt = useCampusSessionStore((s) => s.dismissPermissionPrompt);

  const [permModalOpen, setPermModalOpen] = useState(false);
  const [permBusy, setPermBusy] = useState(false);
  const [permSnapshot, setPermSnapshot] = useState<CampusPermissionSnapshot | null>(null);

  useEffect(() => {
    if (!needsPermissionPrompt) {
      setPermModalOpen(false);
      return;
    }
    let active = true;
    void checkCampusPermissions().then((snap) => {
      if (!active) return;
      if (snap.allGranted) {
        dismissPermissionPrompt();
        setPermModalOpen(false);
      } else {
        setPermSnapshot(snap);
        setPermModalOpen(true);
      }
    });
    return () => {
      active = false;
    };
  }, [dismissPermissionPrompt, needsPermissionPrompt]);

  const handleAllowAllPermissions = useCallback(async () => {
    setPermBusy(true);
    try {
      const updated = await requestAllCampusPermissions();
      setPermSnapshot(updated);
      if (updated.allGranted) {
        dismissPermissionPrompt();
        setPermModalOpen(false);
      }
    } finally {
      setPermBusy(false);
    }
  }, [dismissPermissionPrompt]);

  const handleDismissPermissions = useCallback(() => {
    dismissPermissionPrompt();
    setPermModalOpen(false);
  }, [dismissPermissionPrompt]);

  const permissionItems: AppPermissionItem[] = [
    {
      id: "notifications",
      icon: "notifications",
      title: t("permissions.notificationsTitle"),
      description: t("permissions.notificationsDescCampus"),
      status: permSnapshot?.notifications ?? "undetermined",
    },
    ...(Platform.OS !== "web"
      ? [
          {
            id: "mediaLibrary",
            icon: "media" as const,
            title: t("permissions.mediaTitle"),
            description: t("permissions.mediaDescCampus"),
            status: permSnapshot?.mediaLibrary ?? ("undetermined" as const),
          },
        ]
      : []),
  ];

  const showFees =
    activeRole !== "TEACHER" &&
    (!entitlements || isModuleEnabled(entitlements, "feeLedgers"));

  const renderTabBar = useCallback(
    (
      props: Parameters<
        NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
      >[0],
    ) => {
      const activeRouteName = props.state.routes[props.state.index]?.name;
      if (activeRouteName === "updates" || activeRouteName === "messages") {
        return null;
      }
      return <FloatingTabBar {...props} mode={mode} />;
    },
    [mode],
  );

  return (
    <>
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
        name="updates"
        options={{
          title: t("tabs.messages"),
          tabBarIcon: ({ color, size }) => <MessageSquare size={size} color={color} />,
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
        name="transport"
        options={{
          title: t("tabs.transport"),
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
      <Tabs.Screen
        name="messages"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="notices"
        options={{
          href: null,
        }}
      />
      </Tabs>
      <AppPermissionsModal
        visible={permModalOpen}
        mode={mode}
        locale={locale}
        appSurface="campus"
        items={permissionItems}
        busy={permBusy}
        canAskAgain={permSnapshot?.canAskAgain ?? true}
        onAllowAll={handleAllowAllPermissions}
        onOpenSettings={() => void openCampusPermissionSettings()}
        onDismiss={handleDismissPermissions}
      />
    </>
  );
}
