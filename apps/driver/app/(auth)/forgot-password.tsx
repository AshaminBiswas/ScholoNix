import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { PasswordRecoveryShowcase } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function DriverForgotPasswordScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { mode } = useAppTheme();

  const baseUrl = useDriverStore((s) => s.baseUrl);
  const getClient = useDriverStore((s) => s.getClient);
  const setBaseUrl = useDriverStore((s) => s.setBaseUrl);
  const signIn = useDriverStore((s) => s.signIn);

  return (
    <PasswordRecoveryShowcase
      appSurface="driver"
      mode={mode}
      defaultBaseUrl={baseUrl}
      onSaveBaseUrl={(url) => setBaseUrl(url)}
      onRequestOtp={async ({ identifier, channel, purpose }) => {
        const res = await getClient().requestOtp({ identifier, channel, purpose });
        return {
          destinationMasked: res.data.destinationMasked,
          cooldownSeconds: res.data.cooldownSeconds,
          expiresInMinutes: res.data.expiresInMinutes,
        };
      }}
      onVerifyOtp={async ({ identifier, code, channel, purpose }) => {
        const res = await getClient().verifyOtp({ identifier, code, channel, purpose });
        return {
          verificationToken: res.data.verificationToken,
          channel: res.data.channel,
        };
      }}
      onResetPassword={async (input) => {
        await getClient().resetPassword(input);
      }}
      onAutoSignIn={({ identifier, password, baseUrl: apiBase }) =>
        signIn({ identifier, password, baseUrl: apiBase })
      }
      onBackToLogin={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(auth)/login");
        }
      }}
      isFocused={isFocused}
    />
  );
}
