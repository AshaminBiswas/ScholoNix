import React, { useEffect } from "react";
import { Stack, useRouter, useSegments, type Href } from "expo-router";
import {
  AppLaunchSkeleton,
  GlobalCommsNotifier,
  attachCommsNotificationListener,
  registerCommsPushToken,
} from "@scholonix/mobile-ui";
import { AppProviders, useAppTheme } from "../src/providers/app-providers";
import { useCampusSessionStore } from "../src/stores/session-store";

function RootNavigator() {
  const { mode } = useAppTheme();
  const hydrated = useCampusSessionStore((s) => s.hydrated);
  const token = useCampusSessionStore((s) => s.token);
  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const user = useCampusSessionStore((s) => s.user);
  const onboardingCompleted = useCampusSessionStore((s) => s.onboardingCompleted);
  const segments = useSegments();
  const router = useRouter();

  const inAuthGroup = segments[0] === "(auth)";
  const currentLeaf = segments[1] ?? null;
  const isAuthenticated = Boolean(token && user && !user.mustChangePassword);

  useEffect(() => {
    if (!isAuthenticated || !token || !baseUrl) return;
    void registerCommsPushToken({
      baseUrl,
      authToken: token,
      projectId: "54827580-70e1-4e30-9bf0-df9331c6317a",
    });
    return attachCommsNotificationListener((target) => {
      if (target.actionIdentifier === "decline") return;
      const qs = new URLSearchParams();
      if (target.roomId) qs.set("roomId", target.roomId);
      if (target.callId) qs.set("callId", target.callId);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      router.push(`/(tabs)/updates${suffix}` as Href);
    });
  }, [baseUrl, isAuthenticated, router, token]);

  useEffect(() => {
    if (!hydrated) return;

    if (isAuthenticated && inAuthGroup) {
      router.replace("/(tabs)");
    } else if (!isAuthenticated) {
      if (!onboardingCompleted && (!inAuthGroup || currentLeaf !== "onboarding")) {
        router.replace("/(auth)/onboarding");
      } else if (onboardingCompleted && !inAuthGroup) {
        router.replace("/(auth)/login");
      }
    }
  }, [currentLeaf, hydrated, inAuthGroup, isAuthenticated, onboardingCompleted, router]);

  if (!hydrated) {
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
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="notifications"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
      </Stack>
      <GlobalCommsNotifier
        enabled={isAuthenticated}
        mode={mode}
        baseUrl={baseUrl}
        authToken={token ?? ""}
        currentUserId={user?.id ?? ""}
        onOpenRoom={(roomId) =>
          router.push(`/(tabs)/updates?roomId=${encodeURIComponent(roomId)}` as Href)
        }
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}
