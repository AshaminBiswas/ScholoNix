import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  BookOpen,
  Bus,
  Calendar,
  CalendarCheck,
  CalendarX,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Download,
  FileText,
  Hourglass,
  Info,
  MapPin,
  Paperclip,
  RefreshCw,
  Shield,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type DutyAssignmentDTO,
  type DutyRangeMode,
  type DutyRosterWorkspaceDTO,
} from "@scholonix/mobile-shared";

export interface TeacherDutyRosterViewProps {
  mode: "light" | "dark";
  workspace: DutyRosterWorkspaceDTO | null;
  loading?: boolean;
  refreshing?: boolean;
  errorText?: string | null;
  filters: {
    category: string;
    teacher: string;
    status: string;
    range: DutyRangeMode;
    weekDate: string;
    startDate: string;
    endDate: string;
    page: number;
    pageSize: number;
  };
  onChangeFilters: (patch: Partial<TeacherDutyRosterViewProps["filters"]>) => void;
  onBack: () => void;
  onRefresh: () => void;
  onOpenAssetUrl: (url: string) => void;
}

const DUTY_CATEGORIES = [
  "all",
  "Assembly Duty",
  "Examination Duty",
  "Transport Duty",
  "Discipline Duty",
  "Campus Supervision",
  "Event Duty",
  "Library Duty",
  "Break Supervision",
  "Substitution Duty",
  "Other Duties",
];

const DUTY_STATUSES = [
  "all",
  "Scheduled",
  "In Progress",
  "Completed",
  "Upcoming",
  "Pending",
  "Cancelled",
];

const RANGE_OPTIONS: Array<{ value: DutyRangeMode; label: string }> = [
  { value: "this-week", label: "This Week" },
  { value: "this-month", label: "This Month" },
  { value: "custom", label: "Custom Date Range" },
  { value: "all", label: "All Dates" },
];

