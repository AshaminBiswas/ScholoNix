import React from "react";
import { Redirect, useLocalSearchParams } from "expo-router";

export default function CampusRealtimeMessagesRedirect() {
  const params = useLocalSearchParams<{ tripId?: string; roomId?: string }>();
  const nextParams: Record<string, string> = {};
  if (params.roomId) nextParams.roomId = params.roomId;
  if (params.tripId) nextParams.tripId = params.tripId;
  return (
    <Redirect
      href={{
        pathname: "/(tabs)/updates",
        params: nextParams,
      }}
    />
  );
}
