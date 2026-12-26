import React from "react";
import { useIsFocused, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { MessagingScreen } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherMessagesScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const params = useLocalSearchParams<{ roomId?: string }>();
  const { mode } = useAppTheme();

  const token = useDriverStore((s) => s.token);
  const baseUrl = useDriverStore((s) => s.baseUrl);
  const user = useDriverStore((s) => s.user);

  return (
    <MessagingScreen
      mode={mode}
      baseUrl={baseUrl}
      authToken={token ?? ""}
      currentUserId={user?.id ?? ""}
      currentUserName={user?.name ?? "Teacher"}
      currentUserRole="TEACHER"
      initialRoomId={params.roomId || null}
      onRoomChange={(nextRoomId) => {
        if ((params.roomId || null) !== (nextRoomId ?? null)) {
          router.setParams({ roomId: nextRoomId ?? "" });
        }
      }}
      isFocused={isFocused}
      onExit={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(driver)/teacher-home" as Href);
        }
      }}
    />
  );
}
