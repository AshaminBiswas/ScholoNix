import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Award, CheckCircle2, ClipboardCheck, Clock } from "lucide-react-native";
import {
  MobileApiError,
  RADII,
  SPACING,
  TYPOGRAPHY,
  type ParentPortalPayload,
  type StudentPortalPayload,
  type TeacherPortalPayload,
} from "@scholonix/mobile-shared";
import {
  AppCard,
  ErrorBanner,
  LoadingSkeleton,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StatusBadge,
  TopHeaderBar,
} from "../../src/components/ui";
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

export default function AcademicsScreen() {
  const { t } = useTranslation();
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());

  const query = useCampusPortalQuery();

  return (
    <ScreenScaffold>
      <TopHeaderBar title={t("tabs.academics")} subtitle={activeRole ?? undefined} />
      <OfflineBanner />

      {query.isLoading && !query.data ? <LoadingSkeleton /> : null}
      {query.isError && !query.data ? (
        <ErrorBanner
          message={query.error instanceof Error ? query.error.message : t("common.retry")}
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {query.data?.role === "TEACHER" ? (
        <TeacherAcademicsSection data={query.data.payload} />
      ) : null}

      {query.data && query.data.role !== "TEACHER" ? (
        <LearnerAcademicsSection
          data={query.data.payload}
          role={query.data.role}
          onRefresh={() => void query.refetch()}
        />
      ) : null}
    </ScreenScaffold>
  );
}

function LearnerAcademicsSection({
  data,
  role,
  onRefresh,
}: {
  data: StudentPortalPayload | ParentPortalPayload;
  role: "STUDENT" | "PARENT";
  onRefresh: () => void;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();
  const getClient = useCampusSessionStore((s) => s.getClient);

  const submitMutation = useMutation({
    mutationFn: (homeworkId: string) => getClient().submitHomework({ homeworkId }),
    onSuccess: async () => {
      await invalidateCampusPortalQueries(queryClient);
      onRefresh();
    },
  });

  const homework = data.homework ?? [];
  const results = data.examResults ?? [];
  const timetable = data.timetableSlots ?? data.timetable ?? [];

  return (
    <View style={styles.stack}>
      <AppCard>
        <View style={styles.itemHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("campus.homeworkTitle")} ({homework.length})
          </Text>
          <Pressable onPress={() => router.push("/(tabs)/homework")} hitSlop={8}>
            <Text style={[styles.gradeText, { color: colors.brandAccent }]}>
              {t("results.viewDetails")} →
            </Text>
          </Pressable>
        </View>
        {homework.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t("common.noData")}</Text>
        ) : (
          homework.slice(0, 8).map((hw) => {
            const isSubmitted = hw.status === "SUBMITTED";
            return (
              <View
                key={hw.id}
                style={[
                  styles.itemBox,
                  { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
                ]}
              >
                <View style={styles.itemHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                      {hw.title}
                    </Text>
                    <Text style={[styles.muted, { color: colors.textMuted }]}>
                      {hw.subject} · {hw.dueDate.slice(0, 10)}
                    </Text>
                  </View>
                  <StatusBadge
                    label={isSubmitted ? t("campus.submitted") : hw.status}
                    tone={isSubmitted ? "success" : "warning"}
                  />
                </View>

                {!isSubmitted && role === "STUDENT" ? (
                  <PrimaryButton
                    label={t("campus.submitHomework")}
                    onPress={() => submitMutation.mutate(hw.id)}
                    loading={submitMutation.isPending && submitMutation.variables === hw.id}
                    variant="secondary"
                  />
                ) : null}
              </View>
            );
          })
        )}
      </AppCard>

      <AppCard>
        <View style={styles.itemHeader}>
          <View style={styles.titleIconRow}>
            <Award size={17} color={colors.successText} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("campus.examResults")} ({results.length})
            </Text>
          </View>
          <Pressable onPress={() => router.push("/(tabs)/results")} hitSlop={8}>
            <Text style={[styles.gradeText, { color: colors.brandAccent }]}>
              {t("results.viewDetails")} →
            </Text>
          </Pressable>
        </View>
        {results.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t("common.noData")}</Text>
        ) : (
          results.slice(0, 8).map((res) => (
            <View
              key={res.id}
              style={[
                styles.itemBox,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={styles.itemHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                    {res.subject}
                  </Text>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>{res.term}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                    {res.marksObtained}/{res.maxMarks}
                  </Text>
                  <Text style={[styles.gradeText, { color: colors.successText }]}>
                    {res.grade}
                  </Text>
                </View>
              </View>
            </View>
          ))
        )}
      </AppCard>

      <AppCard>
        <View style={styles.titleIconRow}>
          <Clock size={17} color={colors.brandAccent} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("campus.timetable")} ({timetable.length})
          </Text>
        </View>
        {timetable.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t("common.noData")}</Text>
        ) : (
          timetable.slice(0, 10).map((slot) => (
            <View
              key={slot.id}
              style={[
                styles.itemBox,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={styles.itemHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                    {slot.subjectName}
                  </Text>
                  <Text style={[styles.muted, { color: colors.textMuted }]}>
                    {slot.dayOfWeek} · {slot.startTime}–{slot.endTime}
                    {slot.roomNumber ? ` · ${slot.roomNumber}` : ""}
                  </Text>
                </View>
                <StatusBadge label={`P${slot.periodNumber}`} tone="brand" />
              </View>
            </View>
          ))
        )}
      </AppCard>
    </View>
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
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  muted: { fontSize: TYPOGRAPHY.captionSize },
  gradeText: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "800" },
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
