import React from "react";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { MessagingScreen } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusRealtimeMessagesScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const params = useLocalSearchParams<{ tripId?: string; roomId?: string }>();
  const { mode } = useAppTheme();

  const user = useCampusSessionStore((s) => s.user);
  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const token = useCampusSessionStore((s) => s.token);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());

  const commsRole: "PARENT" | "STUDENT" =
    activeRole === "STUDENT" ? "STUDENT" : "PARENT";

  return (
    <MessagingScreen
      mode={mode}
      baseUrl={baseUrl}
      authToken={token ?? ""}
      currentUserId={user?.id ?? ""}
      currentUserName={user?.name ?? "You"}
      currentUserRole={commsRole}
      initialRoomId={params.roomId ?? null}
      activeTripId={params.tripId ?? null}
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
