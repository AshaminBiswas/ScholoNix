import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Award } from "lucide-react-native";
import {
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  TYPOGRAPHY,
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
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

interface DraftMarkState {
  marksText: string;
  isAbsent: boolean;
}

export default function TeacherMarksScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [selectedPaperId, setSelectedPaperId] = useState<string>("");
  const [draftMarks, setDraftMarks] = useState<Record<string, DraftMarkState>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
  });

  const portal = portalQuery.data;
  const papers = portal?.assignedExamPapers ?? [];
  const roster = portal?.rosterStudents ?? [];
  const existingMarks = portal?.examMarks ?? [];

  useEffect(() => {
    if (!selectedPaperId && papers.length > 0) {
      setSelectedPaperId(papers[0]!.paperId);
    }
  }, [papers, selectedPaperId]);

  const activePaper = papers.find((p) => p.paperId === selectedPaperId) ?? papers[0] ?? null;

  const paperStudents = useMemo(() => {
    if (!activePaper) return [];
    return roster.filter(
      (s) => s.className === activePaper.className && s.sectionName === activePaper.sectionName,
    );
  }, [activePaper, roster]);

  useEffect(() => {
    if (!activePaper) return;
    const next: Record<string, DraftMarkState> = {};
    for (const stu of paperStudents) {
      const saved = existingMarks.find(
        (m) => m.paperId === activePaper.paperId && m.studentId === stu.studentId,
      );
      next[stu.studentId] = {
        marksText:
          saved?.marksObtained !== null && saved?.marksObtained !== undefined
            ? String(saved.marksObtained)
            : "",
        isAbsent: Boolean(saved?.isAbsent),
      };
    }
    setDraftMarks(next);
  }, [activePaper, existingMarks, paperStudents]);

  const handleSaveMarks = async () => {
    if (!activePaper || paperStudents.length === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const entries = paperStudents.map((stu) => {
        const draft = draftMarks[stu.studentId] ?? { marksText: "", isAbsent: false };
        const parsedNum =
          draft.isAbsent || !draft.marksText.trim() ? null : Number(draft.marksText);
        return {
          studentId: stu.studentId,
          marksObtained:
            draft.isAbsent || parsedNum === null || !Number.isFinite(parsedNum)
              ? null
              : Math.max(0, Math.min(activePaper.maxMarks, parsedNum)),
          isAbsent: draft.isAbsent,
        };
      });

      const res = await sendTeacherAction(
        {
          action: "SUBMIT_EXAM_MARKS",
          examId: activePaper.examId,
          paperId: activePaper.paperId,
          entries,
        },
        true,
      );
      setFeedback({
        ok: true,
        text: res.queued ? t("teacher.attendanceQueued") : t("teacher.marksSaved"),
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSaving(false);
    }
  };

  if (staffMode !== "TEACHER") {
    return null;
  }

  return (
    <ScreenScaffold>
      <TopHeaderBar
        title={t("teacher.examMarksTitle")}
        subtitle={portal?.teacher?.fullName || user?.name}
      />
      <OfflineBanner />

      {feedback ? (
        <AppCard
          style={{
            backgroundColor: feedback.ok ? colors.successBg : colors.dangerBg,
            borderColor: colors.border,
          }}
        >
          <Text
            style={{
              fontSize: TYPOGRAPHY.captionSize,
              fontWeight: "700",
              color: feedback.ok ? colors.successText : colors.dangerText,
            }}
          >
            {feedback.text}
          </Text>
        </AppCard>
      ) : null}

      {portalQuery.isLoading && !portal ? <LoadingSkeleton /> : null}
      {portalQuery.isError ? (
        <ErrorBanner
          message={
            portalQuery.error instanceof Error
              ? portalQuery.error.message
              : t("common.retry")
          }
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      <AppCard>
        <View style={styles.iconRow}>
          <Award size={17} color={colors.brandAccent} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("teacher.selectExamPaper")}
          </Text>
        </View>
        {papers.length === 0 ? (
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t("teacher.noExamsAssigned")}
          </Text>
        ) : (
          <View style={styles.chipRow}>
            {papers.map((paper) => {
              const active = paper.paperId === activePaper?.paperId;
              return (
                <Pressable
                  key={paper.paperId}
                  onPress={() => setSelectedPaperId(paper.paperId)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                      borderColor: active ? colors.brandPrimary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: active ? colors.brandOnPrimary : colors.textPrimary,
                    }}
                  >
                    {paper.subjectName} ({paper.className}-{paper.sectionName})
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </AppCard>

      {activePaper ? (
        <AppCard>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {activePaper.examTitle}
            </Text>
            <StatusBadge
              label={t("teacher.maxMarksLabel", { max: activePaper.maxMarks })}
              tone="info"
            />
          </View>

          {paperStudents.map((stu) => {
            const draft = draftMarks[stu.studentId] ?? { marksText: "", isAbsent: false };
            return (
              <View
                key={stu.studentId}
                style={[styles.studentRow, { borderBottomColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                    {stu.studentName}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textMuted }]}>
                    {stu.rollNumber ? `Roll ${stu.rollNumber}` : stu.admissionNumber}
                  </Text>
                </View>

                <Pressable
                  onPress={() =>
                    setDraftMarks((prev) => ({
                      ...prev,
                      [stu.studentId]: {
                        marksText: prev[stu.studentId]?.marksText ?? "",
                        isAbsent: !draft.isAbsent,
                      },
                    }))
                  }
                  style={[
                    styles.absentChip,
                    {
                      backgroundColor: draft.isAbsent ? colors.dangerBg : colors.backgroundSecondary,
                      borderColor: draft.isAbsent ? colors.dangerText : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: draft.isAbsent ? colors.dangerText : colors.textMuted,
                    }}
                  >
                    {t("teacher.absentToggle")}
                  </Text>
                </Pressable>

                <TextInput
                  value={draft.isAbsent ? "AB" : draft.marksText}
                  editable={!draft.isAbsent}
                  keyboardType="numeric"
                  onChangeText={(txt) =>
                    setDraftMarks((prev) => ({
                      ...prev,
                      [stu.studentId]: {
                        marksText: txt.replace(/[^0-9.]/g, ""),
                        isAbsent: false,
                      },
                    }))
                  }
                  placeholder={`0-${activePaper.maxMarks}`}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.marksInput,
                    {
                      borderColor: colors.border,
                      backgroundColor: colors.backgroundSecondary,
                      color: draft.isAbsent ? colors.textMuted : colors.textPrimary,
                    },
                  ]}
                />
              </View>
            );
          })}

          <PrimaryButton
            label={t("teacher.saveMarks")}
            onPress={() => void handleSaveMarks()}
            loading={saving}
            disabled={paperStudents.length === 0}
          />
        </AppCard>
      ) : null}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  caption: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 18 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.pill, borderWidth: 1 },
  studentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
  },
  absentChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  marksInput: {
    width: 68,
    textAlign: "center",
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: "700",
  },
});
