import React from "react";
import { Redirect, Stack } from "expo-router";
import { useCampusAuthStore } from "../../store/auth-store";

export default function ProtectedRoutesLayout() {
  const { hydrated, session } = useCampusAuthStore();

  if (!hydrated) {
    return null;
  }

  if (!session || session.user.mustChangePassword) {
    return <Redirect href="/" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
