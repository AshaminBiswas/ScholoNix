import React, { useCallback, useState } from "react";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  resolveActiveStaffAppMode,
  type AppSettingsLocaleCode,
  type AppSettingsNotificationsDTO,
  type AppSettingsTextSize,
  type AppSettingsThemeMode,
  type AppSettingsTwoFactorMethod,
} from "@scholonix/mobile-shared";
import { TeacherAppSettingsView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { stopDriverBackgroundTracking } from "../../src/services/location-task";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherAppSettingsScreen() {
  const { mode } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const themePreference = useDriverStore((s) => s.themePreference);
  const locale = useDriverStore((s) => s.locale);
  const setThemePreference = useDriverStore((s) => s.setThemePreference);
  const setLocale = useDriverStore((s) => s.setLocale);
  const signOut = useDriverStore((s) => s.signOut);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const query = useQuery({
    queryKey: ["teacher-app-settings", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getAppSettingsWorkspace(),
  });

  const runMutation = useCallback(
    async (fn: () => Promise<unknown>, okMsg?: string): Promise<boolean> => {
      setBusy(true);
      setBanner(null);
      try {
        await fn();
        await queryClient.invalidateQueries({ queryKey: ["teacher-app-settings"] });
        if (okMsg) setBanner({ ok: true, text: okMsg });
        return true;
      } catch (err) {
        setBanner({
          ok: false,
          text: err instanceof Error ? err.message : "Could not save setting.",
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [queryClient],
  );

  if (staffMode !== "TEACHER") return null;

  return (
    <TeacherAppSettingsView
      mode={mode}
      workspace={query.data ?? null}
      activeThemePreference={themePreference}
      activeLocale={locale}
      loading={query.isLoading}
      refreshing={query.isRefetching}
      busy={busy}
      banner={banner}
      onRefresh={() => void query.refetch()}
      onUpdatePreferences={(patch: {
        theme?: AppSettingsThemeMode;
        language?: AppSettingsLocaleCode;
        textSize?: AppSettingsTextSize;
        autoDownload?: boolean;
      }) => {
        if (patch.theme) void setThemePreference(patch.theme);
        if (patch.language) void setLocale(patch.language);
        void runMutation(
          () => getClient().mutateAppSettings({ action: "UPDATE_PREFERENCES", ...patch }),
          "Preference saved.",
        );
      }}
      onUpdateNotification={(patch: Partial<AppSettingsNotificationsDTO>) =>
        void runMutation(
          () => getClient().mutateAppSettings({ action: "UPDATE_NOTIFICATIONS", ...patch }),
          "Notification preference saved.",
        )
      }
      onUpdate2FA={(enabled: boolean, method: AppSettingsTwoFactorMethod) =>
        runMutation(
          () => getClient().mutateAppSettings({ action: "UPDATE_2FA", enabled, method }),
          enabled ? `2FA enabled (${method}).` : "2FA disabled.",
        )
      }
      onRevokeDevice={(deviceId: string) =>
        void runMutation(
          () => getClient().mutateAppSettings({ action: "REVOKE_DEVICE", deviceId }),
          "Device session revoked.",
        )
      }
      onChangePassword={(currentPassword: string, newPassword: string) =>
        runMutation(
          () =>
            getClient().mutateAppSettings({
              action: "CHANGE_PASSWORD",
              currentPassword,
              newPassword,
            }),
          "Password updated successfully.",
        )
      }
      onClearCache={() =>
        runMutation(
          () => getClient().mutateAppSettings({ action: "CLEAR_CACHE" }),
          "Temporary cache cleared.",
        )
      }
      onSubmitRating={(rating: number, feedback: string) =>
        runMutation(
          () => getClient().mutateAppSettings({ action: "SUBMIT_RATING", rating, feedback }),
          `Thank you for your ${rating}-star feedback!`,
        )
      }
      onSignOut={async () => {
        await stopDriverBackgroundTracking();
        await signOut();
        router.replace("/login" as Href);
      }}
    />
  );
}
