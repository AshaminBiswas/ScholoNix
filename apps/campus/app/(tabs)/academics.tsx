import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CheckCircle2, ClipboardCheck } from "lucide-react-native";
import {
  MobileApiError,
  RADII,
  SPACING,
  TYPOGRAPHY,
  type StudentLeaveApplicationItem,
  type StudentLeaveStatus,
  type TeacherPortalPayload,
} from "@scholonix/mobile-shared";
import {
  AcademicsView,
  type AcademicsSectionKey,
  type SubmitLeaveFormPayload,
} from "@scholonix/mobile-ui";
import { AppCard, PrimaryButton } from "../../src/components/ui";
import { invalidateCampusPortalQueries, useCampusPortalQuery } from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { campusOfflineQueue, useCampusSessionStore } from "../../src/stores/session-store";

type AttendanceStatusOption = "PRESENT" | "ABSENT" | "LATE" | "LEAVE";
const ATTENDANCE_OPTIONS: readonly AttendanceStatusOption[] = [
  "PRESENT",
  "ABSENT",
  "LATE",
  "LEAVE",
];

function computeDaysInclusive(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00Z`).getTime();
  const e = new Date(`${endIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
}

function normalizeLeaveStatus(raw: string): StudentLeaveStatus {
  const upper = raw.trim().toUpperCase();
  if (upper === "APPROVED") return "APPROVED";
  if (upper === "REJECTED") return "REJECTED";
  if (upper === "CANCELLED" || upper === "CANCELED") return "CANCELLED";
  return "PENDING";
}

export default function AcademicsScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const params = useLocalSearchParams<{ section?: string }>();
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const queryClient = useQueryClient();

  const user = useCampusSessionStore((s) => s.user);
  const locale = useCampusSessionStore((s) => s.locale);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const portalQuery = useCampusPortalQuery();
  const res = portalQuery.data;

  const isParent = res?.role === "PARENT";
  const selectedChild =
    res?.role === "PARENT"
      ? res.payload.selectedChild
      : res?.role === "STUDENT"
        ? res.payload.student
        : null;

  const childrenList = useMemo(
    () =>
      res?.role === "PARENT"
        ? res.payload.children.map((w) => ({
            studentId: w.studentId,
            studentName: w.studentName,
            grade: w.grade,
            section: w.section,
          }))
        : [],
    [res],
  );

  const guardianName = useMemo(() => {
    if (res?.role === "PARENT" && res.payload.guardian?.fullName) {
      return res.payload.guardian.fullName;
    }
    if (res?.role === "TEACHER" && res.payload.teacher?.fullName) {
      return res.payload.teacher.fullName;
    }
    if (res?.role === "STUDENT" && res.payload.student?.studentName) {
      return res.payload.student.studentName;
    }
    return user?.name || t("dashboard.campusUserFallback");
  }, [res, t, user?.name]);

  const roleLabel =
    activeRole === "STUDENT"
      ? t("common.student")
      : activeRole === "TEACHER"
        ? t("common.teacher")
        : t("dashboard.parentRole");

  const timetableSlots = useMemo(() => {
    if (!res) return [];
    if (res.role === "TEACHER") return res.payload.timetable ?? [];
    return res.payload.timetableSlots ?? res.payload.timetable ?? [];
  }, [res]);

  const upcomingEvents = useMemo(() => {
    if (!res) return [];
    if (res.role === "TEACHER") return res.payload.events ?? [];
    return res.payload.events ?? res.payload.upcomingEvents ?? [];
  }, [res]);

  const subjectTopicsMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (!res || res.role === "TEACHER") return map;
    for (const hw of res.payload.homework ?? []) {
      const key = (hw.subject || "").trim().toLowerCase();
      if (key && hw.title && !map[key]) {
        map[key] = hw.title;
      }
    }
    for (const sr of res.payload.studyResources ?? []) {
      const key = (sr.subjectName || sr.subject || "").trim().toLowerCase();
      if (key && sr.title && !map[key]) {
        map[key] = sr.title;
      }
    }
    return map;
  }, [res]);

  const leaveRequests = useMemo<StudentLeaveApplicationItem[]>(() => {
    if (!res) return [];
    if (res.role === "TEACHER") {
      return (res.payload.leaveRequests ?? []).map((item) => {
        const sDate = item.fromDate ?? item.startDate ?? "";
        const eDate = item.toDate ?? item.endDate ?? "";
        return {
          id: item.id,
          applicationCode: `LV-${item.id.slice(-6).toUpperCase()}`,
          schoolId: user?.schoolId ?? "",
          studentId: res.payload.teacher?.id ?? "",
          studentName: res.payload.teacher?.fullName ?? guardianName,
          className: res.payload.teacher?.department ?? "Faculty",
          sectionName: res.payload.teacher?.designation ?? "",
          requesterUserId: user?.id ?? "",
          requesterRole: "TEACHER",
          requesterName: guardianName,
          leaveType: item.leaveType,
          startDate: sDate,
          endDate: eDate,
          daysCount: item.daysCount ?? computeDaysInclusive(sDate, eDate),
          reason: item.reason,
          attachmentName: null,
          status: normalizeLeaveStatus(item.status),
          reviewerName: item.reviewerName ?? null,
          reviewerNote: item.reviewerNote ?? null,
          reviewedAt: null,
          createdAt: item.createdAt,
          updatedAt: item.createdAt,
        };
      });
    }
    return res.payload.leaveRequests ?? [];
  }, [guardianName, res, user?.id, user?.schoolId]);

  const submitLeaveMutation = useMutation({
    mutationFn: async (payload: SubmitLeaveFormPayload) => {
      if (res?.role === "TEACHER") {
        await getClient().postPortalAction("teacher", {
          action: "SUBMIT_LEAVE_REQUEST",
          teacherId: res.payload.teacher?.id,
          leaveType: payload.leaveType,
          fromDate: payload.startDate,
          toDate: payload.endDate,
          reason: payload.reason,
        });
      } else {
        const targetStudentId =
          res?.role === "PARENT"
            ? res.payload.selectedChild?.id ?? selectedChildId ?? undefined
            : res?.role === "STUDENT"
              ? res.payload.student?.id ?? undefined
              : undefined;
        await getClient().createLeaveRequest({
          studentId: targetStudentId ?? null,
          leaveType: payload.leaveType,
          fromDate: payload.startDate,
          toDate: payload.endDate,
          reason: payload.reason,
          attachmentName: payload.attachmentName ?? null,
          attachmentMimeType: payload.attachmentMimeType ?? null,
          attachmentSizeBytes: payload.attachmentSizeBytes ?? null,
          attachmentDataUrl: payload.attachmentDataUrl ?? null,
        });
      }
      await invalidateCampusPortalQueries(queryClient);
    },
  });

  const [cancellingLeaveId, setCancellingLeaveId] = useState<string | null>(null);
  const cancelLeaveMutation = useMutation({
    mutationFn: async (requestId: string) => {
      if (res?.role === "TEACHER") return;
      setCancellingLeaveId(requestId);
      try {
        const portal = res?.role === "STUDENT" ? "student" : "parent";
        await getClient().cancelStudentLeaveRequest(portal, requestId);
        await invalidateCampusPortalQueries(queryClient);
      } finally {
        setCancellingLeaveId(null);
      }
    },
  });

  const initialSection: AcademicsSectionKey =
    params.section === "routine"
      ? "routine"
      : params.section === "leave"
        ? "leave"
        : "hub";

  return (
    <AcademicsView
      mode={mode}
      locale={locale}
      role={
        res?.role === "TEACHER"
          ? "TEACHER"
          : res?.role === "STUDENT"
            ? "STUDENT"
            : "PARENT"
      }
      guardianName={guardianName}
      roleLabel={roleLabel}
      selectedChild={selectedChild}
      childrenList={childrenList}
      selectedChildId={selectedChildId}
      timetableSlots={timetableSlots}
      subjectTopicsMap={subjectTopicsMap}
      upcomingEvents={upcomingEvents}
      leaveRequests={leaveRequests}
      teacherSlotExtra={
        res?.role === "TEACHER" ? (
          <TeacherAcademicsSection data={res.payload} />
        ) : undefined
      }
      loading={portalQuery.isLoading && !portalQuery.data}
      refreshing={portalQuery.isRefetching}
      submittingLeave={submitLeaveMutation.isPending}
      cancellingLeaveId={cancellingLeaveId}
      errorMessage={
        portalQuery.isError && !portalQuery.data
          ? portalQuery.error instanceof Error
            ? portalQuery.error.message
            : t("common.retry")
          : null
      }
      initialSection={initialSection}
      onRefresh={() => void portalQuery.refetch()}
      onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
      onSubmitLeave={(payload) => submitLeaveMutation.mutateAsync(payload)}
      onCancelLeave={
        res?.role !== "TEACHER"
          ? (requestId) => cancelLeaveMutation.mutateAsync(requestId)
          : undefined
      }
      onOpenStudyMaterial={(subjectName) =>
        router.push({
          pathname: "/(tabs)/resources",
          params: { subject: subjectName },
        })
      }
      onOpenHomework={(subjectName) =>
        router.push({
          pathname: "/(tabs)/homework",
          params: { subject: subjectName },
        })
      }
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

function TeacherAcademicsSection({ data }: { data: TeacherPortalPayload }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();
  const getClient = useCampusSessionStore((s) => s.getClient);
  const isOnline = useCampusSessionStore((s) => s.isOnline);
  const refreshPendingCount = useCampusSessionStore((s) => s.refreshPendingCount);

  const classOptions = useMemo(() => {
    const map = new Map<string, { key: string; className: string; sectionName: string }>();
    for (const ca of data.classAssignments) {
      const sec = ca.sectionName || "A";
      const key = `${ca.className}::${sec}`;
      if (!map.has(key)) map.set(key, { key, className: ca.className, sectionName: sec });
    }
    return Array.from(map.values());
  }, [data.classAssignments]);

  const [selectedClassKey, setSelectedClassKey] = useState(classOptions[0]?.key ?? "");
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatusOption>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [reviewingLeaveId, setReviewingLeaveId] = useState<string | null>(null);
  const [leaveFeedback, setLeaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const studentLeaveRequests = data.studentLeaveRequests ?? [];

  const handleReviewClassStudentLeave = async (
    requestId: string,
    status: "APPROVED" | "REJECTED",
  ) => {
    setReviewingLeaveId(requestId);
    setLeaveFeedback(null);
    try {
      await getClient().postPortalAction("teacher", {
        action: "REVIEW_STUDENT_LEAVE_REQUEST",
        requestId,
        status,
      });
      await invalidateCampusPortalQueries(queryClient);
      setLeaveFeedback({
        ok: true,
        text: `Student leave marked ${status.toLowerCase()}.`,
      });
    } catch (err) {
      setLeaveFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to review leave request.",
      });
    } finally {
      setReviewingLeaveId(null);
    }
  };

  const activeClass = classOptions.find((c) => c.key === selectedClassKey) ?? classOptions[0];
  const roster = useMemo(() => {
    const src = data.rosterStudents ?? [];
    if (!activeClass) return src;
    return src.filter(
      (s) =>
        s.className.toLowerCase() === activeClass.className.toLowerCase() &&
        (s.sectionName || "A").toLowerCase() === activeClass.sectionName.toLowerCase(),
    );
  }, [activeClass, data.rosterStudents]);

  const attendanceDate = data.attendanceDate ?? new Date().toISOString().slice(0, 10);

  const saveAttendance = async () => {
    if (!activeClass || roster.length === 0) return;
    setSaving(true);
    setFeedback(null);

    const payload = {
      action: "MARK_CLASS_ATTENDANCE",
      attendanceDate,
      className: activeClass.className,
      sectionName: activeClass.sectionName,
      entries: roster.map((stu) => ({
        studentId: stu.studentId,
        status: statuses[stu.studentId] ?? "PRESENT",
      })),
    };

    try {
      if (!isOnline) {
        await campusOfflineQueue.enqueue("MARK_CLASS_ATTENDANCE", {
          portal: "teacher",
          body: payload,
        });
        await refreshPendingCount();
        setFeedback({ ok: true, text: t("campus.queuedAttendance") });
        return;
      }

      await getClient().postPortalAction("teacher", payload);
      await invalidateCampusPortalQueries(queryClient);
      setFeedback({
        ok: true,
        text: `${activeClass.className}-${activeClass.sectionName} (${roster.length})`,
      });
    } catch (err) {
      if (!(err instanceof MobileApiError)) {
        await campusOfflineQueue.enqueue("MARK_CLASS_ATTENDANCE", {
          portal: "teacher",
          body: payload,
        });
        await refreshPendingCount();
        setFeedback({ ok: true, text: t("campus.queuedAttendance") });
      } else {
        setFeedback({ ok: false, text: err.message });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.stack}>
      <AppCard>
        <View style={styles.titleIconRow}>
          <ClipboardCheck size={17} color={colors.successText} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("campus.markAttendance")} · {attendanceDate}
          </Text>
        </View>

        <View style={styles.chipRow}>
          {classOptions.map((c) => {
            const active = c.key === activeClass?.key;
            return (
              <Pressable
                key={c.key}
                onPress={() => setSelectedClassKey(c.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                    borderColor: active ? colors.brandPrimary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.brandOnPrimary : colors.textPrimary },
                  ]}
                >
                  {c.className} - {c.sectionName}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {roster.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t("common.noData")}</Text>
        ) : (
          roster.map((stu) => {
            const current = statuses[stu.studentId] ?? "PRESENT";
            return (
              <View
                key={stu.studentId}
                style={[
                  styles.itemBox,
                  { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                  {stu.studentName}
                </Text>
                <Text style={[styles.muted, { color: colors.textMuted }]}>
                  {stu.admissionNumber}
                </Text>
                <View style={styles.chipRow}>
                  {ATTENDANCE_OPTIONS.map((opt) => {
                    const active = current === opt;
                    return (
                      <Pressable
                        key={opt}
                        onPress={() =>
                          setStatuses((prev) => ({ ...prev, [stu.studentId]: opt }))
                        }
                        style={[
                          styles.statusBtn,
                          {
                            backgroundColor: active ? colors.brandPrimary : colors.surface,
                            borderColor: active ? colors.brandPrimary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBtnText,
                            { color: active ? colors.brandOnPrimary : colors.textSecondary },
                          ]}
                        >
                          {opt}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })
        )}

        {feedback ? (
          <View
            style={[
              styles.feedbackBox,
              { backgroundColor: feedback.ok ? colors.successBg : colors.dangerBg },
            ]}
          >
            <CheckCircle2
              size={15}
              color={feedback.ok ? colors.successText : colors.dangerText}
            />
            <Text
              style={{
                flex: 1,
                fontSize: TYPOGRAPHY.captionSize,
                fontWeight: "600",
                color: feedback.ok ? colors.successText : colors.dangerText,
              }}
            >
              {feedback.text}
            </Text>
          </View>
        ) : null}

        <PrimaryButton
          label={t("campus.saveAttendance")}
          onPress={() => void saveAttendance()}
          loading={saving}
          disabled={roster.length === 0}
        />
      </AppCard>

      <AppCard>
        <View style={styles.titleIconRow}>
          <ClipboardCheck size={17} color={colors.brandPrimary} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Class Student Leaves ({studentLeaveRequests.filter((l) => l.status === "PENDING").length} Pending)
          </Text>
        </View>

        {leaveFeedback ? (
          <View
            style={[
              styles.feedbackBox,
              { backgroundColor: leaveFeedback.ok ? colors.successBg : colors.dangerBg },
            ]}
          >
            <Text
              style={{
                flex: 1,
                fontSize: TYPOGRAPHY.captionSize,
                fontWeight: "600",
                color: leaveFeedback.ok ? colors.successText : colors.dangerText,
              }}
            >
              {leaveFeedback.text}
            </Text>
          </View>
        ) : null}

        {studentLeaveRequests.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            No leave requests from your Class Teacher section yet.
          </Text>
        ) : (
          studentLeaveRequests.map((req) => (
            <View
              key={req.id}
              style={[
                styles.itemBox,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                {req.studentName} · {req.className}-{req.sectionName} ({req.applicationCode})
              </Text>
              <Text style={[styles.muted, { color: colors.textMuted }]}>
                {req.leaveType} · {req.startDate}
                {req.endDate !== req.startDate ? ` → ${req.endDate}` : ""} ({req.daysCount}d) · {req.status}
              </Text>
              <Text style={[styles.muted, { color: colors.textSecondary }]}>
                {req.reason}
              </Text>
              {req.status === "PENDING" ? (
                <View style={styles.chipRow}>
                  <Pressable
                    disabled={reviewingLeaveId === req.id}
                    onPress={() => void handleReviewClassStudentLeave(req.id, "APPROVED")}
                    style={[
                      styles.statusBtn,
                      { backgroundColor: colors.successBg, borderColor: colors.successText },
                    ]}
                  >
                    <Text style={[styles.statusBtnText, { color: colors.successText }]}>
                      Approve
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={reviewingLeaveId === req.id}
                    onPress={() => void handleReviewClassStudentLeave(req.id, "REJECTED")}
                    style={[
                      styles.statusBtn,
                      { backgroundColor: colors.dangerBg, borderColor: colors.dangerText },
                    ]}
                  >
                    <Text style={[styles.statusBtnText, { color: colors.dangerText }]}>
                      Reject
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))
        )}
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  titleIconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  itemBox: {
    borderRadius: RADII.input,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  muted: { fontSize: TYPOGRAPHY.captionSize },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  chip: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
  },
  chipText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  statusBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusBtnText: { fontSize: 11, fontWeight: "700" },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    borderRadius: RADII.input,
    padding: SPACING.md,
  },
});
