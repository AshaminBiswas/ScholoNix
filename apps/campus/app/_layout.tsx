import React, { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { AppProviders, useAppTheme } from "../src/providers/app-providers";
import { useCampusSessionStore } from "../src/stores/session-store";

function RootNavigator() {
  const { colors } = useAppTheme();
  const hydrated = useCampusSessionStore((s) => s.hydrated);
  const token = useCampusSessionStore((s) => s.token);
  const user = useCampusSessionStore((s) => s.user);
  const onboardingCompleted = useCampusSessionStore((s) => s.onboardingCompleted);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    const segmentList: readonly string[] = segments;
    const inAuthGroup = segmentList[0] === "(auth)";
    const currentLeaf = segmentList[1];
    const isAuthenticated = Boolean(token && user && !user.mustChangePassword);

    if (isAuthenticated && inAuthGroup) {
      router.replace("/(tabs)");
    } else if (!isAuthenticated) {
      if (!onboardingCompleted && (!inAuthGroup || currentLeaf !== "onboarding")) {
        router.replace("/(auth)/onboarding");
      } else if (onboardingCompleted && !inAuthGroup) {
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
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="notifications"
        options={{
          headerShown: false,
          animation: "slide_from_right",
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}