function shiftIsoDays(iso: string, delta: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`) : new Date();
  base.setUTCDate(base.getUTCDate() + delta);
  return base.toISOString().slice(0, 10);
}

export function TeacherDutyRosterView(props: TeacherDutyRosterViewProps) {
  const { mode, workspace, loading, refreshing, errorText, filters } = props;
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [activeTab, setActiveTab] = useState<"my" | "all">("all");
  const [weekDrawerOpen, setWeekDrawerOpen] = useState(false);
  const [selectedDuty, setSelectedDuty] = useState<DutyAssignmentDTO | null>(null);
  const [pickerModal, setPickerModal] = useState<null | "category" | "teacher" | "status" | "range">(null);

  const catIcon = (category: string) => {
    const c = category.toLowerCase();
    if (c.includes("assembly")) return { Icon: Users, bg: tokens.lavenderBg, fg: tokens.primary };
    if (c.includes("exam")) return { Icon: BookOpen, bg: tokens.blueTintBg, fg: tokens.blueTintText };
    if (c.includes("transport")) return { Icon: Bus, bg: tokens.successTintBg, fg: tokens.successTintText };
    if (c.includes("discipline") || c.includes("supervision")) return { Icon: Shield, bg: tokens.pinkTintBg, fg: tokens.pinkTintText };
    if (c.includes("event")) return { Icon: Calendar, bg: tokens.warningTintBg, fg: tokens.warningTintText };
    if (c.includes("library")) return { Icon: BookOpen, bg: tokens.lavenderBg, fg: tokens.primary };
    if (c.includes("break")) return { Icon: Coffee, bg: tokens.warningTintBg, fg: tokens.warningTintText };
    if (c.includes("substitution")) return { Icon: RefreshCw, bg: tokens.blueTintBg, fg: tokens.blueTintText };
    return { Icon: FileText, bg: tokens.canvasBg, fg: tokens.textSecondary };
  };

  const statusVisual = (status: string) => {
    if (status === "In Progress") return { bg: tokens.successTintBg, fg: tokens.successTintText };
    if (status === "Completed") return { bg: tokens.successTintBg, fg: tokens.successTintText };
    if (status === "Upcoming") return { bg: tokens.warningTintBg, fg: tokens.warningTintText };
    if (status === "Pending") return { bg: tokens.lavenderBg, fg: tokens.primary };
    if (status === "Cancelled") return { bg: tokens.pinkTintBg, fg: tokens.pinkTintText };
    return { bg: tokens.blueTintBg, fg: tokens.blueTintText };
  };

  const dayTones = [
    { bg: tokens.lavenderBg, fg: tokens.primary },
    { bg: tokens.blueTintBg, fg: tokens.blueTintText },
    { bg: tokens.successTintBg, fg: tokens.successTintText },
    { bg: tokens.warningTintBg, fg: tokens.warningTintText },
    { bg: tokens.pinkTintBg, fg: tokens.pinkTintText },
  ];

  const todayDuties = workspace?.todayDuties ?? [];
  const weeklyDuties = workspace?.weeklyDuties ?? [];
  const allDuties = workspace?.allDuties ?? [];
  const summary = workspace?.summary ?? { total: 0, completed: 0, upcoming: 0, pending: 0 };
  const pagination = workspace?.pagination ?? { page: 1, pageSize: 7, total: 0, totalPages: 1 };
  const startIdx = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
  const endIdx = Math.min(pagination.page * pagination.pageSize, pagination.total);

  const pickerOptions: Array<{ value: string; label: string }> =
    pickerModal === "category"
      ? DUTY_CATEGORIES.map((c) => ({ value: c, label: c === "all" ? "All Categories" : c }))
      : pickerModal === "status"
        ? DUTY_STATUSES.map((s) => ({ value: s, label: s === "all" ? "All Status" : s }))
        : pickerModal === "teacher"
          ? [
              { value: "all", label: "All Teachers" },
              ...(workspace?.teacherOptions ?? []).map((n) => ({ value: n, label: n })),
            ]
          : RANGE_OPTIONS;

  return (
    <View style={[styles.container, { backgroundColor: tokens.canvasBg }]}>
      {/* Gradient Hero Header — Parent App Exact, NO negative margin overlap */}
      <LinearGradient
        colors={["#080B63", "#1535D9", "#6815F5"]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroRow}>
          <View style={styles.heroIconBox}>
            <CalendarCheck size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={styles.heroTitle}>
              {t("dutyRoster.title", "Duty Roster")}
            </Text>
            <Text numberOfLines={1} style={styles.heroSub}>
              {t("dutyRoster.subtitle", "View your assigned school duties")}
            </Text>
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={props.onRefresh}
            tintColor={tokens.primary}
            colors={[tokens.primary]}
          />
        }
      >
        {/* Segmented 2-Tab Navigation */}
        <View
          style={[
            styles.tabShell,
            { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
          ]}
        >
          {(
            [
              { key: "my", label: t("dutyRoster.tabMy", "My Duty Roster"), Icon: Calendar },
              { key: "all", label: t("dutyRoster.tabAll", "All Duties"), Icon: Users },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            const TabIcon = tab.Icon;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveTab(tab.key)}
                style={{ flex: 1 }}
              >
                {active ? (
                  <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.tabBtn}>
                    <TabIcon size={15} color="#FFFFFF" />
                    <Text style={styles.tabTextActive}>{tab.label}</Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.tabBtn}>
                    <TabIcon size={15} color={tokens.primary} />
                    <Text style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                      {tab.label}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Read-only notice for teachers */}
        <View
          style={[
            styles.infoStrip,
            { backgroundColor: tokens.blueTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Info size={15} color={tokens.blueTintText} />
          <Text style={{ flex: 1, fontSize: 11.5, fontWeight: "600", color: tokens.blueTintText }}>
            {t(
              "dutyRoster.readOnlyHint",
              "Duty assignments are managed by School Admin / Principal and are read-only for teachers.",
            )}
          </Text>
        </View>

        {errorText ? (
          <View
            style={[
              styles.banner,
              { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintText + "35" },
            ]}
          >
            <Text style={{ flex: 1, color: tokens.pinkTintText, fontSize: 12, fontWeight: "600" }}>
              {errorText}
            </Text>
            <Pressable
              onPress={props.onRefresh}
              style={[styles.retryBtn, { backgroundColor: tokens.surfaceCard }]}
            >
              <Text style={{ color: tokens.pinkTintText, fontSize: 11.5, fontWeight: "700" }}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : null}

        {activeTab === "my" ? (
          <>
            {/* Today's Duty */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Calendar size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {t("dutyRoster.todayTitle", "Today's Duty")}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                  {workspace?.todayDate || ""}
                </Text>
              </View>

              {todayDuties.length === 0 ? (
                <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                  No duties scheduled for you today.
                </Text>
              ) : (
                todayDuties.map((d) => {
                  const st = statusVisual(d.status);
                  return (
                    <Pressable
                      key={d.id}
                      onPress={() => setSelectedDuty(d)}
                      style={[
                        styles.todayCard,
                        { backgroundColor: tokens.successTintBg, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={[styles.iconBox, { backgroundColor: tokens.surfaceCard }]}>
                        <Shield size={20} color={tokens.successTintText} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                        <View style={styles.rowBetween}>
                          <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.textPrimary, flex: 1 }]}>
                            {d.title}
                          </Text>
                          <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                            <Text style={{ color: st.fg, fontSize: 10.5, fontWeight: "700" }}>
                              {d.status}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 11.5, color: tokens.textSecondary }}>
                          {d.location}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: tokens.textSecondary }}>
                          {d.timeLabel}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>

            {/* This Week's Roster */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <CalendarCheck size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {t("dutyRoster.weekTitle", "This Week's Roster")}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setWeekDrawerOpen((o) => !o)}
                  style={[
                    styles.weekBtn,
                    { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.textPrimary }}>
                    {workspace?.week.label || "Select Week"}
                  </Text>
                </Pressable>
              </View>

              {weekDrawerOpen ? (
                <View
                  style={[
                    styles.weekDrawer,
                    { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Pressable
                    accessibilityLabel="Previous week"
                    onPress={() =>
                      props.onChangeFilters({
                        weekDate: shiftIsoDays(
                          filters.weekDate || workspace?.todayDate || "2026-12-23",
                          -7,
                        ),
                      })
                    }
                    style={[styles.pageBtn, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
                  >
                    <ChevronLeft size={16} color={tokens.textPrimary} />
                  </Pressable>
                  <TextInput
                    value={filters.weekDate || workspace?.week.startDate || ""}
                    onChangeText={(val) => props.onChangeFilters({ weekDate: val })}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={tokens.textSecondary}
                    style={[
                      styles.dateInput,
                      {
                        flex: 1,
                        backgroundColor: tokens.surfaceCard,
                        borderColor: tokens.surfaceBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                  <Pressable
                    accessibilityLabel="Next week"
                    onPress={() =>
                      props.onChangeFilters({
                        weekDate: shiftIsoDays(
                          filters.weekDate || workspace?.todayDate || "2026-12-23",
                          7,
                        ),
                      })
                    }
                    style={[styles.pageBtn, { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder }]}
                  >
                    <ChevronRight size={16} color={tokens.textPrimary} />
                  </Pressable>
                </View>
              ) : null}

              {loading && !workspace ? (
                <ActivityIndicator color={tokens.primary} style={{ marginVertical: 14 }} />
              ) : weeklyDuties.length === 0 ? (
                <View style={[styles.emptyBox, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}>
                  <CalendarX size={20} color={tokens.primary} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                    {t("dutyRoster.noWeekDuties", "No duties scheduled for this week")}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {weeklyDuties.map((item, idx) => {
                    const tone = dayTones[idx % dayTones.length]!;
                    const st = statusVisual(item.status);
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => setSelectedDuty(item)}
                        style={[
                          styles.weekRow,
                          { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <View style={[styles.dayBadge, { backgroundColor: tone.bg }]}>
                          <Text style={{ fontSize: 11, fontWeight: "800", color: tone.fg }}>
                            {item.dayShort}
                          </Text>
                          <Text style={{ fontSize: 9.5, fontWeight: "600", color: tokens.textSecondary }}>
                            {item.dateShort}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                            {item.title}
                          </Text>
                          <Text numberOfLines={1} style={{ fontSize: 11, color: tokens.textSecondary }}>
                            {item.location} • {item.timeLabel}
                          </Text>
                        </View>
                        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                          <Text style={{ color: st.fg, fontSize: 10, fontWeight: "700" }}>
                            {item.status}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Duty Summary (This Month) */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <BarChart3 size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("dutyRoster.summaryTitle", "Duty Summary")}{" "}
                  <Text style={{ fontSize: 12, fontWeight: "500", color: tokens.textSecondary }}>
                    (This Month)
                  </Text>
                </Text>
              </View>
              <View style={styles.statsGrid}>
                {[
                  { label: t("dutyRoster.totalDuties", "Total Duties"), val: summary.total, bg: tokens.blueTintBg, fg: tokens.blueTintText, Icon: Calendar },
                  { label: t("dutyRoster.completed", "Completed"), val: summary.completed, bg: tokens.successTintBg, fg: tokens.successTintText, Icon: CheckCircle2 },
                  { label: t("dutyRoster.upcoming", "Upcoming"), val: summary.upcoming, bg: tokens.warningTintBg, fg: tokens.warningTintText, Icon: Clock },
                  { label: t("dutyRoster.pending", "Pending"), val: summary.pending, bg: tokens.lavenderBg, fg: tokens.primary, Icon: Hourglass },
                ].map((s) => {
                  const StatIcon = s.Icon;
                  return (
                    <View
                      key={s.label}
                      style={[
                        styles.statTile,
                        { backgroundColor: s.bg, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <StatIcon size={16} color={s.fg} />
                      <Text style={[styles.statVal, { color: s.fg }]}>{s.val}</Text>
                      <Text numberOfLines={1} style={[styles.statLabel, { color: tokens.textSecondary }]}>
                        {s.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </>
        ) : (
          /* ALL DUTIES TAB */
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("dutyRoster.tabAll", "All Duties")}
                </Text>
                <Text style={{ fontSize: 11.5, color: tokens.textSecondary }}>
                  {t("dutyRoster.allSubtitle", "View all duty assignments in the school")}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Refresh duties"
                onPress={props.onRefresh}
                style={[styles.pageBtn, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}
              >
                <RefreshCw size={14} color={tokens.primary} />
              </Pressable>
            </View>

            {/* 3 Filter Dropdowns */}
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Pressable
                onPress={() => setPickerModal("category")}
                style={[styles.filterPill, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}
              >
                <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "600", color: tokens.textPrimary }}>
                  {filters.category === "all" ? "All Categories" : filters.category}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPickerModal("teacher")}
                style={[styles.filterPill, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}
              >
                <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "600", color: tokens.textPrimary }}>
                  {filters.teacher === "all" ? "All Teachers" : filters.teacher}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPickerModal("status")}
                style={[styles.filterPill, { flex: 0.9, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}
              >
                <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "600", color: tokens.textPrimary }}>
                  {filters.status === "all" ? "All Status" : filters.status}
                </Text>
              </Pressable>
            </View>

            {/* Range Selector */}
            <Pressable
              onPress={() => setPickerModal("range")}
              style={[styles.rangeSelect, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}
            >
              <Calendar size={14} color={tokens.primary} />
              <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.textPrimary, flex: 1 }}>
                {RANGE_OPTIONS.find((r) => r.value === filters.range)?.label || "This Week"}
                {filters.range === "this-week" && workspace?.week.label
                  ? ` (${workspace.week.label})`
                  : ""}
              </Text>
            </Pressable>

            {filters.range === "custom" ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={filters.startDate}
                  onChangeText={(val) => props.onChangeFilters({ startDate: val, page: 1 })}
                  placeholder="Start YYYY-MM-DD"
                  placeholderTextColor={tokens.textSecondary}
                  style={[styles.dateInput, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                />
                <TextInput
                  value={filters.endDate}
                  onChangeText={(val) => props.onChangeFilters({ endDate: val, page: 1 })}
                  placeholder="End YYYY-MM-DD"
                  placeholderTextColor={tokens.textSecondary}
                  style={[styles.dateInput, { flex: 1, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, color: tokens.textPrimary }]}
                />
              </View>
            ) : null}

            {loading && !workspace ? (
              <ActivityIndicator color={tokens.primary} style={{ marginVertical: 18 }} />
            ) : allDuties.length === 0 ? (
              <View style={[styles.emptyBox, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}>
                <CalendarX size={20} color={tokens.primary} />
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("dutyRoster.noAllDuties", "No duty assignments found.")}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {allDuties.map((item) => {
                  const ci = catIcon(item.category);
                  const CatIcon = ci.Icon;
                  const st = statusVisual(item.status);
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => setSelectedDuty(item)}
                      style={[
                        styles.dutyCard,
                        { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={[styles.iconBox, { backgroundColor: ci.bg }]}>
                        <CatIcon size={18} color={ci.fg} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                        <View style={styles.rowBetween}>
                          <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.textPrimary, flex: 1 }]}>
                            {item.title}
                          </Text>
                          <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                            <Text style={{ color: st.fg, fontSize: 10, fontWeight: "700" }}>
                              {item.status}
                            </Text>
                          </View>
                        </View>
                        <View style={{ flexDirection: "row", gap: 8 }}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text numberOfLines={1} style={{ fontSize: 11, color: tokens.textSecondary }}>
                              {item.fullDate}
                            </Text>
                            <Text numberOfLines={1} style={{ fontSize: 11, color: tokens.textSecondary }}>
                              {item.timeLabel}
                            </Text>
                          </View>
                          <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: tokens.surfaceBorder, paddingLeft: 8, gap: 2 }}>
                            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "600", color: tokens.textPrimary }}>
                              {item.teacherName}
                            </Text>
                            <Text numberOfLines={1} style={{ fontSize: 11, color: tokens.textSecondary }}>
                              {item.location}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <ChevronRight size={16} color={tokens.textSecondary} />
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Pagination Bar */}
            {pagination.total > 0 ? (
              <View style={styles.paginationRow}>
                <Text style={{ fontSize: 11.5, color: tokens.textSecondary }}>
                  Showing {startIdx} – {endIdx} of {pagination.total}
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Pressable
                    disabled={pagination.page <= 1}
                    onPress={() => props.onChangeFilters({ page: Math.max(1, pagination.page - 1) })}
                    style={[styles.pageBtn, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, opacity: pagination.page <= 1 ? 0.4 : 1 }]}
                  >
                    <ChevronLeft size={14} color={tokens.textPrimary} />
                  </Pressable>
                  <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.pageBtnActive}>
                    <Text style={{ color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" }}>
                      {pagination.page}
                    </Text>
                  </LinearGradient>
                  <Pressable
                    disabled={pagination.page >= pagination.totalPages}
                    onPress={() =>
                      props.onChangeFilters({
                        page: Math.min(pagination.totalPages, pagination.page + 1),
                      })
                    }
                    style={[styles.pageBtn, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, opacity: pagination.page >= pagination.totalPages ? 0.4 : 1 }]}
                  >
                    <ChevronRight size={14} color={tokens.textPrimary} />
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Duty Details Bottom Sheet */}
      <Modal visible={Boolean(selectedDuty)} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          {selectedDuty ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, gap: 10 },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                    {selectedDuty.referenceCode}
                  </Text>
                  <Text style={[styles.detailTitle, { color: tokens.textPrimary }]}>
                    {selectedDuty.title}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedDuty(null)}>
                  <X size={20} color={tokens.textSecondary} />
                </Pressable>
              </View>

              <View style={{ flexDirection: "row", gap: 6 }}>
                <View style={[styles.statusPill, { backgroundColor: tokens.lavenderBg }]}>
                  <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "700" }}>
                    {selectedDuty.category}
                  </Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: statusVisual(selectedDuty.status).bg }]}>
                  <Text style={{ color: statusVisual(selectedDuty.status).fg, fontSize: 11, fontWeight: "700" }}>
                    {selectedDuty.status}
                  </Text>
                </View>
              </View>

              <View style={styles.grid2}>
                <View style={[styles.attrBox, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}>
                  <Text style={{ fontSize: 11, color: tokens.textSecondary }}>Assigned Teacher</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                    {selectedDuty.teacherName}
                  </Text>
                </View>
                <View style={[styles.attrBox, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}>
                  <Text style={{ fontSize: 11, color: tokens.textSecondary }}>Assigned By</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                    {selectedDuty.assignedByName}
                  </Text>
                </View>
              </View>
              <View style={styles.grid2}>
                <View style={[styles.attrBox, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}>
                  <Text style={{ fontSize: 11, color: tokens.textSecondary }}>Duty Date</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                    {selectedDuty.fullDate}
                  </Text>
                </View>
                <View style={[styles.attrBox, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}>
                  <Text style={{ fontSize: 11, color: tokens.textSecondary }}>Scheduled Time</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                    {selectedDuty.timeLabel}
                  </Text>
                </View>
              </View>

              <View style={[styles.detailSection, { backgroundColor: tokens.blueTintBg }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <MapPin size={14} color={tokens.blueTintText} />
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.blueTintText }}>
                    Location & Post Details
                  </Text>
                </View>
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                  {selectedDuty.locationDetail}
                </Text>
              </View>

              {selectedDuty.instructions ? (
                <View style={[styles.detailSection, { backgroundColor: tokens.warningTintBg }]}>
                  <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.warningTintText }}>
                    Instructions & Responsibilities
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.textPrimary }}>
                    {selectedDuty.instructions}
                  </Text>
                </View>
              ) : null}

              <View style={[styles.detailSection, { backgroundColor: tokens.canvasBg, borderWidth: 1, borderColor: tokens.surfaceBorder }]}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.textSecondary }}>
                  Additional Remarks
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                  {selectedDuty.remarks}
                </Text>
              </View>

              {selectedDuty.attachment ? (
                <Pressable
                  onPress={() => props.onOpenAssetUrl(selectedDuty.attachment!.downloadUrl)}
                  style={[styles.attRow, { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder }]}
                >
                  <Paperclip size={15} color={tokens.primary} />
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 12, fontWeight: "600", color: tokens.textPrimary }}>
                    {selectedDuty.attachment.fileName}
                  </Text>
                  <Download size={15} color={tokens.primary} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Filter Picker Sheet */}
      <Modal visible={Boolean(pickerModal)} transparent animationType="slide">
        <Pressable style={styles.sheetBackdrop} onPress={() => setPickerModal(null)}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, maxHeight: "72%" },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Select Filter</Text>
              <Pressable onPress={() => setPickerModal(null)}>
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>
            <ScrollView>
              {pickerOptions.map((opt) => (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    if (pickerModal === "category") props.onChangeFilters({ category: opt.value, page: 1 });
                    else if (pickerModal === "teacher") props.onChangeFilters({ teacher: opt.value, page: 1 });
                    else if (pickerModal === "status") props.onChangeFilters({ status: opt.value, page: 1 });
                    else if (pickerModal === "range") props.onChangeFilters({ range: opt.value as DutyRangeMode, page: 1 });
                    setPickerModal(null);
                  }}
                  style={[styles.optionRow, { borderBottomColor: tokens.surfaceBorder }]}
                >
                  <Text style={{ fontSize: 13.5, fontWeight: "600", color: tokens.textPrimary }}>
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: {
    paddingTop: Platform.OS === "ios" ? 54 : 18,
    paddingBottom: 20,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    zIndex: 1,
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.92)", fontSize: 12, marginTop: 2 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 112,
    gap: 12,
  },
  tabShell: {
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: 1,
    padding: 5,
    gap: 6,
  },
  tabBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  tabTextActive: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  tabTextIdle: { fontSize: 12.5, fontWeight: "600" },
  infoStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  retryBtn: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  detailTitle: { fontSize: 18, fontWeight: "800" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  todayCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 13.5, fontWeight: "700" },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  weekBtn: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  weekDrawer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 8,
  },
  dateInput: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
  },
  weekRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  dayBadge: {
    width: 48,
    borderRadius: 10,
    paddingVertical: 6,
    alignItems: "center",
  },
  statsGrid: { flexDirection: "row", gap: 6 },
  statTile: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 3,
  },
  statVal: { fontSize: 15, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "600", textAlign: "center" },
  filterPill: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: "center",
  },
  rangeSelect: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  dutyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 6,
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  pageBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageBtnActive: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(23,23,46,0.45)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    padding: 18,
  },
  grid2: { flexDirection: "row", gap: 8 },
  attrBox: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  detailSection: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  attRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  optionRow: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
