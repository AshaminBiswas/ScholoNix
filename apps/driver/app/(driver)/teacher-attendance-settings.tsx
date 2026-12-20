import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  Bell,
  BellRing,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Clock,
  Edit3,
  FileText,
  HardDrive,
  Lock,
  Percent,
  RefreshCw,
  Settings,
  Sliders,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
} from "@scholonix/mobile-shared";
import {
  AnimatedScaleTile,
  OfflineBanner,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { readSecureValue, writeSecureValue } from "../../src/lib/storage";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

const PREFS_STORAGE_KEY = "scholonix_teacher_attendance_settings_v1";

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

const ALL_WEEK_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

interface AttendanceSettingsState {
  markingPermission: boolean;
  editPast: boolean;
  cutoffTime: string;
  lockAfter: string;
  calculationMethod: string;
  workingDays: string[];
  defaultStatus: string;
  reminders: boolean;
  dailySummary: boolean;
}

const DEFAULT_SETTINGS: AttendanceSettingsState = {
  markingPermission: true,
  editPast: false,
  cutoffTime: "11:00 AM",
  lockAfter: "7 Days",
  calculationMethod: "Exclude Leave",
  workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  defaultStatus: "Unmarked",
  reminders: true,
  dailySummary: true,
};

type SheetMode =
  | "cutoff"
  | "lockAfter"
  | "calculation"
  | "workingDays"
  | "defaultStatus"
  | "clearCache"
  | null;

function formatWorkingDaysLabel(days: string[]): string {
  if (days.length === 6 && !days.includes("Sunday")) return "Mon – Sat";
  if (days.length === 5 && !days.includes("Saturday") && !days.includes("Sunday")) {
    return "Mon – Fri";
  }
  return `${days.length} Days`;
}

export default function TeacherAttendanceSettingsScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const queryClient = useQueryClient();

  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const flushOfflineQueue = useDriverStore((s) => s.flushOfflineQueue);
  const pendingSyncCount = useDriverStore((s) => s.pendingSyncCount);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [prefs, setPrefs] = useState<AttendanceSettingsState>(DEFAULT_SETTINGS);
  const [sheet, setSheet] = useState<SheetMode>(null);
  const [draftDays, setDraftDays] = useState<string[]>(DEFAULT_SETTINGS.workingDays);
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "done">("idle");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    readSecureValue(PREFS_STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Partial<AttendanceSettingsState>;
        setPrefs((prev) => ({
          ...prev,
          ...parsed,
          workingDays:
            Array.isArray(parsed.workingDays) && parsed.workingDays.length > 0
              ? parsed.workingDays
              : prev.workingDays,
        }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(id);
  }, [toastMsg]);

  const updatePrefs = (patch: Partial<AttendanceSettingsState>, feedback?: string) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void writeSecureValue(PREFS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    if (feedback) setToastMsg(feedback);
  };

  const handleSyncNow = async () => {
    if (syncState === "syncing") return;
    setSyncState("syncing");
    try {
      const flushed = await flushOfflineQueue();
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
      setSyncState("done");
      setToastMsg(
        flushed.processed > 0
          ? `Synced ${flushed.processed} queued record(s) with server`
          : "Attendance data synced with server",
      );
    } catch (err) {
      setSyncState("idle");
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
      return;
    }
    setTimeout(() => setSyncState("idle"), 1600);
  };

  const handleConfirmClearCache = async () => {
    setSheet(null);
    await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    setToastMsg("Local cache cleared safely");
  };

  if (staffMode !== "TEACHER") return null;

  const hero = (
    <TeacherPageHeroHeader
      title="Attendance Settings"
      icon={<Settings size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  const singleSelectConfig: Record<
    "cutoff" | "lockAfter" | "calculation" | "defaultStatus",
    {
      title: string;
      current: string;
      options: Array<{ value: string; desc?: string }>;
      onSelect: (val: string) => void;
    }
  > = {
    cutoff: {
      title: "Attendance Marking Cut-off Time",
      current: prefs.cutoffTime,
      options: [
        { value: "09:30 AM", desc: "Morning assembly window" },
        { value: "10:30 AM", desc: "First period cut-off" },
        { value: "11:00 AM", desc: "School default cut-off" },
        { value: "12:00 PM", desc: "Mid-day cut-off" },
      ],
      onSelect: (v) => updatePrefs({ cutoffTime: v }, `Cut-off time set to ${v}`),
    },
    lockAfter: {
      title: "Lock Attendance After",
      current: prefs.lockAfter,
      options: [
        { value: "Same Day" },
        { value: "1 Day" },
        { value: "3 Days" },
        { value: "7 Days" },
        { value: "15 Days" },
        { value: "30 Days" },
      ],
      onSelect: (v) => updatePrefs({ lockAfter: v }, `Auto-lock set to ${v}`),
    },
    calculation: {
      title: "Attendance Calculation",
      current: prefs.calculationMethod,
      options: [
        { value: "Exclude Leave", desc: "Leave days do not lower attendance percentage" },
        { value: "Include Leave", desc: "Leave days count toward total working days" },
        { value: "School-defined calculation", desc: "Follows central academic policy" },
      ],
      onSelect: (v) => updatePrefs({ calculationMethod: v }, `Calculation set to ${v}`),
    },
    defaultStatus: {
      title: "Default Status",
      current: prefs.defaultStatus,
      options: [
        { value: "Present" },
        { value: "Absent" },
        { value: "Leave" },
        { value: "Unmarked" },
      ],
      onSelect: (v) => updatePrefs({ defaultStatus: v }, `Default status set to ${v}`),
    },
  };

  return (
    <ScreenScaffold hero={hero} overlapOffset={-18}>
      <OfflineBanner />

      {/* Top Navigation Tabs Overlapping Hero */}
      <StaggeredSection index={0}>
        <View
          style={[
            styles.tabShell,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
            {(
              [
                {
                  key: "mark",
                  label: t("teacher.markAttendance"),
                  onPress: () => router.replace("/(driver)/teacher-attendance?tab=mark" as Href),
                },
                {
                  key: "reports",
                  label: t("teacher.toolReports"),
                  onPress: () => router.replace("/(driver)/teacher-attendance-reports" as Href),
                },
                {
                  key: "history",
                  label: "History",
                  onPress: () => router.replace("/(driver)/teacher-attendance-history" as Href),
                },
                {
                  key: "settings",
                  label: t("teacher.toolSettings"),
                  onPress: () => undefined,
                },
              ] as const
            ).map((item) => {
              const active = item.key === "settings";
              return (
                <Pressable key={item.key} onPress={item.onPress} style={webNoOutline}>
                  {active ? (
                    <LinearGradient
                      colors={[tokens.primary, tokens.deepPurple]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.tabActiveGrad}
                    >
                      <Text style={styles.tabTextActive}>{item.label}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.tabIdleBtn}>
                      <Text style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                        {item.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </StaggeredSection>

      {toastMsg ? (
        <View style={[styles.toastBanner, { backgroundColor: tokens.successTintBg }]}>
          <CheckCircle2 size={15} color={tokens.successTintText} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.successTintText, flex: 1 }}>
            {toastMsg}
          </Text>
        </View>
      ) : null}

      {/* Section 1: Attendance Configuration */}
      <StaggeredSection index={1}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={[styles.cardHeader, { borderBottomColor: tokens.surfaceBorder }]}>
            <Sliders size={19} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              Attendance Configuration
            </Text>
          </View>

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <CalendarCheck size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Attendance Marking Permission
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Allow teachers to mark and edit attendance
              </Text>
            </View>
            <Switch
              value={prefs.markingPermission}
              onValueChange={(v) =>
                updatePrefs(
                  { markingPermission: v },
                  `Attendance Marking Permission ${v ? "enabled" : "disabled"}`,
                )
              }
              trackColor={{ false: tokens.surfaceBorder, true: tokens.primary }}
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: tokens.surfaceBorder }]} />

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <Edit3 size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Edit Past Attendance
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Allow editing of previous attendance records
              </Text>
            </View>
            <Switch
              value={prefs.editPast}
              onValueChange={(v) =>
                updatePrefs({ editPast: v }, `Edit Past Attendance ${v ? "enabled" : "disabled"}`)
              }
              trackColor={{ false: tokens.surfaceBorder, true: tokens.primary }}
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: tokens.surfaceBorder }]} />

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <Clock size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Attendance Marking Cut-off Time
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Set the daily cut-off time for marking attendance
              </Text>
            </View>
            <AnimatedScaleTile
              onPress={() => setSheet("cutoff")}
              style={[
                styles.valuePill,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.valuePillText, { color: tokens.textPrimary }]}>
                {prefs.cutoffTime}
              </Text>
              <ChevronRight size={15} color={tokens.primary} />
            </AnimatedScaleTile>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: tokens.surfaceBorder }]} />

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <Lock size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Lock Attendance After
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Automatically lock attendance after selected days
              </Text>
            </View>
            <AnimatedScaleTile
              onPress={() => setSheet("lockAfter")}
              style={[
                styles.valuePill,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.valuePillText, { color: tokens.textPrimary }]}>
                {prefs.lockAfter}
              </Text>
              <ChevronRight size={15} color={tokens.primary} />
            </AnimatedScaleTile>
          </View>
        </View>
      </StaggeredSection>

      {/* Section 2: Attendance Rules */}
      <StaggeredSection index={2}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={[styles.cardHeader, { borderBottomColor: tokens.surfaceBorder }]}>
            <Users size={19} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Attendance Rules</Text>
          </View>

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <Percent size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Attendance Calculation
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Choose how attendance percentage is calculated
              </Text>
            </View>
            <AnimatedScaleTile
              onPress={() => setSheet("calculation")}
              style={[
                styles.valuePill,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.valuePillText, { color: tokens.textPrimary }]}>
                {prefs.calculationMethod}
              </Text>
              <ChevronRight size={15} color={tokens.primary} />
            </AnimatedScaleTile>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: tokens.surfaceBorder }]} />

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <Calendar size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>Working Days</Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Configure school working days for attendance
              </Text>
            </View>
            <AnimatedScaleTile
              onPress={() => {
                setDraftDays(prefs.workingDays);
                setSheet("workingDays");
              }}
              style={[
                styles.valuePill,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.valuePillText, { color: tokens.textPrimary }]}>
                {formatWorkingDaysLabel(prefs.workingDays)}
              </Text>
              <ChevronRight size={15} color={tokens.primary} />
            </AnimatedScaleTile>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: tokens.surfaceBorder }]} />

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <CheckSquare size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>Default Status</Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Set default status while marking attendance
              </Text>
            </View>
            <AnimatedScaleTile
              onPress={() => setSheet("defaultStatus")}
              style={[
                styles.valuePill,
                { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={[styles.valuePillText, { color: tokens.textPrimary }]}>
                {prefs.defaultStatus}
              </Text>
              <ChevronRight size={15} color={tokens.primary} />
            </AnimatedScaleTile>
          </View>
        </View>
      </StaggeredSection>

      {/* Section 3: Notifications */}
      <StaggeredSection index={3}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={[styles.cardHeader, { borderBottomColor: tokens.surfaceBorder }]}>
            <Bell size={19} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Notifications</Text>
          </View>

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <BellRing size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Attendance Reminders
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Get reminders to mark class attendance
              </Text>
            </View>
            <Switch
              value={prefs.reminders}
              onValueChange={(v) =>
                updatePrefs({ reminders: v }, `Attendance Reminders ${v ? "enabled" : "disabled"}`)
              }
              trackColor={{ false: tokens.surfaceBorder, true: tokens.primary }}
            />
          </View>

          <View style={[styles.rowDivider, { backgroundColor: tokens.surfaceBorder }]} />

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <FileText size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Daily Attendance Summary
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Receive a summary after attendance is saved
              </Text>
            </View>
            <Switch
              value={prefs.dailySummary}
              onValueChange={(v) =>
                updatePrefs(
                  { dailySummary: v },
                  `Daily Attendance Summary ${v ? "enabled" : "disabled"}`,
                )
              }
              trackColor={{ false: tokens.surfaceBorder, true: tokens.primary }}
            />
          </View>
        </View>
      </StaggeredSection>

      {/* Section 4: Data & Sync */}
      <StaggeredSection index={4}>
        <View
          style={[
            styles.cardBox,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={[styles.cardHeader, { borderBottomColor: tokens.surfaceBorder }]}>
            <RefreshCw size={19} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Data & Sync</Text>
          </View>

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <RefreshCw size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Sync Attendance Data
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                {pendingSyncCount > 0
                  ? `${pendingSyncCount} offline record(s) awaiting sync`
                  : "Sync latest attendance records with server"}
              </Text>
            </View>
            <AnimatedScaleTile
              onPress={() => void handleSyncNow()}
              style={[
                styles.outlineActionPill,
                { borderColor: tokens.primary, backgroundColor: tokens.surfaceElevated },
              ]}
            >
              {syncState === "done" ? (
                <CheckCircle2 size={14} color={tokens.primary} />
              ) : (
                <RefreshCw size={14} color={tokens.primary} />
              )}
              <Text style={[styles.outlineActionText, { color: tokens.primary }]}>
                {syncState === "syncing"
                  ? "Syncing..."
                  : syncState === "done"
                    ? "Synced"
                    : "Sync Now"}
              </Text>
            </AnimatedScaleTile>
          </View>

          <View style={[styles.rowDivider, { backgroundColor: tokens.surfaceBorder }]} />

          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: tokens.lavenderBg }]}>
              <HardDrive size={17} color={tokens.primary} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Clear Local Cache
              </Text>
              <Text style={[styles.rowSub, { color: tokens.textMuted }]}>
                Remove temporary attendance data from this device
              </Text>
            </View>
            <AnimatedScaleTile
              onPress={() => setSheet("clearCache")}
              style={[
                styles.outlineActionPill,
                { borderColor: tokens.primary, backgroundColor: tokens.surfaceElevated },
              ]}
            >
              <Trash2 size={14} color={tokens.primary} />
              <Text style={[styles.outlineActionText, { color: tokens.primary }]}>
                Clear Cache
              </Text>
            </AnimatedScaleTile>
          </View>
        </View>
      </StaggeredSection>

      {/* Reusable Bottom Sheet Modal for Pickers / Working Days / Cache Confirmation */}
      <Modal
        visible={Boolean(sheet)}
        transparent
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            {sheet === "cutoff" ||
            sheet === "lockAfter" ||
            sheet === "calculation" ||
            sheet === "defaultStatus" ? (
              (() => {
                const cfg = singleSelectConfig[sheet];
                return (
                  <>
                    <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
                      <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                        {cfg.title}
                      </Text>
                      <Pressable onPress={() => setSheet(null)} style={webNoOutline}>
                        <X size={20} color={tokens.textMuted} />
                      </Pressable>
                    </View>
                    <View style={{ gap: 8 }}>
                      {cfg.options.map((opt) => {
                        const active = opt.value === cfg.current;
                        return (
                          <Pressable
                            key={opt.value}
                            onPress={() => {
                              cfg.onSelect(opt.value);
                              setSheet(null);
                            }}
                            style={[
                              styles.modalOpt,
                              webNoOutline,
                              {
                                backgroundColor: active ? tokens.lavenderBg : tokens.tileBg,
                                borderColor: active ? tokens.primary : tokens.surfaceBorder,
                              },
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <Text
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: "700",
                                  color: active ? tokens.primary : tokens.textPrimary,
                                }}
                              >
                                {opt.value}
                              </Text>
                              {opt.desc ? (
                                <Text
                                  style={{
                                    fontSize: 11.5,
                                    color: tokens.textMuted,
                                    marginTop: 2,
                                  }}
                                >
                                  {opt.desc}
                                </Text>
                              ) : null}
                            </View>
                            {active ? <CheckCircle2 size={18} color={tokens.primary} /> : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                );
              })()
            ) : null}

            {sheet === "workingDays" ? (
              <>
                <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
                  <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>Working Days</Text>
                  <Pressable onPress={() => setSheet(null)} style={webNoOutline}>
                    <X size={20} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <View style={{ gap: 7 }}>
                  {ALL_WEEK_DAYS.map((day) => {
                    const checked = draftDays.includes(day);
                    return (
                      <Pressable
                        key={day}
                        onPress={() =>
                          setDraftDays((prev) =>
                            prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
                          )
                        }
                        style={[
                          styles.dayRow,
                          webNoOutline,
                          {
                            backgroundColor: checked ? tokens.lavenderBg : tokens.tileBg,
                            borderColor: checked ? tokens.primary : tokens.surfaceBorder,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 13.5,
                            fontWeight: "700",
                            color: checked ? tokens.primary : tokens.textPrimary,
                          }}
                        >
                          {day}
                        </Text>
                        <View
                          style={[
                            styles.dayCheckbox,
                            {
                              borderColor: checked ? tokens.primary : tokens.surfaceBorder,
                              backgroundColor: checked ? tokens.primary : "transparent",
                            },
                          ]}
                        >
                          {checked ? <Check size={12} color="#FFFFFF" /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.sheetFooter}>
                  <Pressable
                    onPress={() => setSheet(null)}
                    style={[
                      styles.sheetCancelBtn,
                      webNoOutline,
                      { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                      {t("common.cancel")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      if (draftDays.length === 0) {
                        setToastMsg("Select at least one working day");
                        return;
                      }
                      const ordered = ALL_WEEK_DAYS.filter((d) => draftDays.includes(d));
                      updatePrefs(
                        { workingDays: ordered },
                        `Working days updated (${formatWorkingDaysLabel(ordered)})`,
                      );
                      setSheet(null);
                    }}
                    style={[styles.sheetApplyBtn, webNoOutline, { backgroundColor: tokens.deepPurple }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>Apply</Text>
                  </Pressable>
                </View>
              </>
            ) : null}

            {sheet === "clearCache" ? (
              <>
                <View style={[styles.modalHeader, { borderBottomColor: tokens.surfaceBorder }]}>
                  <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                    Clear Local Cache?
                  </Text>
                  <Pressable onPress={() => setSheet(null)} style={webNoOutline}>
                    <X size={20} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <Text style={{ fontSize: 13, lineHeight: 19, color: tokens.textMuted }}>
                  Temporary cached attendance data will be removed from this device. Saved server
                  records and unsynchronized offline changes will be preserved.
                </Text>

                <View style={styles.sheetFooter}>
                  <Pressable
                    onPress={() => setSheet(null)}
                    style={[
                      styles.sheetCancelBtn,
                      webNoOutline,
                      { backgroundColor: tokens.tileBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                      {t("common.cancel")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleConfirmClearCache()}
                    style={[styles.sheetApplyBtn, webNoOutline, { backgroundColor: tokens.deepPurple }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                      Clear Cache
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  tabShell: {
    position: "relative",
    zIndex: 30,
    borderRadius: 18,
    borderWidth: 1,
    padding: 4,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 6,
  },
  tabScroll: { flexDirection: "row", alignItems: "center", gap: 4 },
  tabActiveGrad: { borderRadius: 13, paddingHorizontal: 14, paddingVertical: 8 },
  tabTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  tabIdleBtn: { borderRadius: 13, paddingHorizontal: 11, paddingVertical: 8 },
  tabTextIdle: { fontSize: 12, fontWeight: "700" },
  toastBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  cardBox: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 10,
    marginBottom: 4,
    borderBottomWidth: 1,
  },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  rowItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 12,
  },
  rowDivider: { height: 1 },
  rowIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  rowCopy: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 13.5, fontWeight: "700" },
  rowSub: { fontSize: 11.5, marginTop: 2, lineHeight: 15 },
  valuePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  valuePillText: { fontSize: 12, fontWeight: "700" },
  outlineActionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  outlineActionText: { fontSize: 12, fontWeight: "700" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.45)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 16, fontWeight: "800" },
  modalOpt: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dayRow: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dayCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetFooter: { flexDirection: "row", gap: 10, marginTop: 4 },
  sheetCancelBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetApplyBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
