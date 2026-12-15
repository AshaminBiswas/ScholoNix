import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { LoginShowcase } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusLoginScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { mode, toggleTheme } = useAppTheme();

  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const locale = useCampusSessionStore((s) => s.locale);
  const isLoading = useCampusSessionStore((s) => s.isLoading);
  const user = useCampusSessionStore((s) => s.user);
  const getClient = useCampusSessionStore((s) => s.getClient);
  const setLocale = useCampusSessionStore((s) => s.setLocale);
  const setBaseUrl = useCampusSessionStore((s) => s.setBaseUrl);
  const signIn = useCampusSessionStore((s) => s.signIn);
  const updateTemporaryPassword = useCampusSessionStore((s) => s.updateTemporaryPassword);
  const resetOnboarding = useCampusSessionStore((s) => s.resetOnboarding);

  return (
    <LoginShowcase
      appSurface="campus"
      mode={mode}
      locale={locale}
      defaultBaseUrl={baseUrl}
      isLoading={isLoading}
      mustChangePasswordUser={user?.mustChangePassword ? user : null}
      onToggleTheme={toggleTheme}
      onChangeLocale={(nextLocale) => void setLocale(nextLocale)}
      onSaveBaseUrl={(url) => setBaseUrl(url)}
      onRequestOtp={async ({ identifier, channel, purpose }) => {
        const res = await getClient().requestOtp({
          identifier,
          channel,
          purpose: purpose ?? "LOGIN",
        });
        return { destinationMasked: res.data.destinationMasked };
      }}
      onVerifyOtp={async ({ identifier, code, channel, purpose }) => {
        const res = await getClient().verifyOtp({
          identifier,
          code,
          channel,
          purpose: purpose ?? "LOGIN",
        });
        return {
          verificationToken: res.data.verificationToken,
          channel: res.data.channel,
        };
      }}
      onSignIn={signIn}
      onChangePassword={updateTemporaryPassword}
      onResetPassword={async (input) => {
        await getClient().resetPassword(input);
      }}
      onOpenForgotPassword={() => router.push("/(auth)/forgot-password")}
      onReplayTour={() => {
        void resetOnboarding().then(() => router.replace("/(auth)/onboarding"));
      }}
      isFocused={isFocused}
    />
  );
}
