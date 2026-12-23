import React, { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { resolveActiveStaffAppMode } from "@scholonix/mobile-shared";
import {
  TeacherDocumentsView,
  type TeacherDocumentsFilters,
} from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

const INITIAL_FILTERS: TeacherDocumentsFilters = {
  tab: "all",
  search: "",
  folderId: "",
  fileType: "all",
  access: "all",
  page: 1,
};

export default function TeacherDocumentsScreen() {
  const { mode } = useAppTheme();
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [filters, setFilters] = useState<TeacherDocumentsFilters>(INITIAL_FILTERS);

  const query = useQuery({
    queryKey: ["teacher-documents-portal", token, filters],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getDocumentsPortalWorkspace({
        tab: filters.tab,
        search: filters.search,
        folderId: filters.folderId || undefined,
        fileType: filters.fileType,
        access: filters.access,
        page: filters.page,
        pageSize: 20,
      }),
  });

  const handleChangeFilters = useCallback((patch: Partial<TeacherDocumentsFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  if (staffMode !== "TEACHER") return null;

  return (
    <TeacherDocumentsView
      mode={mode}
      workspace={query.data ?? null}
      loading={query.isLoading}
      refreshing={query.isRefetching}
      errorMessage={query.error instanceof Error ? query.error.message : null}
      filters={filters}
      onChangeFilters={handleChangeFilters}
      onRefresh={() => void query.refetch()}
      resolveAssetUrl={(url) => getClient().resolveDocumentsPortalAssetUrl(url)}
    />
  );
}
