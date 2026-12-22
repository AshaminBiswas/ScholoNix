import React, { useCallback, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { CircularsTabKey } from "@scholonix/mobile-shared";
import { TeacherCircularsView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherCircularsScreen() {
  const { mode } = useAppTheme();
  const queryClient = useQueryClient();
  const token = useDriverStore((s) => s.token);
  const getClient = useDriverStore((s) => s.getClient);

  const [filters, setFilters] = useState<{
    tab: CircularsTabKey;
    academicYear: string;
    department: string;
    status: string;
    priority: string;
    search: string;
    page: number;
    pageSize: number;
  }>({
    tab: "all",
    academicYear: "2026-2027",
    department: "ALL",
    status: "ALL",
    priority: "ALL",
    search: "",
    page: 1,
    pageSize: 5,
  });

  const circularsQuery = useQuery({
    queryKey: ["teacher-circulars", token, filters],
    enabled: Boolean(token),
    queryFn: () => getClient().getCirculars(filters),
    staleTime: 20_000,
  });

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["teacher-circulars"] });
  }, [queryClient]);

  const handleOpenAssetUrl = useCallback(
    (url: string) => {
      const resolved = getClient().resolveCircularAssetUrl(url);
      void Linking.openURL(resolved).catch(() => undefined);
    },
    [getClient],
  );

  const handleShareLink = useCallback((title: string, refCode: string) => {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      const text = `${refCode} – ${title} (ScholoNix Official Circular)`;
      void navigator.clipboard.writeText(text).catch(() => undefined);
    }
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <TeacherCircularsView
        mode={mode}
        workspace={circularsQuery.data ?? null}
        loading={circularsQuery.isLoading}
        errorText={circularsQuery.error instanceof Error ? circularsQuery.error.message : null}
        filters={filters}
        onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        onRefresh={() => void refresh()}
        onMarkRead={async (circularId) => {
          await getClient().mutateCirculars({ action: "MARK_READ", circularId });
          await refresh();
        }}
        onAcknowledge={async (circularId) => {
          await getClient().mutateCirculars({ action: "ACKNOWLEDGE", circularId });
          await refresh();
        }}
        onOpenAssetUrl={handleOpenAssetUrl}
        onShareLink={handleShareLink}
        resolveAssetUrl={(url) => getClient().resolveCircularAssetUrl(url)}
      />
    </View>
  );
}
