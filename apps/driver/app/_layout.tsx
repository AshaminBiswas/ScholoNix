import "../src/services/location-task";
import React, { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { DriverProviders, useAppTheme } from "../src/providers/app-providers";
import { useDriverStore } from "../src/stores/driver-store";

function DriverAuthGate() {
  const { colors } = useAppTheme();
  const hydrated = useDriverStore((s) => s.hydrated);
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const onboardingCompleted = useDriverStore((s) => s.onboardingCompleted);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    const segmentList: readonly string[] = segments;
    const inAuth = segmentList[0] === "(auth)";
    const currentLeaf = segmentList[1];
    const isAuthenticated = Boolean(token && user && !user.mustChangePassword);

    if (isAuthenticated && inAuth) {
      router.replace("/(driver)");
    } else if (!isAuthenticated) {
      if (!onboardingCompleted && (!inAuth || currentLeaf !== "onboarding")) {
        router.replace("/(auth)/onboarding");
      } else if (onboardingCompleted && !inAuth) {
        router.replace("/(auth)/login");
      }
    }
  }, [hydrated, onboardingCompleted, router, segments, token, user]);

  if (!hydrated) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator size="large" color={colors.brandAccent} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(driver)" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function DriverRootLayout() {
  return (
    <DriverProviders>
      <DriverAuthGate />
    </DriverProviders>
  );
}
