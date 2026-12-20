import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  TYPOGRAPHY,
  type TeacherMockExamItem,
  type TeacherQuestionPaperItem,
  type TeacherQuestionType,
} from "@scholonix/mobile-shared";
import { useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  AppCard,
  ErrorBanner,
  LoadingSkeleton,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  StatusBadge,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type MarksHubTab = "official" | "mock" | "papers";

interface MarkDraft {
  scoreText: string;
  isAbsent: boolean;
  remarks: string;
}

interface DraftMockQ {
  id: string;
  prompt: string;
  questionType: TeacherQuestionType;
  marks: string;
  answer: string;
}

export default function TeacherMarksScreen() {
  const { t } = useTranslation();
  const { mode, colors } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);
  const [activeTab, setActiveTab] = useState<MarksHubTab>("official");
  const tabMotion = useSmoothKeyTransition(activeTab, 6);

  // Official Exam Marks state
  const [selectedPaperId, setSelectedPaperId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, MarkDraft>>({});
  const [saving, setSaving] = useState(false);

  // Mock Exam Builder state
  const [mockTitle, setMockTitle] = useState("");
  const [mockClassKey, setMockClassKey] = useState("");
  const [mockSubject, setMockSubject] = useState("");
  const [mockDate, setMockDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mockDuration, setMockDuration] = useState("45");
  const [mockTotalMarks, setMockTotalMarks] = useState("25");
  const [mockPassingMarks, setMockPassingMarks] = useState("10");
  const [mockQuestions, setMockQuestions] = useState<DraftMockQ[]>([
    { id: "mq-1", prompt: "", questionType: "MCQ", marks: "2", answer: "" },
  ]);
  const [savingMock, setSavingMock] = useState(false);
  const [mockMarksExam, setMockMarksExam] = useState<TeacherMockExamItem | null>(null);
  const [mockMarksDraft, setMockMarksDraft] = useState<Record<string, MarkDraft>>({});
  const [savingMockMarks, setSavingMockMarks] = useState(false);

  // Term Question Paper Builder state
  const [qpTitle, setQpTitle] = useState("");
  const [qpTerm, setQpTerm] = useState("Term 1");
  const [qpClassKey, setQpClassKey] = useState("");
  const [qpSubject, setQpSubject] = useState("");
  const [qpMaxMarks, setQpMaxMarks] = useState("100");
  const [qpDuration, setQpDuration] = useState("120");
  const [qpSecATitle, setQpSecATitle] = useState("Section A - Objective & Short Answers");
  const [qpQPrompt, setQpQPrompt] = useState("");
  const [qpQMarks, setQpQMarks] = useState("5");
  const [qpQAnswer, setQpQAnswer] = useState("");
  const [savingQp, setSavingQp] = useState(false);
  const [previewQp, setPreviewQp] = useState<TeacherQuestionPaperItem | null>(null);
  const [showAnswerKey, setShowAnswerKey] = useState(false);

  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (params.tab === "official" || params.tab === "mock" || params.tab === "papers") {
      setActiveTab(params.tab);
    }
  }, [params.tab]);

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
  const classAssignments = useMemo(() => portal?.classAssignments ?? [], [portal?.classAssignments]);
  const mockExams = useMemo(() => portal?.mockExams ?? [], [portal?.mockExams]);
  const questionPapers = useMemo(() => portal?.questionPapers ?? [], [portal?.questionPapers]);
  const existingMarks = useMemo(
    () => portal?.existingExamMarks ?? portal?.examMarks ?? [],
    [portal?.examMarks, portal?.existingExamMarks],
  );

  const sectionOptions = useMemo(() => {
    const map = new Map<string, { key: string; className: string; sectionName: string; subject: string }>();
    for (const a of classAssignments) {
      const sec = a.sectionName || "A";
      const key = `${a.className}::${sec}`;
      if (!map.has(key)) {
        map.set(key, { key, className: a.className, sectionName: sec, subject: a.subjectName });
      }
    }
    for (const r of roster) {
      const key = `${r.className}::${r.sectionName}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          className: r.className,
          sectionName: r.sectionName,
          subject: r.subjectName || "General",
        });
      }
    }
    return Array.from(map.values());
  }, [classAssignments, roster]);

  useEffect(() => {
    if (sectionOptions.length > 0) {
      const first = sectionOptions[0]!;
      if (!mockClassKey) {
        setMockClassKey(first.key);
        if (!mockSubject) setMockSubject(first.subject);
      }
      if (!qpClassKey) {
        setQpClassKey(first.key);
        if (!qpSubject) setQpSubject(first.subject);
      }
    }
  }, [mockClassKey, mockSubject, qpClassKey, qpSubject, sectionOptions]);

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

  const handleSaveMockExam = async () => {
    const sec = sectionOptions.find((s) => s.key === mockClassKey) ?? sectionOptions[0];
    if (!sec || mockTitle.trim().length < 2) {
      setBanner({ ok: false, text: "Enter mock exam title and select a class." });
      return;
    }
    const questions = mockQuestions
      .filter((q) => q.prompt.trim().length > 0)
      .map((q) => ({
        prompt: q.prompt.trim(),
        questionType: q.questionType,
        marks: Math.max(1, Number(q.marks) || 1),
        correctAnswer: q.answer.trim() || null,
      }));
    if (questions.length === 0) {
      setBanner({ ok: false, text: "Add at least one mock question prompt." });
      return;
    }

    setSavingMock(true);
    setBanner(null);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_MOCK_EXAM",
          title: mockTitle.trim(),
          className: sec.className,
          sectionName: sec.sectionName,
          subjectName: mockSubject.trim() || sec.subject,
          scheduledDate: mockDate.trim(),
          durationMinutes: Math.max(5, Number(mockDuration) || 45),
          totalMarks: Math.max(1, Number(mockTotalMarks) || 25),
          passingMarks: Math.max(0, Number(mockPassingMarks) || 10),
          status: "PUBLISHED",
          questions,
        },
        false,
      );
      setMockTitle("");
      setMockQuestions([{ id: "mq-1", prompt: "", questionType: "MCQ", marks: "2", answer: "" }]);
      setBanner({ ok: true, text: "Mock exam created and published to your workspace." });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : t("common.retry") });
    } finally {
      setSavingMock(false);
    }
  };

  const openMockMarksModal = (exam: TeacherMockExamItem) => {
    const classStus = roster.filter(
      (s) => s.className === exam.className && s.sectionName === exam.sectionName,
    );
    const next: Record<string, MarkDraft> = {};
    for (const s of classStus) {
      const existing = exam.marks.find((m) => m.studentId === s.studentId);
      next[s.studentId] = {
        scoreText:
          existing?.marksObtained !== null && existing?.marksObtained !== undefined
            ? String(existing.marksObtained)
            : "",
        isAbsent: Boolean(existing?.isAbsent),
        remarks: existing?.remarks ?? "",
      };
    }
    setMockMarksDraft(next);
    setMockMarksExam(exam);
  };

  const handleSaveMockMarks = async () => {
    if (!mockMarksExam) return;
    const classStus = roster.filter(
      (s) =>
        s.className === mockMarksExam.className && s.sectionName === mockMarksExam.sectionName,
    );
    setSavingMockMarks(true);
    setBanner(null);
    try {
      const entries = classStus.map((s) => {
        const d = mockMarksDraft[s.studentId] ?? { scoreText: "", isAbsent: false, remarks: "" };
        if (d.isAbsent) {
          return { studentId: s.studentId, marksObtained: null, isAbsent: true, remarks: d.remarks || null };
        }
        const parsed = d.scoreText.trim() === "" ? null : Number(d.scoreText);
        if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0 || parsed > mockMarksExam.totalMarks)) {
          throw new Error(`${s.studentName}: marks must be 0–${mockMarksExam.totalMarks}`);
        }
        return { studentId: s.studentId, marksObtained: parsed, isAbsent: false, remarks: d.remarks || null };
      });
      await sendTeacherAction(
        { action: "SAVE_MOCK_EXAM_MARKS", mockExamId: mockMarksExam.id, entries },
        false,
      );
      setMockMarksExam(null);
      setBanner({ ok: true, text: "Mock exam marks saved." });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : t("common.retry") });
    } finally {
      setSavingMockMarks(false);
    }
  };

  const handleSaveQuestionPaper = async () => {
    const sec = sectionOptions.find((s) => s.key === qpClassKey) ?? sectionOptions[0];
    if (!sec || qpTitle.trim().length < 2 || qpQPrompt.trim().length < 2) {
      setBanner({ ok: false, text: "Enter paper title and at least one question." });
      return;
    }
    setSavingQp(true);
    setBanner(null);
    try {
      await sendTeacherAction(
        {
          action: "SAVE_QUESTION_PAPER",
          title: qpTitle.trim(),
          term: qpTerm.trim() || "Term 1",
          academicYear: "2026 – 2027",
          className: sec.className,
          sectionName: sec.sectionName,
          subjectName: qpSubject.trim() || sec.subject,
          durationMinutes: Math.max(15, Number(qpDuration) || 120),
          maxMarks: Math.max(5, Number(qpMaxMarks) || 100),
          status: "FINALIZED",
          sections: [
            {
              title: qpSecATitle.trim() || "Section A",
              instructions: "Attempt all questions.",
              questions: [
                {
                  prompt: qpQPrompt.trim(),
                  questionType: "SHORT",
                  marks: Math.max(1, Number(qpQMarks) || 5),
                  answerKey: qpQAnswer.trim() || null,
                },
              ],
            },
          ],
        },
        false,
      );
      setQpTitle("");
      setQpQPrompt("");
      setQpQAnswer("");
      setBanner({ ok: true, text: "Term Exam question paper saved." });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : t("common.retry") });
    } finally {
      setSavingQp(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("teacher.toolAssessment")}
      subtitle={portal?.schoolInfo?.name || t("teacher.examMarksTitle")}
      icon={<Award size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-16}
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
            borderColor: banner.ok ? tokens.success : colors.dangerText,
            backgroundColor: banner.ok ? tokens.successTintBg : colors.dangerBg,
          }}
        >
          <Text
            style={{
              fontSize: TYPOGRAPHY.captionSize,
              fontWeight: "700",
              color: banner.ok ? tokens.successTintText : colors.dangerText,
            }}
          >
            {banner.text}
          </Text>
        </AppCard>
      ) : null}

      <StaggeredSection index={0}>
        <View
          style={[
            styles.segmentBar,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          {(
            [
              { id: "official" as const, label: t("teacher.officialMarksTitle") },
              { id: "mock" as const, label: t("teacher.mockExamsTitle") },
              { id: "papers" as const, label: t("teacher.questionPapersTitle") },
            ]
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setActiveTab(item.id)}
                style={[styles.segmentBtn, active && { backgroundColor: tokens.deepPurple }]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    { color: active ? "#FFFFFF" : tokens.textSecondary },
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </StaggeredSection>

      <Animated.View style={[{ gap: SPACING.md }, tabMotion]}>
        {activeTab === "official" ? (
          isLoading ? (
            <AppCard>
              <LoadingSkeleton />
            </AppCard>
          ) : papers.length === 0 ? (
            <AppCard style={{ borderRadius: 24 }}>
              <View style={styles.iconRow}>
                <BookOpenCheck size={18} color={tokens.primary} />
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("teacher.examMarksTitle")}
                </Text>
              </View>
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                {t("teacher.noExamsAssigned")}
              </Text>
            </AppCard>
          ) : (
            <>
              <AppCard style={{ borderRadius: 24 }}>
                <View style={styles.iconRow}>
                  <Award size={18} color={tokens.primary} />
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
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
                            borderColor: selected ? tokens.deepPurple : tokens.surfaceBorder,
                            backgroundColor: selected ? tokens.deepPurple : tokens.tileBg,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: selected ? "#FFFFFF" : tokens.textPrimary,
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
                <AppCard style={{ borderRadius: 24 }}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        {activePaper.subjectName} · {activePaper.className}-{activePaper.sectionName}
                      </Text>
                      <Text style={[styles.caption, { color: tokens.textMuted }]}>
                        {activePaper.examTitle}
                      </Text>
                    </View>
                    <StatusBadge
                      label={t("teacher.maxMarksLabel", { max: activePaper.maxMarks })}
                      tone="brand"
                    />
                  </View>

                  <View
                    style={[
                      styles.statsRow,
                      { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder },
                    ]}
                  >
                    <View style={styles.iconRow}>
                      <CheckCircle2 size={14} color={tokens.success} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.textPrimary }}>
                        {t("teacher.enteredCountLabel", {
                          entered: summary.entered,
                          total: summary.total,
                        })}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                      {t("teacher.classAvgLabel", { avg: summary.avg })}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: colors.dangerText }}>
                      {t("teacher.absentShort")}: {summary.absent}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.searchWrap,
                      { borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg },
                    ]}
                  >
                    <Search size={15} color={tokens.textMuted} />
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder={t("teacher.searchStudentsPlaceholder")}
                      placeholderTextColor={tokens.textMuted}
                      style={[styles.searchInput, { color: tokens.textPrimary }]}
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
                        style={[styles.studentCard, { borderBottomColor: tokens.surfaceBorder }]}
                      >
                        <View style={styles.studentTopRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                              {stu.studentName}
                            </Text>
                            <Text style={[styles.caption, { color: tokens.textMuted }]}>
                              {stu.rollNumber ? `Roll ${stu.rollNumber} · ` : ""}
                              {stu.admissionNumber}
                            </Text>
                          </View>

                          <Pressable
                            onPress={() =>
                              setDrafts((prev) => ({
                                ...prev,
                                [stu.studentId]: { ...draft, isAbsent: !draft.isAbsent },
                              }))
                            }
                            style={[
                              styles.absentChip,
                              {
                                backgroundColor: draft.isAbsent ? colors.dangerBg : tokens.tileBg,
                                borderColor: draft.isAbsent ? colors.dangerText : tokens.tileBorder,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: "800",
                                color: draft.isAbsent ? colors.dangerText : tokens.textSecondary,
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
                                [stu.studentId]: { ...draft, scoreText: val.replace(/[^0-9.]/g, "") },
                              }))
                            }
                            placeholder="0"
                            placeholderTextColor={tokens.textMuted}
                            style={[
                              styles.marksInput,
                              {
                                borderColor: tokens.surfaceBorder,
                                backgroundColor: draft.isAbsent ? tokens.tileBg : tokens.surfaceElevated,
                                color: draft.isAbsent ? tokens.textMuted : tokens.textPrimary,
                              },
                            ]}
                          />
                        </View>

                        <TextInput
                          value={draft.remarks}
                          onChangeText={(val) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [stu.studentId]: { ...draft, remarks: val },
                            }))
                          }
                          placeholder={t("teacher.homeworkNotesPlaceholder")}
                          placeholderTextColor={tokens.textMuted}
                          style={[
                            styles.remarkInput,
                            {
                              borderColor: tokens.surfaceBorder,
                              backgroundColor: tokens.tileBg,
                              color: tokens.textPrimary,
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
          )
        ) : null}

        {activeTab === "mock" ? (
          <>
            <AppCard style={{ borderRadius: 24 }}>
              <View style={styles.iconRow}>
                <FileSpreadsheet size={18} color={tokens.primary} />
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("teacher.createMockExamBtn")}
                </Text>
              </View>

              <View style={styles.wrapRow}>
                {sectionOptions.map((sec) => {
                  const active = mockClassKey === sec.key;
                  return (
                    <Pressable
                      key={sec.key}
                      onPress={() => {
                        setMockClassKey(sec.key);
                        setMockSubject(sec.subject);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                          borderColor: active ? tokens.deepPurple : tokens.tileBorder,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {sec.className}-{sec.sectionName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={mockTitle}
                onChangeText={setMockTitle}
                placeholder="Mock Exam Title (e.g. Unit 2 Weekly Practice)"
                placeholderTextColor={tokens.textMuted}
                style={[styles.remarkInput, { borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
              />

              <View style={styles.rowGap8}>
                <TextInput
                  value={mockSubject}
                  onChangeText={setMockSubject}
                  placeholder="Subject"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { flex: 1, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
                <TextInput
                  value={mockDate}
                  onChangeText={setMockDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { width: 118, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
              </View>

              <View style={styles.rowGap8}>
                <TextInput
                  value={mockDuration}
                  onChangeText={setMockDuration}
                  keyboardType="number-pad"
                  placeholder="Mins"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { flex: 1, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
                <TextInput
                  value={mockTotalMarks}
                  onChangeText={setMockTotalMarks}
                  keyboardType="number-pad"
                  placeholder="Total Marks"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { flex: 1, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
                <TextInput
                  value={mockPassingMarks}
                  onChangeText={setMockPassingMarks}
                  keyboardType="number-pad"
                  placeholder="Pass Marks"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { flex: 1, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
              </View>

              {mockQuestions.map((q, idx) => (
                <View key={q.id} style={[styles.subCard, { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder }]}>
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                      Question {idx + 1}
                    </Text>
                    <View style={styles.rowGap8}>
                      {(["MCQ", "SHORT", "LONG"] as TeacherQuestionType[]).map((qt) => (
                        <Pressable
                          key={qt}
                          onPress={() =>
                            setMockQuestions((prev) =>
                              prev.map((item) => (item.id === q.id ? { ...item, questionType: qt } : item)),
                            )
                          }
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: q.questionType === qt ? tokens.deepPurple : tokens.surfaceElevated,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 10, fontWeight: "800", color: q.questionType === qt ? "#FFFFFF" : tokens.textPrimary }}>
                            {qt}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <TextInput
                    value={q.prompt}
                    onChangeText={(val) =>
                      setMockQuestions((prev) =>
                        prev.map((item) => (item.id === q.id ? { ...item, prompt: val } : item)),
                      )
                    }
                    placeholder="Question prompt..."
                    placeholderTextColor={tokens.textMuted}
                    style={[styles.remarkInput, { borderColor: tokens.surfaceBorder, backgroundColor: tokens.surfaceElevated, color: tokens.textPrimary, paddingVertical: 9 }]}
                  />
                </View>
              ))}

              <Pressable
                onPress={() =>
                  setMockQuestions((prev) => [
                    ...prev,
                    { id: `mq-${Date.now()}`, prompt: "", questionType: "SHORT", marks: "5", answer: "" },
                  ])
                }
                style={styles.inlineLink}
              >
                <Plus size={14} color={tokens.primary} />
                <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                  Add Question
                </Text>
              </Pressable>

              <PrimaryButton
                label={t("teacher.createMockExamBtn")}
                onPress={() => void handleSaveMockExam()}
                loading={savingMock}
              />
            </AppCard>

            {mockExams.length > 0 ? (
              <AppCard style={{ borderRadius: 24 }}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Created Mock Exams ({mockExams.length})
                </Text>
                {mockExams.map((m) => (
                  <View key={m.id} style={[styles.subCard, { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder }]}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>{m.title}</Text>
                        <Text style={[styles.caption, { color: tokens.textMuted }]}>
                          {m.className}-{m.sectionName} · {m.subjectName} · {m.totalMarks} marks ·{" "}
                          {m.questions.length} Qs
                        </Text>
                      </View>
                      <StatusBadge label={m.status} tone="brand" />
                    </View>
                    <View style={styles.rowGap8}>
                      <AnimatedScaleTile
                        onPress={() => openMockMarksModal(m)}
                        style={[styles.miniCta, { backgroundColor: tokens.deepPurple }]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "800", color: "#FFFFFF" }}>
                          Enter Mock Marks ({m.marks.length})
                        </Text>
                      </AnimatedScaleTile>
                      <AnimatedScaleTile
                        onPress={() =>
                          void sendTeacherAction({ action: "DELETE_MOCK_EXAM", mockExamId: m.id }, false).then(
                            () => queryClient.invalidateQueries({ queryKey: ["teacher-portal"] }),
                          )
                        }
                        style={[styles.miniCta, { backgroundColor: colors.dangerBg }]}
                      >
                        <Trash2 size={13} color={colors.dangerText} />
                      </AnimatedScaleTile>
                    </View>
                  </View>
                ))}
              </AppCard>
            ) : null}
          </>
        ) : null}

        {activeTab === "papers" ? (
          <>
            <AppCard style={{ borderRadius: 24 }}>
              <View style={styles.iconRow}>
                <FileText size={18} color={tokens.electricBlue} />
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {t("teacher.createQuestionPaperBtn")}
                </Text>
              </View>

              <View style={styles.wrapRow}>
                {sectionOptions.map((sec) => {
                  const active = qpClassKey === sec.key;
                  return (
                    <Pressable
                      key={sec.key}
                      onPress={() => {
                        setQpClassKey(sec.key);
                        setQpSubject(sec.subject);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                          borderColor: active ? tokens.deepPurple : tokens.tileBorder,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: active ? "#FFFFFF" : tokens.textPrimary }}>
                        {sec.className}-{sec.sectionName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={qpTitle}
                onChangeText={setQpTitle}
                placeholder="Question Paper Title (e.g. Term 1 Summative Paper)"
                placeholderTextColor={tokens.textMuted}
                style={[styles.remarkInput, { borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
              />

              <View style={styles.rowGap8}>
                <TextInput
                  value={qpTerm}
                  onChangeText={setQpTerm}
                  placeholder="Term"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { flex: 1, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
                <TextInput
                  value={qpMaxMarks}
                  onChangeText={setQpMaxMarks}
                  keyboardType="number-pad"
                  placeholder="Max Marks"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { width: 92, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
                <TextInput
                  value={qpDuration}
                  onChangeText={setQpDuration}
                  keyboardType="number-pad"
                  placeholder="Mins"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { width: 78, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
              </View>

              <TextInput
                value={qpSecATitle}
                onChangeText={setQpSecATitle}
                placeholder="Section Heading"
                placeholderTextColor={tokens.textMuted}
                style={[styles.remarkInput, { borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
              />

              <TextInput
                value={qpQPrompt}
                onChangeText={setQpQPrompt}
                placeholder="Enter primary question prompt..."
                placeholderTextColor={tokens.textMuted}
                multiline
                style={[styles.remarkInput, { minHeight: 64, textAlignVertical: "top", borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
              />

              <View style={styles.rowGap8}>
                <TextInput
                  value={qpQMarks}
                  onChangeText={setQpQMarks}
                  keyboardType="number-pad"
                  placeholder="Marks"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { width: 84, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
                <TextInput
                  value={qpQAnswer}
                  onChangeText={setQpQAnswer}
                  placeholder="Answer key / marking scheme (optional)"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.remarkInput, { flex: 1, borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary, paddingVertical: 10 }]}
                />
              </View>

              <PrimaryButton
                label={t("teacher.createQuestionPaperBtn")}
                onPress={() => void handleSaveQuestionPaper()}
                loading={savingQp}
              />
            </AppCard>

            {questionPapers.length > 0 ? (
              <AppCard style={{ borderRadius: 24 }}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Saved Question Papers ({questionPapers.length})
                </Text>
                {questionPapers.map((qp) => (
                  <View key={qp.id} style={[styles.subCard, { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder }]}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>{qp.title}</Text>
                        <Text style={[styles.caption, { color: tokens.textMuted }]}>
                          {qp.term} · {qp.className}-{qp.sectionName} · {qp.subjectName} · {qp.maxMarks} marks
                        </Text>
                      </View>
                      <StatusBadge label={qp.status} tone="info" />
                    </View>
                    <View style={styles.rowGap8}>
                      <AnimatedScaleTile
                        onPress={() => {
                          setShowAnswerKey(false);
                          setPreviewQp(qp);
                        }}
                        style={[styles.miniCta, { backgroundColor: tokens.deepPurple, flexDirection: "row", alignItems: "center", gap: 4 }]}
                      >
                        <Eye size={13} color="#FFFFFF" />
                        <Text style={{ fontSize: 11, fontWeight: "800", color: "#FFFFFF" }}>Preview</Text>
                      </AnimatedScaleTile>
                      <AnimatedScaleTile
                        onPress={() =>
                          void sendTeacherAction({ action: "DELETE_QUESTION_PAPER", questionPaperId: qp.id }, false).then(
                            () => queryClient.invalidateQueries({ queryKey: ["teacher-portal"] }),
                          )
                        }
                        style={[styles.miniCta, { backgroundColor: colors.dangerBg }]}
                      >
                        <Trash2 size={13} color={colors.dangerText} />
                      </AnimatedScaleTile>
                    </View>
                  </View>
                ))}
              </AppCard>
            ) : null}
          </>
        ) : null}
      </Animated.View>

      {/* Mock Marks Entry Modal */}
      <Modal
        visible={Boolean(mockMarksExam)}
        transparent
        animationType="slide"
        onRequestClose={() => setMockMarksExam(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder }]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{mockMarksExam?.title}</Text>
                <Text style={[styles.caption, { color: tokens.textMuted }]}>
                  Max {mockMarksExam?.totalMarks} marks
                </Text>
              </View>
              <Pressable onPress={() => setMockMarksExam(null)} accessibilityRole="button">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
              {roster
                .filter(
                  (s) =>
                    mockMarksExam &&
                    s.className === mockMarksExam.className &&
                    s.sectionName === mockMarksExam.sectionName,
                )
                .map((stu) => {
                  const d = mockMarksDraft[stu.studentId] ?? { scoreText: "", isAbsent: false, remarks: "" };
                  return (
                    <View key={stu.studentId} style={styles.studentTopRow}>
                      <Text style={[styles.itemTitle, { color: tokens.textPrimary, flex: 1 }]}>
                        {stu.studentName}
                      </Text>
                      <TextInput
                        keyboardType="numeric"
                        value={d.scoreText}
                        onChangeText={(val) =>
                          setMockMarksDraft((prev) => ({
                            ...prev,
                            [stu.studentId]: { ...d, scoreText: val.replace(/[^0-9.]/g, "") },
                          }))
                        }
                        placeholder="0"
                        placeholderTextColor={tokens.textMuted}
                        style={[styles.marksInput, { borderColor: tokens.surfaceBorder, backgroundColor: tokens.tileBg, color: tokens.textPrimary }]}
                      />
                    </View>
                  );
                })}
            </ScrollView>
            <PrimaryButton
              label="Save Mock Marks"
              onPress={() => void handleSaveMockMarks()}
              loading={savingMockMarks}
            />
          </View>
        </View>
      </Modal>

      {/* Term Question Paper Preview Modal */}
      <Modal
        visible={Boolean(previewQp)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewQp(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder }]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{previewQp?.title}</Text>
                <Text style={[styles.caption, { color: tokens.textMuted }]}>
                  {previewQp?.term} · {previewQp?.subjectName} · Max {previewQp?.maxMarks} marks
                </Text>
              </View>
              <Pressable onPress={() => setPreviewQp(null)} accessibilityRole="button">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <Pressable onPress={() => setShowAnswerKey((p) => !p)} style={styles.inlineLink}>
              <Text style={{ fontSize: 12, fontWeight: "800", color: tokens.primary }}>
                {showAnswerKey ? "Hide Answer Key" : "Show Answer Key"}
              </Text>
            </Pressable>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 10 }}>
              {previewQp?.sections.map((sec) => (
                <View key={sec.id} style={[styles.subCard, { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder }]}>
                  <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>{sec.title}</Text>
                  {sec.questions.map((q, qIdx) => (
                    <View key={q.id} style={{ gap: 2 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: "600", color: tokens.textPrimary }}>
                        Q{qIdx + 1}. {q.prompt} ({q.marks}m)
                      </Text>
                      {showAnswerKey && q.answerKey ? (
                        <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.successTintText }}>
                          Answer: {q.answerKey}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  segmentBar: {
    flexDirection: "row",
    borderRadius: 18,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentLabel: { fontSize: 11.5, fontWeight: "700" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  rowGap8: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  caption: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 18 },
  chipRow: { flexDirection: "row", gap: SPACING.xs, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.pill, borderWidth: 1 },
  miniChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  miniCta: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999 },
  inlineLink: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" },
  subCard: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 8 },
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
  studentCard: { gap: 8, paddingVertical: SPACING.sm, borderBottomWidth: 1 },
  studentTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  absentChip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: RADII.pill, borderWidth: 1 },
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
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.52)", justifyContent: "flex-end" },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: SPACING.lg, gap: SPACING.sm },
});
