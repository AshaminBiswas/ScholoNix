import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { LoginShowcase } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverLoginScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { mode, toggleTheme } = useAppTheme();

  const baseUrl = useDriverStore((s) => s.baseUrl);
  const locale = useDriverStore((s) => s.locale);
  const isLoading = useDriverStore((s) => s.isLoading);
  const user = useDriverStore((s) => s.user);
  const getClient = useDriverStore((s) => s.getClient);
  const setLocale = useDriverStore((s) => s.setLocale);
  const setBaseUrl = useDriverStore((s) => s.setBaseUrl);
  const signIn = useDriverStore((s) => s.signIn);
  const updateTemporaryPassword = useDriverStore((s) => s.updateTemporaryPassword);
  const resetOnboarding = useDriverStore((s) => s.resetOnboarding);

  return (
    <LoginShowcase
      appSurface="driver"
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
