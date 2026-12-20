import React, { useEffect, useMemo, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardEdit,
  Clock,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
} from "@scholonix/mobile-shared";
import { useSmoothKeyTransition } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  StatusBadge,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type ScheduleTab = "daily" | "weekly" | "subjects";

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
const DAY_FULL: Record<string, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
};

function getTodayDayCode(): string {
  const day = new Date().getDay();
  const map: Record<number, string> = {
    1: "MON",
    2: "TUE",
    3: "WED",
    4: "THU",
    5: "FRI",
    6: "SAT",
  };
  return map[day] ?? "MON";
}

function normalizeDayCode(raw: string): string {
  return raw.trim().slice(0, 3).toUpperCase();
}

export default function TeacherScheduleScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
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

  const [activeTab, setActiveTab] = useState<ScheduleTab>("daily");
  const [selectedDay, setSelectedDay] = useState<string>(getTodayDayCode);
  const [sessionDate, setSessionDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [periodNumber, setPeriodNumber] = useState<string>("1");
  const [selectedClassKey, setSelectedClassKey] = useState<string>("");
  const [subjectName, setSubjectName] = useState<string>("");
  const [topicTaught, setTopicTaught] = useState<string>("");
  const [summaryNotes, setSummaryNotes] = useState<string>("");
  const [savingLog, setSavingLog] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const tabMotion = useSmoothKeyTransition(activeTab, 6);

  useEffect(() => {
    if (params.tab === "daily" || params.tab === "weekly" || params.tab === "subjects") {
      setActiveTab(params.tab);
    }
  }, [params.tab]);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  const portal = portalQuery.data;
  const classAssignments = useMemo(() => portal?.classAssignments ?? [], [portal?.classAssignments]);
  const timetableSlots = useMemo(
    () => portal?.timetableSlots ?? portal?.timetable ?? [],
    [portal?.timetable, portal?.timetableSlots],
  );
  const dailyLogs = useMemo(() => portal?.dailyClassLogs ?? [], [portal?.dailyClassLogs]);

  const sectionOptions = useMemo(() => {
    const map = new Map<string, { key: string; className: string; sectionName: string; subject: string }>();
    for (const a of classAssignments) {
      const sec = a.sectionName || "A";
      const key = `${a.className}::${sec}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          className: a.className,
          sectionName: sec,
          subject: a.subjectName,
        });
      }
    }
    return Array.from(map.values());
  }, [classAssignments]);

  useEffect(() => {
    if (!selectedClassKey && sectionOptions.length > 0) {
      const first = sectionOptions[0]!;
      setSelectedClassKey(first.key);
      if (!subjectName) setSubjectName(first.subject);
    }
  }, [sectionOptions, selectedClassKey, subjectName]);

  const activeSec = sectionOptions.find((s) => s.key === selectedClassKey) ?? sectionOptions[0] ?? null;

  const daySlots = useMemo(
    () =>
      timetableSlots
        .filter((s) => normalizeDayCode(s.dayOfWeek) === selectedDay)
        .sort((a, b) => a.periodNumber - b.periodNumber),
    [selectedDay, timetableSlots],
  );

  const handleSaveDailyLog = async () => {
    if (!activeSec || topicTaught.trim().length < 2) {
      setBanner({ ok: false, text: "Select class and enter the topic taught." });
      return;
    }
    setSavingLog(true);
    setBanner(null);
    try {
      const res = await sendTeacherAction(
        {
          action: "LOG_DAILY_CLASS",
          sessionDate: sessionDate.trim(),
          periodNumber: Math.max(1, Math.min(15, Number(periodNumber) || 1)),
          className: activeSec.className,
          sectionName: activeSec.sectionName,
          subjectName: subjectName.trim() || activeSec.subject || "General",
          topicTaught: topicTaught.trim(),
          summary: summaryNotes.trim() || null,
        },
        true,
      );
      setTopicTaught("");
      setSummaryNotes("");
      setBanner({
        ok: true,
        text: res.queued ? t("campus.queuedAttendance") : t("teacher.dailyLogSavedMsg"),
      });
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : t("common.retry") });
    } finally {
      setSavingLog(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title={t("tabs.teacherSchedule")}
      subtitle={portal?.schoolInfo?.name || t("teacher.timetableTitle")}
      icon={<CalendarClock size={22} color="#FFFFFF" />}
      onBack={() => router.replace("/(driver)/teacher-home" as Href)}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-16}
      refreshing={portalQuery.isRefetching}
      onRefresh={() => void portalQuery.refetch()}
    >
      <OfflineBanner />
      {portalQuery.isError ? (
        <ErrorBanner
          message={portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")}
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      {/* Top Segmented Pill Tabs */}
      <StaggeredSection index={0}>
        <View
          style={[
            styles.segmentBar,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          {(
            [
              { id: "daily" as const, label: t("teacher.dailyLogsTitle") },
              { id: "weekly" as const, label: t("teacher.weeklyScheduleTitle") },
              { id: "subjects" as const, label: t("teacher.subjectsStat") },
            ]
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setActiveTab(item.id)}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: tokens.deepPurple },
                ]}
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
        {activeTab === "daily" ? (
          <>
            {/* Day Selector & Daily Periods */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.rowGap}>
                <Clock size={17} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {DAY_FULL[selectedDay] ?? selectedDay} Classes
                </Text>
              </View>

              <View style={styles.chipRow}>
                {WEEKDAYS.map((day) => {
                  const active = selectedDay === day;
                  return (
                    <Pressable
                      key={day}
                      onPress={() => setSelectedDay(day)}
                      style={[
                        styles.dayChip,
                        {
                          backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                          borderColor: active ? tokens.deepPurple : tokens.tileBorder,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "800",
                          color: active ? "#FFFFFF" : tokens.textPrimary,
                        }}
                      >
                        {day}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {daySlots.length === 0 ? (
                <Text style={[styles.caption, { color: tokens.textMuted }]}>
                  No timetable slots scheduled for {DAY_FULL[selectedDay]}.
                </Text>
              ) : (
                daySlots.map((slot) => (
                  <View
                    key={slot.id}
                    style={[styles.slotRow, { borderTopColor: tokens.surfaceBorder }]}
                  >
                    <View style={[styles.periodPill, { backgroundColor: tokens.lavenderBg }]}>
                      <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.lavenderText }}>
                        P{slot.periodNumber}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                        {slot.className} {slot.sectionName ? `– ${slot.sectionName}` : ""} ·{" "}
                        {slot.subjectName}
                      </Text>
                      <Text style={[styles.caption, { color: tokens.textMuted }]}>
                        {slot.startTime} – {slot.endTime}
                        {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
                      </Text>
                    </View>
                    <AnimatedScaleTile
                      onPress={() => {
                        setPeriodNumber(String(slot.periodNumber));
                        if (slot.className && slot.sectionName) {
                          setSelectedClassKey(`${slot.className}::${slot.sectionName}`);
                        }
                        setSubjectName(slot.subjectName);
                      }}
                      style={[styles.miniCta, { backgroundColor: tokens.lavenderBg }]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "800", color: tokens.primary }}>
                        Fill Log
                      </Text>
                    </AnimatedScaleTile>
                  </View>
                ))
              )}
            </View>

            {/* Daily Class Session Logger Form */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.rowGap}>
                <ClipboardEdit size={17} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("teacher.logClassSession")}
                </Text>
              </View>

              {sectionOptions.length > 0 ? (
                <View style={styles.chipRow}>
                  {sectionOptions.map((sec) => {
                    const active = activeSec?.key === sec.key;
                    return (
                      <Pressable
                        key={sec.key}
                        onPress={() => {
                          setSelectedClassKey(sec.key);
                          setSubjectName(sec.subject);
                        }}
                        style={[
                          styles.dayChip,
                          {
                            backgroundColor: active ? tokens.deepPurple : tokens.tileBg,
                            borderColor: active ? tokens.deepPurple : tokens.tileBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {sec.className}-{sec.sectionName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.twoInputsRow}>
                <TextInput
                  value={sessionDate}
                  onChangeText={setSessionDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
                <TextInput
                  value={periodNumber}
                  onChangeText={setPeriodNumber}
                  keyboardType="number-pad"
                  placeholder="Period"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.input,
                    {
                      width: 82,
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
              </View>

              <TextInput
                value={subjectName}
                onChangeText={setSubjectName}
                placeholder={t("teacher.subjectLabel")}
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />

              <TextInput
                value={topicTaught}
                onChangeText={setTopicTaught}
                placeholder={t("teacher.topicTaughtPlaceholder")}
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />

              <TextInput
                value={summaryNotes}
                onChangeText={setSummaryNotes}
                placeholder={t("teacher.sessionNotesPlaceholder")}
                placeholderTextColor={tokens.textMuted}
                multiline
                style={[
                  styles.input,
                  {
                    minHeight: 68,
                    textAlignVertical: "top",
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />

              {banner ? (
                <View
                  style={[
                    styles.bannerBox,
                    {
                      backgroundColor: banner.ok ? tokens.successTintBg : "#FEE2E2",
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: banner.ok ? tokens.successTintText : "#991B1B",
                    }}
                  >
                    {banner.text}
                  </Text>
                </View>
              ) : null}

              <PrimaryButton
                label={t("teacher.logClassSession")}
                onPress={() => void handleSaveDailyLog()}
                loading={savingLog}
              />
            </View>

            {/* Recent Daily Class Logs */}
            {dailyLogs.length > 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <View style={styles.rowGap}>
                  <CheckCircle2 size={17} color={tokens.success} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    Recent Session Logs ({dailyLogs.length})
                  </Text>
                </View>
                {dailyLogs.slice(0, 8).map((log) => (
                  <View
                    key={log.id}
                    style={[styles.slotRow, { borderTopColor: tokens.surfaceBorder }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                        {log.topicTaught}
                      </Text>
                      <Text style={[styles.caption, { color: tokens.textMuted }]}>
                        {log.className}-{log.sectionName} · {log.subjectName} · {log.sessionDate} (P
                        {log.periodNumber})
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}

        {activeTab === "weekly" ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowGap}>
              <CalendarDays size={17} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                {t("teacher.weeklyScheduleTitle")}
              </Text>
            </View>

            {WEEKDAYS.map((day) => {
              const slots = timetableSlots
                .filter((s) => normalizeDayCode(s.dayOfWeek) === day)
                .sort((a, b) => a.periodNumber - b.periodNumber);
              return (
                <View
                  key={day}
                  style={[
                    styles.weekDayBlock,
                    { backgroundColor: tokens.tileBg, borderColor: tokens.tileBorder },
                  ]}
                >
                  <View style={styles.weekDayHead}>
                    <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                      {DAY_FULL[day]}
                    </Text>
                    <StatusBadge label={`${slots.length} periods`} tone="brand" />
                  </View>
                  {slots.length === 0 ? (
                    <Text style={[styles.caption, { color: tokens.textMuted }]}>No classes scheduled</Text>
                  ) : (
                    slots.map((slot) => (
                      <Text key={slot.id} style={[styles.caption, { color: tokens.textSecondary }]}>
                        P{slot.periodNumber} ({slot.startTime}–{slot.endTime}): {slot.className}-
                        {slot.sectionName} · {slot.subjectName}
                        {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
                      </Text>
                    ))
                  )}
                </View>
              );
            })}
          </View>
        ) : null}

        {activeTab === "subjects" ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowGap}>
              <BookOpen size={17} color={tokens.primary} />
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Class &amp; Subject Allocations
              </Text>
            </View>
            {classAssignments.length === 0 ? (
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                No subject allocations published yet.
              </Text>
            ) : (
              classAssignments.map((a) => (
                <View
                  key={a.id}
                  style={[styles.slotRow, { borderTopColor: tokens.surfaceBorder }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                      {a.subjectName}
                    </Text>
                    <Text style={[styles.caption, { color: tokens.textMuted }]}>
                      {a.className} - {a.sectionName}
                      {a.weeklyPeriods ? ` · ${a.weeklyPeriods} periods/wk` : ""}
                    </Text>
                  </View>
                  <StatusBadge
                    label={a.isClassTeacher ? "Class Teacher" : "Subject"}
                    tone={a.isClassTeacher ? "success" : "info"}
                  />
                </View>
              ))
            )}
          </View>
        ) : null}
      </Animated.View>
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
  segmentLabel: { fontSize: 12, fontWeight: "700" },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  caption: { fontSize: 12, lineHeight: 17 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  dayChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  slotRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  periodPill: {
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  miniCta: {
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  twoInputsRow: { flexDirection: "row", gap: 8 },
  input: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  bannerBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  weekDayBlock: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  weekDayHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
