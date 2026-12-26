import React from "react";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { MessagingScreen } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusUpdatesMessagesScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const params = useLocalSearchParams<{ roomId?: string; tripId?: string }>();
  const { mode } = useAppTheme();

  const user = useCampusSessionStore((s) => s.user);
  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const token = useCampusSessionStore((s) => s.token);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());

  const commsRole: "STUDENT" | "PARENT" | "TEACHER" =
    activeRole === "STUDENT"
      ? "STUDENT"
      : activeRole === "TEACHER"
        ? "TEACHER"
        : "PARENT";

  return (
    <MessagingScreen
      mode={mode}
      baseUrl={baseUrl}
      authToken={token ?? ""}
      currentUserId={user?.id ?? ""}
      currentUserName={user?.name ?? "You"}
      currentUserRole={commsRole}
      initialRoomId={params.roomId || null}
      activeTripId={params.tripId || null}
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
          router.replace("/(tabs)");
        }
      }}
    />
  );
}
