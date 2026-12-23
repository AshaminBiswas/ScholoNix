import React, { useCallback, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CalendarEventAttachmentDTO,
  CalendarEventCategoryFilter,
  CalendarEventStatusFilter,
} from "@scholonix/mobile-shared";
import {
  CalendarEventsPortalView,
  type UpsertCalendarEventPayload,
} from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

function pickWebEventFile(): Promise<File | null> {
  return new Promise((resolve) => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      resolve(null);
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export default function TeacherCalendarEventsScreen() {
  const { mode } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const getClient = useDriverStore((s) => s.getClient);

  const [listFilters, setListFilters] = useState<{
    search: string;
    status: CalendarEventStatusFilter;
    category: CalendarEventCategoryFilter;
    page: number;
    pageSize: number;
  }>({
    search: "",
    status: "all",
    category: "all",
    page: 1,
    pageSize: 5,
  });

  const eventsQuery = useQuery({
    queryKey: ["calendar-events-workspace", token, listFilters],
    enabled: Boolean(token),
    queryFn: () => getClient().getCalendarEventsWorkspace(listFilters),
    staleTime: 15_000,
  });

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["calendar-events-workspace"] });
  }, [queryClient]);

  const handleSaveEvent = useCallback(
    async (payload: UpsertCalendarEventPayload) => {
      await getClient().upsertCalendarEvent({
        id: payload.id,
        title: payload.title,
        description: payload.description,
        categoryName: payload.categoryName,
        status: payload.status,
        startDate: payload.startDate,
        endDate: payload.endDate,
        startTime: payload.startTime,
        endTime: payload.endTime,
        isAllDay: payload.isAllDay,
        venueName: payload.venueName,
        organizerName: payload.organizerName,
        classScope: payload.classScope,
        attachments: payload.attachments.map((a) => ({
          id: a.id,
          fileName: a.fileName,
          mimeType: a.mimeType,
          fileSizeBytes: a.fileSizeBytes,
          storageKey: a.storageKey,
          storageProvider: a.storageProvider,
        })),
      });
      await refresh();
    },
    [getClient, refresh],
  );

  const handleUploadAttachment = useCallback(async (): Promise<CalendarEventAttachmentDTO | null> => {
    const file = await pickWebEventFile();
    if (!file) return null;
    const formData = new FormData();
    formData.append("file", file, file.name);
    const res = await getClient().uploadCalendarEventAttachment(formData);
    return res.asset;
  }, [getClient]);

  const handleOpenAssetUrl = useCallback(
    (url: string) => {
      const resolved = getClient().resolveCalendarEventAssetUrl(url);
      void Linking.openURL(resolved).catch(() => undefined);
    },
    [getClient],
  );

  return (
    <View style={{ flex: 1 }}>
      <CalendarEventsPortalView
        mode={mode}
        workspace={eventsQuery.data ?? null}
        loading={eventsQuery.isLoading}
        refreshing={eventsQuery.isRefetching}
        errorText={eventsQuery.error instanceof Error ? eventsQuery.error.message : null}
        listFilters={listFilters}
        onChangeListFilters={(patch) => setListFilters((prev) => ({ ...prev, ...patch }))}
        onBack={() => router.back()}
        onRefresh={() => void refresh()}
        onSaveEvent={handleSaveEvent}
        onUploadAttachment={handleUploadAttachment}
        onOpenAssetUrl={handleOpenAssetUrl}
      />
    </View>
  );
}
