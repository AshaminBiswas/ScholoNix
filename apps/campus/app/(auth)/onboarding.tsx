import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { OnboardingShowcase } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusOnboardingScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { mode, toggleTheme } = useAppTheme();
  const locale = useCampusSessionStore((s) => s.locale);
  const setLocale = useCampusSessionStore((s) => s.setLocale);
  const completeOnboarding = useCampusSessionStore((s) => s.completeOnboarding);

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
