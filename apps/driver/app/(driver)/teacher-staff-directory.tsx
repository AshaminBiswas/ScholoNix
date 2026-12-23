import React, { useCallback, useState } from "react";
import { useRouter, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { resolveActiveStaffAppMode } from "@scholonix/mobile-shared";
import {
  TeacherStaffDirectoryView,
  type TeacherStaffDirectoryFilters,
} from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

const INITIAL_FILTERS: TeacherStaffDirectoryFilters = {
  search: "",
  category: "all",
  department: "all",
  designation: "all",
  empStatus: "all",
  empType: "all",
  gender: "all",
  sort: "name-asc",
  page: 1,
};

export default function TeacherStaffDirectoryScreen() {
  const { mode } = useAppTheme();
  const router = useRouter();
  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [filters, setFilters] = useState<TeacherStaffDirectoryFilters>(INITIAL_FILTERS);

  const query = useQuery({
    queryKey: ["teacher-staff-directory", token, filters],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () =>
      getClient().getStaffDirectoryWorkspace({
        search: filters.search,
        category: filters.category,
        department: filters.department,
        designation: filters.designation,
        empStatus: filters.empStatus,
        empType: filters.empType,
        gender: filters.gender,
        sort: filters.sort,
        page: filters.page,
        pageSize: 5,
      }),
  });

  const handleChangeFilters = useCallback((patch: Partial<TeacherStaffDirectoryFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  if (staffMode !== "TEACHER") return null;

  return (
    <TeacherStaffDirectoryView
      mode={mode}
      workspace={query.data ?? null}
      loading={query.isLoading}
      refreshing={query.isRefetching}
      errorMessage={query.error instanceof Error ? query.error.message : null}
      filters={filters}
      onChangeFilters={handleChangeFilters}
      onResetFilters={handleResetFilters}
      onRefresh={() => void query.refetch()}
      onMessageStaff={() => router.push("/(driver)/teacher-messages" as Href)}
      resolveAssetUrl={(url) => getClient().resolveStaffDirectoryAssetUrl(url)}
    />
  );
}
