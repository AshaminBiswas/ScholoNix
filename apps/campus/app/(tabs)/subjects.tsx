import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BookOpen, Clock, GraduationCap, User } from "lucide-react-native";
import {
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
  ScreenScaffold,
  StatusBadge,
  TopHeaderBar,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

interface DerivedSubjectRow {
  key: string;
  name: string;
  teacherName: string | null;
  periodsCount: number;
  homeworkCount: number;
}

export default function SubjectsScreen() {
  const { t } = useTranslation();
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const query = useQuery({
    queryKey: ["campus-subjects", activeRole, selectedChildId],
    enabled: Boolean(activeRole),
    queryFn: async () => {
      const client = getClient();
      if (activeRole === "TEACHER") {
        return { role: "TEACHER" as const, data: await client.getTeacherPortal() };
      }
      if (activeRole === "PARENT") {
        return {
          role: "PARENT" as const,
          data: await client.getParentPortal(selectedChildId ?? undefined),
        };
      }
      return { role: "STUDENT" as const, data: await client.getStudentPortal() };
    },
  });

  const subtitle =
    query.data?.role === "PARENT" && query.data.data.selectedChild
      ? `${query.data.data.selectedChild.studentName} · ${query.data.data.selectedChild.currentGrade}`
      : activeRole ?? undefined;

  return (
    <ScreenScaffold>
      <TopHeaderBar title={t("tabs.subjects")} subtitle={subtitle} />
      <OfflineBanner />

      {query.isLoading ? <LoadingSkeleton /> : null}
      {query.isError ? (
        <ErrorBanner
          message={query.error instanceof Error ? query.error.message : t("common.retry")}
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {query.data?.role === "TEACHER" ? (
        <TeacherSubjectsSection data={query.data.data} />
      ) : null}

      {query.data && query.data.role !== "TEACHER" ? (
        <LearnerSubjectsSection data={query.data.data} role={query.data.role} />
      ) : null}
    </ScreenScaffold>
  );
}

function LearnerSubjectsSection({
  data,
  role,
}: {
  data: ParentPortalPayload | StudentPortalPayload;
  role: "PARENT" | "STUDENT";
}) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  const subjects = useMemo<DerivedSubjectRow[]>(() => {
    const byName = new Map<string, DerivedSubjectRow>();

    const upsert = (
      rawName: string | null | undefined,
      teacher?: string | null,
      addPeriod = 0,
      addHomework = 0,
    ) => {
      const cleaned = rawName?.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      const existing = byName.get(key);
      if (existing) {
        if (!existing.teacherName && teacher?.trim()) {
          existing.teacherName = teacher.trim();
        }
        existing.periodsCount += addPeriod;
        existing.homeworkCount += addHomework;
      } else {
        byName.set(key, {
          key,
          name: cleaned,
          teacherName: teacher?.trim() || null,
          periodsCount: addPeriod,
          homeworkCount: addHomework,
        });
      }
    };

    if (role === "STUDENT") {
      const sData = data as StudentPortalPayload;
      for (const s of sData.subjects ?? []) {
        upsert(s.name, s.teacherName);
      }
    } else {
      const pData = data as ParentPortalPayload;
      for (const tr of pData.teachers ?? []) {
        upsert(tr.subjectName ?? tr.subject, tr.fullName ?? tr.name);
      }
      for (const sr of pData.studyResources ?? []) {
        upsert(sr.subject, null);
      }
    }

    const slots = data.timetableSlots ?? data.timetable ?? [];
    for (const slot of slots) {
      upsert(slot.subjectName, slot.teacherName, 1, 0);
    }

    for (const hw of data.homework ?? []) {
      upsert(hw.subject, null, 0, 1);
    }

    for (const ex of data.examResults ?? []) {
      upsert(ex.subject, null, 0, 0);
    }

    return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [data, role]);

  return (
    <View style={styles.stack}>
      <AppCard>
        <View style={styles.titleIconRow}>
          <BookOpen size={17} color={colors.brandAccent} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("tabs.subjects")} ({subjects.length})
          </Text>
        </View>

        {subjects.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t("common.noData")}</Text>
        ) : (
          subjects.map((sub) => (
            <View
              key={sub.key}
              style={[
                styles.itemBox,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={styles.itemHeader}>
                <View style={styles.textCol}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                    {sub.name}
                  </Text>
                  {sub.teacherName ? (
                    <View style={styles.metaRow}>
                      <User size={13} color={colors.textMuted} />
                      <Text style={[styles.muted, { color: colors.textMuted }]} numberOfLines={1}>
                        {sub.teacherName}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.badgeCol}>
                  {sub.periodsCount > 0 ? (
                    <StatusBadge label={`${sub.periodsCount}x`} tone="brand" />
                  ) : null}
                  {sub.homeworkCount > 0 ? (
                    <StatusBadge
                      label={`${sub.homeworkCount} ${t("dashboard.homeworkTile")}`}
                      tone="info"
                    />
                  ) : null}
                </View>
              </View>
            </View>
          ))
        )}
      </AppCard>
    </View>
  );
}

function TeacherSubjectsSection({ data }: { data: TeacherPortalPayload }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const assignments = data.classAssignments ?? [];

  return (
    <View style={styles.stack}>
      <AppCard>
        <View style={styles.titleIconRow}>
          <GraduationCap size={17} color={colors.brandAccent} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("tabs.subjects")} ({assignments.length})
          </Text>
        </View>

        {assignments.length === 0 ? (
          <Text style={[styles.muted, { color: colors.textMuted }]}>{t("common.noData")}</Text>
        ) : (
          assignments.map((ca) => (
            <View
              key={ca.id}
              style={[
                styles.itemBox,
                { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
              ]}
            >
              <View style={styles.itemHeader}>
                <View style={styles.textCol}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                    {ca.subjectName}
                  </Text>
                  <View style={styles.metaRow}>
                    <Clock size={13} color={colors.textMuted} />
                    <Text style={[styles.muted, { color: colors.textMuted }]} numberOfLines={1}>
                      {ca.className} • {ca.sectionName}
                    </Text>
                  </View>
                </View>
                {ca.isClassTeacher ? <StatusBadge label="Class Teacher" tone="brand" /> : null}
              </View>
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
    borderWidth: 1,
    borderRadius: RADII.input,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  textCol: { flex: 1, minWidth: 0, gap: 3 },
  badgeCol: { flexDirection: "row", alignItems: "center", gap: SPACING.xs, flexShrink: 0 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  muted: { fontSize: TYPOGRAPHY.captionSize },
});
