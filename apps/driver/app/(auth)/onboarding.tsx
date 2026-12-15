import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { OnboardingShowcase } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverOnboardingScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { mode, toggleTheme } = useAppTheme();
  const locale = useDriverStore((s) => s.locale);
  const setLocale = useDriverStore((s) => s.setLocale);
  const completeOnboarding = useDriverStore((s) => s.completeOnboarding);

  const handleDone = async () => {
    await completeOnboarding();
    router.replace("/(auth)/login");
  };

  return (
    <OnboardingShowcase
      mode={mode}
      locale={locale}
      onToggleTheme={toggleTheme}
      onChangeLocale={(nextLocale) => void setLocale(nextLocale)}
      onComplete={() => void handleDone()}
      isFocused={isFocused}
    />
  );
}
