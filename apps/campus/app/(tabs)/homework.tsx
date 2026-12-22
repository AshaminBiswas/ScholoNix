import React, { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ClipboardCheck, X } from "lucide-react-native";
import { getTeacherAppThemeTokens, type StudentAssessmentItemDTO } from "@scholonix/mobile-shared";
import { HomeworkView } from "@scholonix/mobile-ui";
import {
  invalidateCampusPortalQueries,
  useCampusPortalQuery,
} from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusHomeworkScreen() {
  const router = useRouter();
  const { subject: subjectParam } = useLocalSearchParams<{ subject?: string }>();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const queryClient = useQueryClient();

  const token = useCampusSessionStore((s) => s.token);
  const user = useCampusSessionStore((s) => s.user);
  const locale = useCampusSessionStore((s) => s.locale);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);

  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [selectedAssessmentItem, setSelectedAssessmentItem] =
    useState<StudentAssessmentItemDTO | null>(null);
  const [submitRemarks, setSubmitRemarks] = useState("");
  const portalQuery = useCampusPortalQuery();

  const assessmentsQuery = useQuery({
    queryKey: ["campus-assessments", token, selectedChildId],
    enabled: Boolean(token && (activeRole === "STUDENT" || activeRole === "PARENT")),
    queryFn: () =>
      getClient().getAssessments({
        studentId: selectedChildId || undefined,
      }),
    staleTime: 30_000,
  });

  const submitAssessmentMutation = useMutation({
    mutationFn: (payload: { assessmentId: string; remarks?: string }) =>
      getClient().mutateAssessments({
        action: "SUBMIT_STUDENT_WORK",
        assessmentId: payload.assessmentId,
        remarks: payload.remarks?.trim() || null,
      }),
    onSuccess: async () => {
      setSelectedAssessmentItem(null);
      setSubmitRemarks("");
      await assessmentsQuery.refetch();
    },
  });

  const res = portalQuery.data;
  const payload = res && res.role !== "TEACHER" ? res.payload : undefined;
  const isParent = res?.role === "PARENT";
  const selectedChild =
    res?.role === "PARENT"
      ? res.payload.selectedChild
      : res?.role === "STUDENT"
        ? res.payload.student
        : null;
  const childrenList =
    res?.role === "PARENT"
      ? res.payload.children.map((w) => ({
          studentId: w.studentId,
          studentName: w.studentName,
          grade: w.grade,
          section: w.section,
        }))
      : [];

  const guardianName =
    res?.role === "PARENT" && res.payload.guardian?.fullName
      ? res.payload.guardian.fullName
      : user?.name || selectedChild?.studentName || "Guardian";
  const roleLabel =
    activeRole === "STUDENT"
      ? t("common.student")
      : activeRole === "TEACHER"
        ? t("common.teacher")
        : t("dashboard.parentRole");

  const notifications = payload?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !(n.read ?? n.isRead)).length;

  const submitMutation = useMutation({
    mutationFn: (homeworkId: string) => getClient().submitHomework({ homeworkId }),
    onMutate: (homeworkId) => {
      setSubmittingId(homeworkId);
    },
    onSettled: () => {
      setSubmittingId(null);
    },
    onSuccess: async () => {
      await invalidateCampusPortalQueries(queryClient);
      await portalQuery.refetch();
    },
  });

  const studentAssessments = assessmentsQuery.data?.studentAssessments ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: tokens.canvasBg }}>
      <HomeworkView
        mode={mode}
        locale={locale}
        guardianName={guardianName}
        roleLabel={roleLabel}
        unreadCount={unreadCount}
        selectedChild={selectedChild}
        childrenList={childrenList}
        selectedChildId={selectedChildId}
        homeworkItems={payload?.homework ?? []}
        loading={portalQuery.isLoading && !portalQuery.data}
        refreshing={portalQuery.isRefetching}
        submittingId={submittingId}
        initialSubject={typeof subjectParam === "string" ? subjectParam : null}
        errorMessage={
          portalQuery.isError && portalQuery.error instanceof Error
            ? portalQuery.error.message
            : submitMutation.isError && submitMutation.error instanceof Error
              ? submitMutation.error.message
              : portalQuery.isError || submitMutation.isError
                ? t("common.retry")
                : null
        }
        onRefresh={() => {
          void portalQuery.refetch();
          void assessmentsQuery.refetch();
        }}
        onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
        onMarkCompleted={async (homeworkId) => {
          await submitMutation.mutateAsync(homeworkId);
        }}
        onOpenNotifications={() => router.push("/notifications")}
        onOpenMenu={() => router.push("/(tabs)")}
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace("/(tabs)");
          }
        }}
        isFocused={isFocused}
      />

      {studentAssessments.length > 0 ? (
        <View
          style={[
            styles.strip,
            {
              backgroundColor: tokens.surfaceElevated,
              borderTopColor: tokens.surfaceBorder,
            },
          ]}
        >
          <View style={styles.stripHeader}>
            <ClipboardCheck size={15} color={tokens.primary} />
            <Text style={[styles.stripTitle, { color: tokens.textPrimary }]}>
              {t("assessments.studentHeading", { defaultValue: "Assigned Assessments" })}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {studentAssessments.map((item) => {
              const subStatus = item.mySubmission?.status ?? "PENDING";
              const badgeBg =
                subStatus === "SUBMITTED"
                  ? tokens.successTintBg
                  : subStatus === "LATE"
                    ? tokens.warningTintBg
                    : tokens.lavenderBg;
              const badgeText =
                subStatus === "SUBMITTED"
                  ? tokens.successTintText
                  : subStatus === "LATE"
                    ? tokens.warningTintText
                    : tokens.primary;
              return (
                <Pressable
                  key={item.assessment.id}
                  onPress={() => {
                    setSelectedAssessmentItem(item);
                    setSubmitRemarks(item.mySubmission?.remarks ?? "");
                  }}
                  style={[
                    styles.card,
                    {
                      backgroundColor: tokens.surfaceCard,
                      borderColor: tokens.surfaceBorder,
                    },
                  ]}
                >
                  <Text numberOfLines={1} style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {item.assessment.title}
                  </Text>
                  <Text numberOfLines={1} style={[styles.cardSub, { color: tokens.textSecondary }]}>
                    {item.assessment.subjectName} • {item.assessment.totalMarks} marks
                  </Text>
                  <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                    <Text style={[styles.badgeText, { color: badgeText }]}>
                      {item.mySubmission?.marksObtained !== null &&
                      item.mySubmission?.marksObtained !== undefined
                        ? `${item.mySubmission.marksObtained}/${item.assessment.totalMarks}`
                        : subStatus}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <Modal
        visible={Boolean(selectedAssessmentItem)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedAssessmentItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
              <Text style={[styles.stripTitle, { color: tokens.textPrimary, flex: 1 }]}>
                {selectedAssessmentItem?.assessment.title}
              </Text>
              <Pressable
                accessibilityLabel="Close assessment details"
                onPress={() => setSelectedAssessmentItem(null)}
                style={[styles.closeBtn, { backgroundColor: tokens.surfaceCard }]}
              >
                <X size={16} color={tokens.textSecondary} />
              </Pressable>
            </View>
            {selectedAssessmentItem ? (
              <View style={{ gap: 8, marginTop: 10 }}>
                <Text style={[styles.cardSub, { color: tokens.textSecondary }]}>
                  {selectedAssessmentItem.assessment.subjectName} • Due{" "}
                  {selectedAssessmentItem.assessment.dueDate} •{" "}
                  {selectedAssessmentItem.assessment.totalMarks} marks
                </Text>
                {selectedAssessmentItem.assessment.instructions ? (
                  <Text style={{ fontSize: 13, color: tokens.textPrimary, lineHeight: 19 }}>
                    {selectedAssessmentItem.assessment.instructions}
                  </Text>
                ) : null}
                {selectedAssessmentItem.mySubmission?.marksObtained !== null &&
                selectedAssessmentItem.mySubmission?.marksObtained !== undefined ? (
                  <View style={[styles.badge, { backgroundColor: tokens.successTintBg, alignSelf: "flex-start" }]}>
                    <Text style={[styles.badgeText, { color: tokens.successTintText }]}>
                      Score: {selectedAssessmentItem.mySubmission.marksObtained}/
                      {selectedAssessmentItem.assessment.totalMarks}
                    </Text>
                  </View>
                ) : null}
                <TextInput
                  value={submitRemarks}
                  onChangeText={setSubmitRemarks}
                  placeholder="Optional submission note..."
                  placeholderTextColor={tokens.textSecondary}
                  multiline
                  style={[
                    styles.input,
                    {
                      backgroundColor: tokens.surfaceCard,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
                <Pressable
                  disabled={submitAssessmentMutation.isPending}
                  onPress={() =>
                    void submitAssessmentMutation.mutateAsync({
                      assessmentId: selectedAssessmentItem.assessment.id,
                      remarks: submitRemarks,
                    })
                  }
                  style={[styles.submitBtn, { backgroundColor: tokens.primary }]}
                >
                  <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 13 }}>
                    {submitAssessmentMutation.isPending
                      ? t("common.loading")
                      : t("assessments.submitWork", { defaultValue: "Submit Work" })}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 8,
  },
  stripHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  stripTitle: { fontSize: 13.5, fontWeight: "800" },
  card: {
    width: 195,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  cardTitle: { fontSize: 12.5, fontWeight: "700" },
  cardSub: { fontSize: 11.5, fontWeight: "500" },
  badge: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 2,
  },
  badgeText: { fontSize: 10.5, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "flex-end",
    padding: 16,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    maxWidth: 460,
    width: "100%",
    alignSelf: "center",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    minHeight: 68,
    textAlignVertical: "top",
    fontSize: 13,
  },
  submitBtn: {
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
