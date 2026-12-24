import React, { useEffect } from "react";
import { Platform } from "react-native";
import { Stack, useRouter, useSegments, type Href } from "expo-router";

if (Platform.OS !== "web") {
  // Register background GPS task only on native driver platforms.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("../src/services/location-task");
}
import { resolveActiveStaffAppMode } from "@scholonix/mobile-shared";
import {
  AppLaunchSkeleton,
  GlobalCommsNotifier,
  attachCommsNotificationListener,
  registerCommsPushToken,
} from "@scholonix/mobile-ui";
import { DriverProviders, useAppTheme } from "../src/providers/app-providers";
import { useDriverStore } from "../src/stores/driver-store";

function DriverAuthGate() {
  const { mode } = useAppTheme();
  const hydrated = useDriverStore((s) => s.hydrated);
  const sessionValidating = useDriverStore((s) => s.sessionValidating);
  const token = useDriverStore((s) => s.token);
  const baseUrl = useDriverStore((s) => s.baseUrl);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const onboardingCompleted = useDriverStore((s) => s.onboardingCompleted);
  const segments = useSegments();
  const router = useRouter();

  const awaitingSessionCheck = Boolean(token && !user && sessionValidating);
  const authedReady = Boolean(token && user && !user.mustChangePassword);

  useEffect(() => {
    if (!authedReady || !token || !baseUrl) return;
    void registerCommsPushToken({
      baseUrl,
      authToken: token,
      projectId: "8821c26b-a1dc-48a3-a72a-96c6e4dde599",
    });
    return attachCommsNotificationListener((target) => {
      if (target.actionIdentifier === "decline") return;
      const qs = new URLSearchParams();
      if (target.roomId) qs.set("roomId", target.roomId);
      if (target.callId) qs.set("callId", target.callId);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      router.push(`/(driver)/teacher-messages${suffix}` as Href);
    });
  }, [authedReady, baseUrl, router, token]);

  useEffect(() => {
    if (!hydrated || awaitingSessionCheck) return;
    const segmentList: readonly string[] = segments;
    const inAuth = segmentList[0] === "(auth)";
    const currentLeaf = segmentList[1];
    const isAuthenticated = Boolean(token && user && !user.mustChangePassword);
    const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

    if (isAuthenticated && inAuth) {
      router.replace((staffMode === "TEACHER" ? "/(driver)/teacher-home" : "/(driver)") as Href);
    } else if (!isAuthenticated) {
      if (!onboardingCompleted && (!inAuth || currentLeaf !== "onboarding")) {
        router.replace("/(auth)/onboarding");
      } else if (onboardingCompleted && !inAuth) {
        router.replace("/(auth)/login");
      }
    }
  }, [
    awaitingSessionCheck,
    hydrated,
    onboardingCompleted,
    preferredStaffMode,
    router,
    segments,
    token,
    user,
  ]);

  if (!hydrated || awaitingSessionCheck) {
    return <AppLaunchSkeleton mode={mode} />;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(driver)" options={{ headerShown: false }} />
      </Stack>
      <GlobalCommsNotifier
        enabled={authedReady}
        mode={mode}
        baseUrl={baseUrl}
        authToken={token ?? ""}
        currentUserId={user?.id ?? ""}
        onOpenRoom={(roomId) =>
          router.push(`/(driver)/teacher-messages?roomId=${encodeURIComponent(roomId)}` as Href)
        }
      />
    </>
  );
}

export default function DriverRootLayout() {
  return (
    <DriverProviders>
      <DriverAuthGate />
    </DriverProviders>
  );
}
