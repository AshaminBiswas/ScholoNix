import React, { useCallback, useState } from "react";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  resolveActiveStaffAppMode,
  type UpdateTeacherProfilePayload,
} from "@scholonix/mobile-shared";
import { TeacherEditProfileView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherEditProfileScreen() {
  const { mode } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["teacher-edit-profile", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherProfileWorkspace(),
  });

  const handleSave = useCallback(
    async (payload: UpdateTeacherProfilePayload): Promise<boolean> => {
      setSaving(true);
      setErrorMessage(null);
      try {
        await getClient().updateTeacherProfile(payload);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["teacher-edit-profile"] }),
          queryClient.invalidateQueries({ queryKey: ["teacher-portal"] }),
        ]);
        return true;
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Could not save profile changes.",
        );
        return false;
      } finally {
        setSaving(false);
      }
    },
    [getClient, queryClient],
  );

  const handleUploadPhoto = useCallback(
    async (formData: FormData): Promise<boolean> => {
      setUploadingPhoto(true);
      setErrorMessage(null);
      try {
        await getClient().uploadTeacherProfilePhoto(formData);
        await queryClient.invalidateQueries({ queryKey: ["teacher-edit-profile"] });
        return true;
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Could not upload profile photo.",
        );
        return false;
      } finally {
        setUploadingPhoto(false);
      }
    },
    [getClient, queryClient],
  );

  if (staffMode !== "TEACHER") return null;

  return (
    <TeacherEditProfileView
      mode={mode}
      profile={query.data ?? null}
      loading={query.isLoading}
      refreshing={query.isRefetching}
      saving={saving}
      uploadingPhoto={uploadingPhoto}
      errorMessage={errorMessage}
      resolveAssetUrl={(url) => getClient().resolveTeacherProfileAssetUrl(url)}
      onRefresh={() => void query.refetch()}
      onSaveProfile={handleSave}
      onUploadPhoto={(fd) => handleUploadPhoto(fd)}
      onDone={() => router.replace("/(driver)/settings" as Href)}
    />
  );
}
