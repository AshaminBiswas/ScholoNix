import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { PasswordRecoveryShowcase } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusForgotPasswordScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { mode } = useAppTheme();

  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const getClient = useCampusSessionStore((s) => s.getClient);
  const setBaseUrl = useCampusSessionStore((s) => s.setBaseUrl);
  const signIn = useCampusSessionStore((s) => s.signIn);

  return (
    <PasswordRecoveryShowcase
      appSurface="campus"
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
