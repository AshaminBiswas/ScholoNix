import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { AttendanceView } from "@scholonix/mobile-ui";
import { useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusAttendanceScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { mode } = useAppTheme();

  const locale = useCampusSessionStore((s) => s.locale);
  const school = useCampusSessionStore((s) => s.school);
  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);

  const portalQuery = useCampusPortalQuery();

  const res = portalQuery.data;
  const payload = res && res.role !== "TEACHER" ? res.payload : undefined;
  const isParent = res?.role === "PARENT";
  const selectedChild =
    res?.role === "PARENT"
      ? res.payload.selectedChild
      : res?.role === "STUDENT"
        ? res.payload.student
        : null;
  const childrenList = res?.role === "PARENT" ? res.payload.children : [];

  const summary = payload?.attendanceSummary ?? {
    attendancePct: 100,
    presentDays: 0,
    absentDays: 0,
    leaveDays: 0,
    totalDays: 0,
    recent: [],
    records: [],
    monthlyBreakdown: [],
  };

  return (
    <AttendanceView
      mode={mode}
      locale={locale}
      school={school}
      baseUrl={baseUrl}
      selectedChild={selectedChild}
      childrenList={childrenList}
      selectedChildId={selectedChildId}
      attendanceSummary={summary}
      loading={portalQuery.isLoading && !portalQuery.data}
      refreshing={portalQuery.isRefetching}
      errorMessage={
        portalQuery.isError && portalQuery.error instanceof Error
          ? portalQuery.error.message
          : portalQuery.isError
            ? t("common.retry")
            : null
      }
      onRefresh={() => void portalQuery.refetch()}
      onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(tabs)");
        }
      }}
      isFocused={isFocused}
    />
  );
}
