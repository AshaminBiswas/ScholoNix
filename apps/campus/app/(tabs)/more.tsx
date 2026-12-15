import React from "react";
import { useIsFocused, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ProfileView } from "@scholonix/mobile-ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusProfileScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const queryClient = useQueryClient();
  const { mode } = useAppTheme();

  const user = useCampusSessionStore((s) => s.user);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const themePreference = useCampusSessionStore((s) => s.themePreference);
  const setThemePreference = useCampusSessionStore((s) => s.setThemePreference);
  const signOut = useCampusSessionStore((s) => s.signOut);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const portalQuery = useQuery({
    queryKey: ["campus-profile-portal", activeRole, selectedChildId],
    enabled: Boolean(activeRole),
    queryFn: async () => {
      const client = getClient();
      if (activeRole === "TEACHER") {
        return { role: "TEACHER" as const, data: await client.getTeacherPortal() };
      }
      if (activeRole === "STUDENT") {
        return { role: "STUDENT" as const, data: await client.getStudentPortal() };
      }
      return {
        role: "PARENT" as const,
        data: await client.getParentPortal(selectedChildId ?? undefined),
      };
    },
  });

  const prefsQuery = useQuery({
    queryKey: ["campus-preferences"],
    enabled: Boolean(user),
    queryFn: () => getClient().getPreferences(),
  });

  const leaveQuery = useQuery({
    queryKey: ["campus-leave"],
    enabled: Boolean(user) && activeRole !== "TEACHER",
    queryFn: () => getClient().getLeaveRequests(),
  });

  const supportQuery = useQuery({
    queryKey: ["campus-support"],
    enabled: Boolean(user),
    queryFn: () => getClient().getSupportTickets(),
  });

  const saveProfileMutation = useMutation({
    mutationFn: (input: {
      email?: string;
      phone?: string;
      secondaryGuardian?: string;
      address?: string;
    }) =>
      getClient().updatePreferences({
        action: "UPDATE_PROFILE",
        ...input,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["campus-preferences"] }),
        queryClient.invalidateQueries({ queryKey: ["campus-profile-portal"] }),
        queryClient.invalidateQueries({ queryKey: ["campus-home"] }),
      ]);
    },
  });

  const toggleAlertsMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      getClient().updatePreferences({
        action: "UPDATE_NOTIFICATIONS",
        pushChannel: enabled,
        attendanceAlerts: enabled,
        feeAlerts: enabled,
        academicUpdates: enabled,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campus-preferences"] });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      getClient().updatePreferences({
        action: "CHANGE_PASSWORD",
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
      }),
  });

  const leaveMutation = useMutation({
    mutationFn: (input: { fromDate: string; toDate: string; reason: string }) =>
      getClient().createLeaveRequest({
        studentId: selectedChildId ?? undefined,
        fromDate: input.fromDate,
        toDate: input.toDate,
        reason: input.reason,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campus-leave"] });
    },
  });

  const ticketMutation = useMutation({
    mutationFn: (input: { subject: string; description: string }) =>
      getClient().postSupportAction({
        action: "CREATE_TICKET",
        category: "General",
        subject: input.subject,
        description: input.description,
        priority: "MEDIUM",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campus-support"] });
    },
  });

  if (!user) return null;

  const settings = prefsQuery.data?.settings ?? null;
  const overrides = settings?.profileOverrides;
  const portalRes = portalQuery.data;

  const parentData = portalRes?.role === "PARENT" ? portalRes.data : null;
  const studentData = portalRes?.role === "STUDENT" ? portalRes.data : null;
  const teacherData = portalRes?.role === "TEACHER" ? portalRes.data : null;

  const displayName =
    overrides?.displayName ||
    parentData?.guardian?.fullName ||
    studentData?.student?.studentName ||
    teacherData?.teacher?.fullName ||
    user.name;

  const identityId =
    user.loginId ||
    studentData?.student?.admissionNumber ||
    teacherData?.teacher?.employeeCode ||
    user.id.slice(0, 12).toUpperCase();

  const email =
    overrides?.email ||
    parentData?.guardian?.email ||
    studentData?.student?.email ||
    user.email ||
    "";

  const phone =
    overrides?.phone ||
    parentData?.guardian?.phone ||
    studentData?.student?.phone ||
    user.phone ||
    "";

  const effectiveRole = activeRole ?? "PARENT";

  return (
    <ProfileView
      mode={mode}
      themePreference={themePreference}
      activeRole={effectiveRole}
      displayName={displayName}
      identityId={identityId}
      email={email}
      phone={phone}
      secondaryGuardian={overrides?.secondaryGuardian ?? ""}
      address={overrides?.address ?? ""}
      childrenList={parentData?.children ?? []}
      selectedChild={parentData?.selectedChild ?? studentData?.student ?? null}
      teacherSummary={
        teacherData?.teacher
          ? {
              department: teacherData.teacher.department,
              designation: teacherData.teacher.designation,
              assignedClassesCount: teacherData.classAssignments.length,
            }
          : null
      }
      settings={settings}
      leaveRequests={leaveQuery.data?.requests ?? []}
      supportTickets={supportQuery.data?.tickets ?? []}
      refreshing={
        portalQuery.isRefetching ||
        prefsQuery.isRefetching ||
        supportQuery.isRefetching
      }
      onRefresh={() => {
        void portalQuery.refetch();
        void prefsQuery.refetch();
        void supportQuery.refetch();
        if (effectiveRole !== "TEACHER") {
          void leaveQuery.refetch();
        }
      }}
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(tabs)");
        }
      }}
      onSelectThemePreference={(pref) => void setThemePreference(pref)}
      onOpenChild={(studentId) => {
        setSelectedChildId(studentId);
        router.push("/(tabs)/attendance");
      }}
      onSaveProfile={(input) => saveProfileMutation.mutateAsync(input).then(() => {})}
      onToggleAlerts={(enabled) =>
        toggleAlertsMutation.mutateAsync(enabled).then(() => {})
      }
      onChangePassword={(input) =>
        changePasswordMutation.mutateAsync(input).then(() => {})
      }
      onCreateLeaveRequest={
        effectiveRole !== "TEACHER"
          ? (input) => leaveMutation.mutateAsync(input).then(() => {})
          : undefined
      }
      onCreateSupportTicket={(input) =>
        ticketMutation.mutateAsync(input).then(() => {})
      }
      onSignOut={() => signOut()}
      isFocused={isFocused}
    />
  );
}
