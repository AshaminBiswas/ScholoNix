import React, { useCallback, useState } from "react";
import { Linking, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { DutyRangeMode } from "@scholonix/mobile-shared";
import { TeacherDutyRosterView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherDutyRosterScreen() {
  const { mode } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const getClient = useDriverStore((s) => s.getClient);

  const [filters, setFilters] = useState<{
    category: string;
    teacher: string;
    status: string;
    range: DutyRangeMode;
    weekDate: string;
    startDate: string;
    endDate: string;
    page: number;
    pageSize: number;
  }>({
    category: "all",
    teacher: "all",
    status: "all",
    range: "this-week",
    weekDate: "",
    startDate: "",
    endDate: "",
    page: 1,
    pageSize: 7,
  });

  const rosterQuery = useQuery({
    queryKey: ["teacher-duty-roster", token, filters],
    enabled: Boolean(token),
    queryFn: () => getClient().getDutyRosterWorkspace(filters),
    staleTime: 15_000,
  });

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["teacher-duty-roster"] });
  }, [queryClient]);

  const handleOpenAssetUrl = useCallback(
    (url: string) => {
      const resolved = getClient().resolveDutyRosterAssetUrl(url);
      void Linking.openURL(resolved).catch(() => undefined);
    },
    [getClient],
  );

  return (
    <View style={{ flex: 1 }}>
      <TeacherDutyRosterView
        mode={mode}
        workspace={rosterQuery.data ?? null}
        loading={rosterQuery.isLoading}
        refreshing={rosterQuery.isRefetching}
        errorText={rosterQuery.error instanceof Error ? rosterQuery.error.message : null}
        filters={filters}
        onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        onBack={() => router.back()}
        onRefresh={() => void refresh()}
        onOpenAssetUrl={handleOpenAssetUrl}
      />
    </View>
  );
}
