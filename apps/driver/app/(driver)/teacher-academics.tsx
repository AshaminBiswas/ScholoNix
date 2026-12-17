import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CalendarCheck2, Check, ClipboardList, FileCheck2, X } from "lucide-react-native";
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

type TeacherSubTab = "attendance" | "studentLeaves" | "myLeave";
type AttendanceMark = "PRESENT" | "ABSENT" | "LATE";

export default function TeacherAcademicsScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [activeTab, setActiveTab] = useState<TeacherSubTab>("attendance");
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>("");
  const [marksByStudentId, setMarksByStudentId] = useState<Record<string, AttendanceMark>>({});
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [leaveType, setLeaveType] = useState("Casual Leave");
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState("");
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
  });

  const portal = portalQuery.data;
  const roster = portal?.rosterStudents ?? [];
  const studentLeaves = portal?.studentLeaveRequests ?? [];
  const myLeaveRequests = portal?.leaveRequests ?? [];

  const sectionOptions = useMemo(() => {
    const map = new Map<string, { key: string; className: string; sectionName: string }>();
    for (const a of portal?.classAssignments ?? []) {
      const key = `${a.className}::${a.sectionName}`;
      if (!map.has(key)) {
        map.set(key, { key, className: a.className, sectionName: a.sectionName });
      }
    }
    for (const s of roster) {
      const key = `${s.className}::${s.sectionName}`;
      if (!map.has(key)) {
        map.set(key, { key, className: s.className, sectionName: s.sectionName });
      }
    }
    return Array.from(map.values());
  }, [portal?.classAssignments, roster]);

  useEffect(() => {
    if (!selectedSectionKey && sectionOptions.length > 0) {
      setSelectedSectionKey(sectionOptions[0]!.key);
    }
  }, [sectionOptions, selectedSectionKey]);

  const activeSection =
    sectionOptions.find((s) => s.key === selectedSectionKey) ?? sectionOptions[0] ?? null;

  const sectionStudents = useMemo(() => {
    if (!activeSection) return [];
    return roster.filter(
      (s) => s.className === activeSection.className && s.sectionName === activeSection.sectionName,
    );
  }, [activeSection, roster]);

  useEffect(() => {
    if (!activeSection) return;
    const session = (portal?.todayAttendanceSessions ?? []).find(
      (s) => s.className === activeSection.className && s.sectionName === activeSection.sectionName,
    );
    const next: Record<string, AttendanceMark> = {};
    for (const stu of sectionStudents) {
      const existing = session?.statusByStudentId?.[stu.studentId];
      next[stu.studentId] =
        existing === "ABSENT" || existing === "LATE" ? existing : "PRESENT";
    }
    setMarksByStudentId(next);
  }, [activeSection, portal?.todayAttendanceSessions, sectionStudents]);

  const handleSaveAttendance = async () => {
    if (!activeSection || sectionStudents.length === 0) return;
    setSavingAttendance(true);
    setBanner(null);
    try {
      const res = await sendTeacherAction(
        {
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: portal?.attendanceDate || new Date().toISOString().slice(0, 10),
          className: activeSection.className,
          sectionName: activeSection.sectionName,
          entries: sectionStudents.map((stu) => ({
            studentId: stu.studentId,
            status: marksByStudentId[stu.studentId] ?? "PRESENT",
          })),
        },
        true,
      );
      setBanner({
        ok: true,
        text: res.queued ? t("teacher.attendanceQueued") : t("teacher.attendanceSaved"),
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleReviewStudentLeave = async (
    requestId: string,
    status: "APPROVED" | "REJECTED",
  ) => {
    setReviewingId(requestId);
    setBanner(null);
    try {
      await sendTeacherAction(
        {
          action: "REVIEW_STUDENT_LEAVE_REQUEST",
          requestId,
          status,
        },
        false,
      );
      setBanner({
        ok: true,
        text: status === "APPROVED" ? t("teacher.leaveApprovedMsg") : t("teacher.leaveRejectedMsg"),
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setReviewingId(null);
    }
  };

  const handleSubmitTeacherLeave = async () => {
    if (!portal?.teacher?.id || leaveReason.trim().length < 5) return;
    setSubmittingLeave(true);
    setBanner(null);
    try {
      await sendTeacherAction(
        {
          action: "SUBMIT_LEAVE_REQUEST",
          teacherId: portal.teacher.id,
          leaveType: leaveType.trim() || "Casual Leave",
          fromDate,
          toDate,
          reason: leaveReason.trim(),
        },
        false,
      );
      setLeaveReason("");
      setBanner({ ok: true, text: t("teacher.teacherLeaveSubmitted") });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSubmittingLeave(false);
    }
  };

  if (staffMode !== "TEACHER") {
    return null;
  }

  return (
    <ScreenScaffold>
      <TopHeaderBar
        title={t("tabs.teacherAcademics")}
        subtitle={portal?.teacher?.fullName || user?.name}
      />
      <OfflineBanner />

      <View style={styles.tabRow}>
        {(
          [
            { id: "attendance", label: t("teacher.markAttendance") },
            { id: "studentLeaves", label: `${t("teacher.studentLeavesTitle")} (${studentLeaves.filter((l) => l.status === "PENDING").length})` },
            { id: "myLeave", label: t("teacher.myLeaveTitle") },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                setActiveTab(tab.id);
                setBanner(null);
              }}
              style={[
                styles.tabChip,
                {
                  backgroundColor: active ? colors.brandPrimary : colors.surface,
                  borderColor: active ? colors.brandPrimary : colors.border,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.tabChipText,
                  { color: active ? colors.brandOnPrimary : colors.textPrimary },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {banner ? (
        <AppCard
          style={{
            backgroundColor: banner.ok ? colors.successBg : colors.dangerBg,
            borderColor: colors.border,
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

      {activeTab === "attendance" ? (
        <>
          <AppCard>
            <View style={styles.iconRow}>
              <CalendarCheck2 size={17} color={colors.brandAccent} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.selectSection")}
              </Text>
            </View>
            <View style={styles.chipRow}>
              {sectionOptions.map((sec) => {
                const active = sec.key === activeSection?.key;
                return (
                  <Pressable
                    key={sec.key}
                    onPress={() => setSelectedSectionKey(sec.key)}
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
                      {sec.className}-{sec.sectionName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </AppCard>

          <AppCard>
            {sectionStudents.map((stu) => {
              const mark = marksByStudentId[stu.studentId] ?? "PRESENT";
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
                  <View style={styles.markBtns}>
                    {(
                      [
                        { val: "PRESENT" as const, short: t("teacher.presentShort"), toneBg: colors.successBg, toneFg: colors.successText },
                        { val: "ABSENT" as const, short: t("teacher.absentShort"), toneBg: colors.dangerBg, toneFg: colors.dangerText },
                        { val: "LATE" as const, short: t("teacher.lateShort"), toneBg: colors.warningBg, toneFg: colors.warningText },
                      ]
                    ).map((opt) => {
                      const active = mark === opt.val;
                      return (
                        <Pressable
                          key={opt.val}
                          onPress={() =>
                            setMarksByStudentId((prev) => ({
                              ...prev,
                              [stu.studentId]: opt.val,
                            }))
                          }
                          style={[
                            styles.markPill,
                            {
                              backgroundColor: active ? opt.toneBg : colors.backgroundSecondary,
                              borderColor: active ? opt.toneFg : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "800",
                              color: active ? opt.toneFg : colors.textMuted,
                            }}
                          >
                            {opt.short}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
            <PrimaryButton
              label={t("teacher.saveAttendance")}
              onPress={() => void handleSaveAttendance()}
              loading={savingAttendance}
              disabled={sectionStudents.length === 0}
            />
          </AppCard>
        </>
      ) : null}

      {activeTab === "studentLeaves" ? (
        <AppCard>
          <View style={styles.iconRow}>
            <ClipboardList size={17} color={colors.brandAccent} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("teacher.studentLeavesTitle")}
            </Text>
          </View>
          {studentLeaves.length === 0 ? (
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t("teacher.noPendingLeaves")}
            </Text>
          ) : (
            studentLeaves.map((req) => (
              <View
                key={req.id}
                style={[styles.leaveCard, { borderColor: colors.border, backgroundColor: colors.backgroundSecondary }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                    {req.studentName} ({req.className}-{req.sectionName})
                  </Text>
                  <StatusBadge
                    label={req.status}
                    tone={
                      req.status === "APPROVED"
                        ? "success"
                        : req.status === "REJECTED"
                          ? "danger"
                          : "warning"
                    }
                  />
                </View>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>
                  {req.leaveType} · {t("teacher.leaveDatesHint", { from: req.startDate, to: req.endDate })}
                </Text>
                <Text style={[styles.caption, { color: colors.textPrimary }]}>{req.reason}</Text>
                {req.status === "PENDING" ? (
                  <View style={styles.actionRow}>
                    <Pressable
                      disabled={reviewingId === req.id}
                      onPress={() => void handleReviewStudentLeave(req.id, "APPROVED")}
                      style={[styles.decisionBtn, { backgroundColor: colors.successBg }]}
                    >
                      <Check size={14} color={colors.successText} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.successText }}>
                        {t("teacher.approveLeave")}
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={reviewingId === req.id}
                      onPress={() => void handleReviewStudentLeave(req.id, "REJECTED")}
                      style={[styles.decisionBtn, { backgroundColor: colors.dangerBg }]}
                    >
                      <X size={14} color={colors.dangerText} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.dangerText }}>
                        {t("teacher.rejectLeave")}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </AppCard>
      ) : null}

      {activeTab === "myLeave" ? (
        <>
          <AppCard>
            <View style={styles.iconRow}>
              <FileCheck2 size={17} color={colors.brandAccent} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.myLeaveTitle")}
              </Text>
            </View>
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t("teacher.headmasterApprovalHint")}
            </Text>
            <TextInput
              value={leaveType}
              onChangeText={setLeaveType}
              placeholder={t("teacher.leaveTypeHint")}
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />
            <View style={styles.dateRow}>
              <TextInput
                value={fromDate}
                onChangeText={setFromDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { flex: 1, borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
                ]}
              />
              <TextInput
                value={toDate}
                onChangeText={setToDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { flex: 1, borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
                ]}
              />
            </View>
            <TextInput
              value={leaveReason}
              onChangeText={setLeaveReason}
              placeholder={t("academics.reasonPlaceholder")}
              placeholderTextColor={colors.textMuted}
              multiline
              style={[
                styles.textArea,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />
            <PrimaryButton
              label={t("teacher.submitTeacherLeave")}
              onPress={() => void handleSubmitTeacherLeave()}
              loading={submittingLeave}
              disabled={!portal?.teacher?.id || leaveReason.trim().length < 5}
            />
          </AppCard>

          <AppCard>
            {myLeaveRequests.map((req) => (
              <View
                key={req.id}
                style={[styles.leaveCard, { borderColor: colors.border, backgroundColor: colors.backgroundSecondary }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                    {req.leaveType}
                  </Text>
                  <StatusBadge
                    label={req.status}
                    tone={
                      req.status === "APPROVED"
                        ? "success"
                        : req.status === "REJECTED"
                          ? "danger"
                          : "warning"
                    }
                  />
                </View>
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {t("teacher.leaveDatesHint", { from: req.startDate, to: req.endDate })}
                </Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>{req.reason}</Text>
              </View>
            ))}
          </AppCard>
        </>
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
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  tabChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  tabChipText: { fontSize: 12, fontWeight: "700" },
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
  markBtns: { flexDirection: "row", gap: 6 },
  markPill: {
    width: 34,
    height: 32,
    borderRadius: RADII.input,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  leaveCard: {
    borderRadius: RADII.input,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
  },
  actionRow: { flexDirection: "row", gap: SPACING.sm, marginTop: 4 },
  decisionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  dateRow: { flexDirection: "row", gap: SPACING.sm },
  input: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: TYPOGRAPHY.bodySize,
  },
  textArea: {
    minHeight: 84,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: TYPOGRAPHY.bodySize,
    textAlignVertical: "top",
  },
});
