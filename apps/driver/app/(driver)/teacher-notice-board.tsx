import React, { useCallback, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { NoticeBoardTabKey } from "@scholonix/mobile-shared";
import { TeacherNoticeBoardView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

export default function TeacherNoticeBoardScreen() {
  const { mode } = useAppTheme();
  const queryClient = useQueryClient();
  const token = useDriverStore((s) => s.token);
  const getClient = useDriverStore((s) => s.getClient);

  const [filters, setFilters] = useState<{
    tab: NoticeBoardTabKey;
    academicYear: string;
    className: string;
    sectionName: string;
    category: string;
    status: string;
    priority: string;
    search: string;
  }>({
    tab: "all",
    academicYear: "2026-2027",
    className: "ALL",
    sectionName: "ALL",
    category: "ALL",
    status: "ALL",
    priority: "ALL",
    search: "",
  });

  const boardQuery = useQuery({
    queryKey: ["teacher-notice-board", token, filters],
    enabled: Boolean(token),
    queryFn: () => getClient().getNoticeBoard(filters),
    staleTime: 20_000,
  });

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["teacher-notice-board"] });
  }, [queryClient]);

  const handleOpenAssetUrl = useCallback(
    (url: string) => {
      const resolved = getClient().resolveNoticeBoardAssetUrl(url);
      void Linking.openURL(resolved).catch(() => undefined);
    },
    [getClient],
  );

  const handleShareLink = useCallback((title: string, refCode: string) => {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      const text = `${title} (${refCode}) — ScholoNix Notice Board`;
      void navigator.clipboard.writeText(text).catch(() => undefined);
    }
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <TeacherNoticeBoardView
        mode={mode}
        workspace={boardQuery.data ?? null}
        loading={boardQuery.isLoading}
        errorText={boardQuery.error instanceof Error ? boardQuery.error.message : null}
        filters={filters}
        onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        onRefresh={() => void refresh()}
        onMarkRead={async (noticeId) => {
          await getClient().mutateNoticeBoard({ action: "MARK_READ", noticeId });
          await refresh();
        }}
        onMarkUnread={async (noticeId) => {
          await getClient().mutateNoticeBoard({ action: "MARK_UNREAD", noticeId });
          await refresh();
        }}
        onAcknowledge={async (noticeId) => {
          await getClient().mutateNoticeBoard({ action: "ACKNOWLEDGE", noticeId });
          await refresh();
        }}
        onToggleImportant={async (noticeId, important) => {
          await getClient().mutateNoticeBoard({
            action: "TOGGLE_IMPORTANT",
            noticeId,
            important,
          });
          await refresh();
        }}
        onToggleArchive={async (noticeId, archived) => {
          await getClient().mutateNoticeBoard({
            action: "TOGGLE_ARCHIVE",
            noticeId,
            archived,
          });
          await refresh();
        }}
        onOpenAssetUrl={handleOpenAssetUrl}
        onShareLink={handleShareLink}
        resolveAssetUrl={(url) => getClient().resolveNoticeBoardAssetUrl(url)}
      />
    </View>
  );
}
