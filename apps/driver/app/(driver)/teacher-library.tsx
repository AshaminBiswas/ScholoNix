import React, { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { resolveActiveStaffAppMode } from "@scholonix/mobile-shared";
import {
  TeacherLibraryView,
  type TeacherLibraryFilters,
} from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

const INITIAL_FILTERS: TeacherLibraryFilters = {
  view: "home",
  search: "",
  category: "All Books",
  availability: "all",
  language: "all",
  bookType: "all",
  year: "all",
  sort: "recent",
  loanTab: "all",
  loanSearch: "",
  loanSort: "recent",
  requestStatus: "all",
  fineTab: "all",
  fineCategory: "all",
  fineSort: "recent",
  fineSearch: "",
  page: 1,
};

export default function TeacherLibraryScreen() {
  const { mode } = useAppTheme();
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [filters, setFilters] = useState<TeacherLibraryFilters>(INITIAL_FILTERS);

  const query = useQuery({
    queryKey: ["teacher-library-portal", token, filters],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getLibraryPortalWorkspace({
        view: filters.view,
        search: filters.search,
        category: filters.category,
        availability: filters.availability,
        language: filters.language,
        bookType: filters.bookType,
        year: filters.year,
        sort: filters.sort,
        loanTab: filters.loanTab,
        loanSearch: filters.loanSearch,
        loanSort: filters.loanSort,
        requestStatus: filters.requestStatus,
        fineTab: filters.fineTab,
        fineCategory: filters.fineCategory,
        fineSort: filters.fineSort,
        fineSearch: filters.fineSearch,
        page: filters.page,
        pageSize: 10,
      }),
  });

  const handleChangeFilters = useCallback((patch: Partial<TeacherLibraryFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetBookFilters = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      search: "",
      category: "All Books",
      availability: "all",
      language: "all",
      bookType: "all",
      year: "all",
      page: 1,
    }));
  }, []);

  if (staffMode !== "TEACHER") return null;

  return (
    <TeacherLibraryView
      mode={mode}
      workspace={query.data ?? null}
      loading={query.isLoading}
      refreshing={query.isRefetching}
      errorMessage={query.error instanceof Error ? query.error.message : null}
      filters={filters}
      onChangeFilters={handleChangeFilters}
      onResetBookFilters={handleResetBookFilters}
      onRefresh={() => void query.refetch()}
      resolveAssetUrl={(url) => getClient().resolveLibraryAssetUrl(url)}
    />
  );
}
