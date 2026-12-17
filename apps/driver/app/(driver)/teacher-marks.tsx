import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Award, BookOpenCheck, CheckCircle2, Search } from "lucide-react-native";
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
  TeacherHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

interface MarkDraft {
  scoreText: string;
  isAbsent: boolean;
  remarks: string;
}

export default function TeacherMarksScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const [selectedPaperId, setSelectedPaperId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, MarkDraft>>({});
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const {
    data: portal,
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token) && staffMode === "TEACHER",
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  const papers = useMemo(() => portal?.assignedExamPapers ?? [], [portal?.assignedExamPapers]);
  const roster = useMemo(() => portal?.rosterStudents ?? [], [portal?.rosterStudents]);
  const existingMarks = useMemo(
    () => portal?.existingExamMarks ?? portal?.examMarks ?? [],
    [portal?.examMarks, portal?.existingExamMarks],
  );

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

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return paperStudents;
    return paperStudents.filter(
      (stu) =>
        stu.studentName.toLowerCase().includes(q) ||
        stu.admissionNumber.toLowerCase().includes(q) ||
        (stu.rollNumber ?? "").toLowerCase().includes(q),
    );
  }, [paperStudents, searchQuery]);

  useEffect(() => {
    if (!activePaper) return;
    const next: Record<string, MarkDraft> = {};
    for (const stu of paperStudents) {
      const existing = existingMarks.find(
        (m) => m.paperId === activePaper.paperId && m.studentId === stu.studentId,
      );
      next[stu.studentId] = {
        scoreText:
          existing?.marksObtained !== null && existing?.marksObtained !== undefined
            ? String(existing.marksObtained)
            : "",
        isAbsent: Boolean(existing?.isAbsent),
        remarks: existing?.remarks ?? "",
      };
    }
    setDrafts(next);
  }, [activePaper, existingMarks, paperStudents]);

  const summary = useMemo(() => {
    let entered = 0;
    let absent = 0;
    let scoreSum = 0;
    let scoredCount = 0;
    for (const stu of paperStudents) {
      const d = drafts[stu.studentId];
      if (!d) continue;
      if (d.isAbsent) {
        entered += 1;
        absent += 1;
      } else if (d.scoreText.trim() !== "") {
        const parsed = Number(d.scoreText);
        if (Number.isFinite(parsed) && parsed >= 0) {
          entered += 1;
          scoreSum += parsed;
          scoredCount += 1;
        }
      }
    }
    const avg = scoredCount > 0 ? Math.round((scoreSum / scoredCount) * 10) / 10 : 0;
    return { entered, absent, total: paperStudents.length, avg };
  }, [drafts, paperStudents]);

  const handleSaveMarks = async () => {
    if (!activePaper || paperStudents.length === 0) return;
    setSaving(true);
    setBanner(null);
    try {
      const entries = paperStudents.map((stu) => {
        const d = drafts[stu.studentId] ?? { scoreText: "", isAbsent: false, remarks: "" };
        if (d.isAbsent) {
          return {
            studentId: stu.studentId,
            marksObtained: null,
            isAbsent: true,
            remarks: d.remarks.trim() || null,
          };
        }
        const parsed = d.scoreText.trim() === "" ? null : Number(d.scoreText);
        if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0 || parsed > activePaper.maxMarks)) {
          throw new Error(
            `${stu.studentName}: enter marks between 0 and ${activePaper.maxMarks}.`,
          );
        }
        return {
          studentId: stu.studentId,
          marksObtained: parsed,
          isAbsent: false,
          remarks: d.remarks.trim() || null,
        };
      });

      const res = await sendTeacherAction(
        {
          action: "SAVE_EXAM_MARKS",
          examId: activePaper.examId,
          paperId: activePaper.paperId,
          entries,
        },
        true,
      );

      setBanner({
        ok: true,
        text: res.queued ? t("teacher.attendanceQueued") : t("teacher.marksSaved"),
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSaving(false);
    }
  };

  const unreadNotifs = (portal?.notifications ?? []).filter((n) => !n.read && !n.isRead).length;

  const hero = (
    <TeacherHeroHeader
      schoolName={portal?.schoolInfo?.name ?? school?.name ?? "ScholoNix"}
      schoolLogoUrl={school?.logoUrl}
      teacherName={portal?.teacher?.fullName ?? user?.name ?? t("teacher.welcomeTag")}
      subtitle={t("teacher.examMarksTitle")}
      badgeText={
        activePaper
          ? `${activePaper.className} · ${activePaper.sectionName} · ${activePaper.subjectName}`
          : t("tabs.teacherMarks")
      }
      unreadCount={unreadNotifs}
      onPressNotifications={() => router.push("/(driver)/teacher-home" as Href)}
    />
  );

  if (staffMode !== "TEACHER") {
    return null;
  }

  return (
    <ScreenScaffold
      hero={hero}
      refreshing={isRefetching && !isLoading}
      onRefresh={() => void refetch()}
    >
      <OfflineBanner />

      {error ? (
        <ErrorBanner
          message={error instanceof Error ? error.message : t("common.retry")}
          onRetry={() => void refetch()}
        />
      ) : null}

      {banner ? (
        <AppCard
          style={{
            borderColor: banner.ok ? colors.successText : colors.dangerText,
            backgroundColor: banner.ok ? colors.successBg : colors.dangerBg,
          }}
        >
          <Text
            style={{
              fontSize: TYPOGRAPHY.captionSize,
              fontWeight: "700",
              color: banner.ok ? colors.successText : colors.dangerText,
            }}
          >
            {banner.text}
          </Text>
        </AppCard>
      ) : null}

      {isLoading ? (
        <AppCard>
          <LoadingSkeleton />
        </AppCard>
      ) : papers.length === 0 ? (
        <AppCard>
          <View style={styles.iconRow}>
            <BookOpenCheck size={18} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("teacher.examMarksTitle")}
            </Text>
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t("teacher.noExamsAssigned")}
          </Text>
        </AppCard>
      ) : (
        <>
          <AppCard>
            <View style={styles.iconRow}>
              <Award size={18} color={colors.brandAccent} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.selectExamPaper")}
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {papers.map((paper) => {
                const selected = activePaper?.paperId === paper.paperId;
                return (
                  <Pressable
                    key={paper.paperId}
                    onPress={() => setSelectedPaperId(paper.paperId)}
                    style={[
                      styles.chip,
                      {
                        borderColor: selected ? colors.brandAccent : colors.border,
                        backgroundColor: selected ? colors.brandAccent : colors.backgroundSecondary,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: selected ? "#FFFFFF" : colors.textPrimary,
                      }}
                    >
                      {paper.examTitle} · {paper.subjectName} ({paper.className}-{paper.sectionName})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </AppCard>

          {activePaper ? (
            <AppCard>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                    {activePaper.subjectName} · {activePaper.className}-{activePaper.sectionName}
                  </Text>
                  <Text style={[styles.caption, { color: colors.textMuted }]}>
                    {activePaper.examTitle}
                  </Text>
                </View>
                <StatusBadge
                  label={t("teacher.maxMarksLabel", { max: activePaper.maxMarks })}
                  tone="brand"
                />
              </View>

              {/* Progress summary bar */}
              <View
                style={[
                  styles.statsRow,
                  { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
                ]}
              >
                <View style={styles.iconRow}>
                  <CheckCircle2 size={14} color={colors.successText} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textPrimary }}>
                    {t("teacher.enteredCountLabel", {
                      entered: summary.entered,
                      total: summary.total,
                    })}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.brandAccent }}>
                  {t("teacher.classAvgLabel", { avg: summary.avg })}
                </Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.dangerText }}>
                  {t("teacher.absentShort")}: {summary.absent}
                </Text>
              </View>

              <View
                style={[
                  styles.searchWrap,
                  { borderColor: colors.border, backgroundColor: colors.backgroundSecondary },
                ]}
              >
                <Search size={15} color={colors.textMuted} />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={t("teacher.searchStudentsPlaceholder")}
                  placeholderTextColor={colors.textMuted}
                  selectionColor={colors.brandAccent}
                  style={[styles.searchInput, { color: colors.textPrimary }]}
                />
              </View>

              {filteredStudents.map((stu) => {
                const draft = drafts[stu.studentId] ?? {
                  scoreText: "",
                  isAbsent: false,
                  remarks: "",
                };
                return (
                  <View
                    key={stu.studentId}
                    style={[styles.studentCard, { borderBottomColor: colors.border }]}
                  >
                    <View style={styles.studentTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                          {stu.studentName}
                        </Text>
                        <Text style={[styles.caption, { color: colors.textMuted }]}>
                          {stu.rollNumber ? `Roll ${stu.rollNumber} · ` : ""}
                          {stu.admissionNumber}
                        </Text>
                      </View>

                      <Pressable
                        onPress={() =>
                          setDrafts((prev) => ({
                            ...prev,
                            [stu.studentId]: {
                              ...draft,
                              isAbsent: !draft.isAbsent,
                            },
                          }))
                        }
                        style={[
                          styles.absentChip,
                          {
                            backgroundColor: draft.isAbsent
                              ? colors.dangerBg
                              : colors.backgroundSecondary,
                            borderColor: draft.isAbsent ? colors.dangerText : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "800",
                            color: draft.isAbsent ? colors.dangerText : colors.textSecondary,
                          }}
                        >
                          {t("teacher.absentShort")}
                        </Text>
                      </Pressable>

                      <TextInput
                        editable={!draft.isAbsent}
                        keyboardType="numeric"
                        value={draft.isAbsent ? "AB" : draft.scoreText}
                        onChangeText={(val) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [stu.studentId]: {
                              ...draft,
                              scoreText: val.replace(/[^0-9.]/g, ""),
                            },
                          }))
                        }
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                        selectionColor={colors.brandAccent}
                        style={[
                          styles.marksInput,
                          {
                            borderColor: colors.border,
                            backgroundColor: draft.isAbsent
                              ? colors.backgroundSecondary
                              : colors.surface,
                            color: draft.isAbsent ? colors.textMuted : colors.textPrimary,
                          },
                        ]}
                      />
                    </View>

                    <TextInput
                      value={draft.remarks}
                      onChangeText={(val) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [stu.studentId]: {
                            ...draft,
                            remarks: val,
                          },
                        }))
                      }
                      placeholder={t("teacher.homeworkNotesPlaceholder")}
                      placeholderTextColor={colors.textMuted}
                      selectionColor={colors.brandAccent}
                      style={[
                        styles.remarkInput,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.backgroundSecondary,
                          color: colors.textPrimary,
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
        </>
      )}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  caption: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 18 },
  chipRow: { flexDirection: "row", gap: SPACING.xs, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.pill, borderWidth: 1 },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADII.input,
    borderWidth: 1,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: TYPOGRAPHY.captionSize, paddingVertical: 0 },
  studentCard: {
    gap: 8,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
  },
  studentTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  absentChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  marksInput: {
    width: 72,
    textAlign: "center",
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    fontSize: TYPOGRAPHY.bodySize,
    fontWeight: "800",
  },
  remarkInput: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    fontSize: 12,
  },
});
