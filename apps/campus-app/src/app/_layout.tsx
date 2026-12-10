import React, { useEffect } from "react";
import { Platform, Text, TextInput, View } from "react-native";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { MobileDashboardSkeleton } from "../components/mobile-skeleton";

let defaultsApplied = false;

function applyArchivoDefaultTypography() {
  if (defaultsApplied) return;
  defaultsApplied = true;

  const TextAny = Text as unknown as { defaultProps?: { style?: unknown } };
  TextAny.defaultProps = TextAny.defaultProps ?? {};
  TextAny.defaultProps.style = [{ fontFamily: "Archivo" }, TextAny.defaultProps.style];

  const InputAny = TextInput as unknown as { defaultProps?: { style?: unknown } };
  InputAny.defaultProps = InputAny.defaultProps ?? {};
  InputAny.defaultProps.style = [{ fontFamily: "Archivo" }, InputAny.defaultProps.style];

  if (Platform.OS === "web" && typeof document !== "undefined") {
    document.documentElement.style.fontFamily = "'Archivo', sans-serif";
    document.body.style.fontFamily = "'Archivo', sans-serif";
  }
}

export default function CampusRootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Archivo: require("../../assets/fonts/Archivo-Regular.ttf"),
    "Archivo-Regular": require("../../assets/fonts/Archivo-Regular.ttf"),
    "Archivo-Medium": require("../../assets/fonts/Archivo-Medium.ttf"),
    "Archivo-SemiBold": require("../../assets/fonts/Archivo-SemiBold.ttf"),
    "Archivo-Bold": require("../../assets/fonts/Archivo-Bold.ttf"),
    "Archivo-ExtraBold": require("../../assets/fonts/Archivo-ExtraBold.ttf"),
    "Archivo-Black": require("../../assets/fonts/Archivo-Black.ttf"),
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      applyArchivoDefaultTypography();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError && Platform.OS !== "web") {
    return (
      <View style={{ flex: 1, padding: 16, justifyContent: "center" }}>
        <MobileDashboardSkeleton />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </SafeAreaProvider>
  );
}
