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
  AlertCircle,
  BarChart3,
  Briefcase,
  Calendar,
  CalendarCheck,
  CalendarX,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Hourglass,
  Paperclip,
  Percent,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  type TeacherLeaveAttachmentItem,
  type TeacherLeaveDurationOption,
  type TeacherLeaveHistoryRecordDTO,
  type TeacherLeaveSessionFilter,
  type TeacherLeaveWorkspaceDTO,
} from "@scholonix/mobile-shared";

export type TeacherLeavePortalTab = "apply" | "history";

export interface TeacherLeavePortalSubmitInput {
  leaveType: string;
  durationOption: TeacherLeaveDurationOption;
  fromDate: string;
  toDate: string;
  reason: string;
  attachments: TeacherLeaveAttachmentItem[];
}

export interface TeacherLeavePortalViewProps {
  mode: "light" | "dark";
  workspace: TeacherLeaveWorkspaceDTO | null;
  loading?: boolean;
  refreshing?: boolean;
  errorText?: string | null;
  filters: {
    leaveType: string;
    status: string;
    session: TeacherLeaveSessionFilter;
    page: number;
    pageSize: number;
  };
  onChangeFilters: (patch: Partial<TeacherLeavePortalViewProps["filters"]>) => void;
  onBack: () => void;
  onRefresh: () => void;
  onUploadAttachment: () => Promise<TeacherLeaveAttachmentItem | null>;
  onSubmitLeave: (payload: TeacherLeavePortalSubmitInput) => Promise<void>;
  onWithdrawLeave: (requestId: string) => Promise<void>;
  onRequestCancellation: (requestId: string, reason: string) => Promise<void>;
  onOpenAssetUrl: (url: string) => void;
}

const LEAVE_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "CASUAL", label: "Casual Leave" },
  { value: "MEDICAL", label: "Medical Leave" },
  { value: "EARNED", label: "Earned Leave" },
  { value: "EMERGENCY", label: "Emergency Leave" },
  { value: "OTHER", label: "Other" },
];

const DURATION_OPTIONS: Array<{ value: TeacherLeaveDurationOption; label: string }> = [
  { value: "FULL_DAY", label: "Full Day" },
  { value: "HALF_DAY_FIRST", label: "Half Day (First Half)" },
  { value: "HALF_DAY_SECOND", label: "Half Day (Second Half)" },
  { value: "MULTIPLE_DAYS", label: "Multiple Days" },
];

const STATUS_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All Status" },
  { value: "APPROVED", label: "Approved" },
  { value: "PENDING", label: "Pending" },
  { value: "REJECTED", label: "Rejected" },
  { value: "CANCELLED", label: "Cancelled" },
];

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateRange(from?: string, to?: string): string {
  if (!from) return "—";
  const fmt = (iso: string) => {
    const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  };
  if (!to || to === from) return fmt(from);
  return `${fmt(from)} – ${fmt(to)}`;
}

export function TeacherLeavePortalView(props: TeacherLeavePortalViewProps) {
  const { mode, workspace, loading, refreshing, errorText, filters } = props;
  const { t } = useTranslation();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);

  const [activeTab, setActiveTab] = useState<TeacherLeavePortalTab>("apply");

  // Form state
  const [leaveType, setLeaveType] = useState("");
  const [durationOption, setDurationOption] = useState<TeacherLeaveDurationOption | "">("");
  const [fromDate, setFromDate] = useState(todayIso());
  const [toDate, setToDate] = useState(todayIso());
  const [reason, setReason] = useState("");
  const [attachment, setAttachment] = useState<TeacherLeaveAttachmentItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Feedback & Modals
  const [formError, setFormError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<TeacherLeaveHistoryRecordDTO | null>(null);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [pickerModal, setPickerModal] = useState<
    | null
    | "formType"
    | "formDuration"
    | "filterType"
    | "filterStatus"
    | "filterSession"
  >(null);

  const kpis = workspace?.kpis ?? {
    totalLeave: 0,
    availed: 0,
    pending: 0,
    remaining: 0,
    utilizedPct: 0,
    sessionLabel: "2026 – 2027",
  };
  const recent = workspace?.recentRequests ?? [];
  const items = workspace?.items ?? [];
  const pagination = workspace?.pagination ?? { page: 1, pageSize: 5, total: 0, totalPages: 1 };

  const statusVisual = (status: string) => {
    if (status === "APPROVED") {
      return {
        label: "Approved",
        bg: tokens.successTintBg,
        fg: tokens.successTintText,
        iconBg: tokens.blueTintBg,
        iconFg: tokens.blueTintText,
        Icon: CheckCircle2,
      };
    }
    if (status === "REJECTED") {
      return {
        label: "Rejected",
        bg: tokens.pinkTintBg,
        fg: tokens.pinkTintText,
        iconBg: tokens.pinkTintBg,
        iconFg: tokens.pinkTintText,
        Icon: XCircle,
      };
    }
    if (status === "CANCELLED" || status === "WITHDRAWN") {
      return {
        label: status === "WITHDRAWN" ? "Withdrawn" : "Cancelled",
        bg: tokens.canvasBg,
        fg: tokens.textSecondary,
        iconBg: tokens.canvasBg,
        iconFg: tokens.textSecondary,
        Icon: CalendarX,
      };
    }
    if (status === "CANCEL_REQUESTED") {
      return {
        label: "Cancel Pending",
        bg: tokens.lavenderBg,
        fg: tokens.primary,
        iconBg: tokens.lavenderBg,
        iconFg: tokens.primary,
        Icon: Hourglass,
      };
    }
    return {
      label: "Pending",
      bg: tokens.warningTintBg,
      fg: tokens.warningTintText,
      iconBg: tokens.warningTintBg,
      iconFg: tokens.warningTintText,
      Icon: Hourglass,
    };
  };

  const resetForm = () => {
    setLeaveType("");
    setDurationOption("");
    const today = todayIso();
    setFromDate(today);
    setToDate(today);
    setReason("");
    setAttachment(null);
    setFormError(null);
  };

  const handleSelectDuration = (val: TeacherLeaveDurationOption) => {
    setDurationOption(val);
    if (
      (val === "FULL_DAY" || val === "HALF_DAY_FIRST" || val === "HALF_DAY_SECOND") &&
      fromDate
    ) {
      setToDate(fromDate);
    }
  };

  const handleFromDateChange = (val: string) => {
    setFromDate(val);
    if (
      durationOption === "FULL_DAY" ||
      durationOption === "HALF_DAY_FIRST" ||
      durationOption === "HALF_DAY_SECOND" ||
      (toDate && val && toDate < val)
    ) {
      setToDate(val);
    }
  };

  const handlePickAttachment = async () => {
    setFormError(null);
    setUploading(true);
    try {
      const uploaded = await props.onUploadAttachment();
      if (uploaded) {
        if (uploaded.fileSizeBytes > 5 * 1024 * 1024) {
          setFormError("Attachment exceeds the 5 MB size limit.");
          return;
        }
        setAttachment(uploaded);
      }
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Invalid file format. Please upload a PDF, JPG, or PNG file (Max 5 MB).",
      );
    } finally {
      setUploading(false);
    }
  };

  const handleValidateAndConfirm = () => {
    setFormError(null);
    if (!leaveType) return setFormError("Please select a Leave Type.");
    if (!durationOption) return setFormError("Please select a Duration.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
      return setFormError("Please enter a valid From Date (YYYY-MM-DD).");
    }
    const effectiveTo =
      durationOption === "HALF_DAY_FIRST" || durationOption === "HALF_DAY_SECOND"
        ? fromDate
        : toDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveTo)) {
      return setFormError("Please enter a valid To Date (YYYY-MM-DD).");
    }
    if (effectiveTo < fromDate) {
      return setFormError("To Date cannot be earlier than From Date.");
    }
    if (reason.trim().length < 3) {
      return setFormError("Please enter a reason for your leave.");
    }
    setConfirmOpen(true);
  };

  const handleConfirmedSubmit = async () => {
    if (!durationOption || !leaveType) return;
    setConfirmOpen(false);
    setSubmitting(true);
    setFormError(null);
    try {
      await props.onSubmitLeave({
        leaveType,
        durationOption,
        fromDate,
        toDate:
          durationOption === "HALF_DAY_FIRST" || durationOption === "HALF_DAY_SECOND"
            ? fromDate
            : toDate,
        reason: reason.trim(),
        attachments: attachment ? [attachment] : [],
      });
      resetForm();
      setSuccessBanner(
        t(
          "teacherLeave.submittedBanner",
          "Leave application submitted successfully and sent to Principal / Authorized Admin for approval.",
        ),
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to submit leave request.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedTypeLabel =
    LEAVE_TYPE_OPTIONS.find((o) => o.value === leaveType)?.label || "Select Leave Type";
  const selectedDurationLabel =
    DURATION_OPTIONS.find((o) => o.value === durationOption)?.label || "Select Duration";
  const filterTypeLabel =
    filters.leaveType === "ALL"
      ? t("teacherLeave.allTypes", "All Leave Types")
      : LEAVE_TYPE_OPTIONS.find((o) => o.value === filters.leaveType)?.label || filters.leaveType;
  const filterStatusLabel =
    STATUS_FILTER_OPTIONS.find((o) => o.value === filters.status)?.label || "All Status";
  const filterSessionLabel =
    filters.session === "current"
      ? t("teacherLeave.thisSession", "This Session")
      : filters.session === "previous"
        ? t("teacherLeave.previousSession", "Previous Session")
        : t("teacherLeave.allSessions", "All Sessions");

  const startIdx = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
  const endIdx = Math.min(pagination.page * pagination.pageSize, pagination.total);

  const renderBalanceCard = () => (
    <Pressable
      onPress={() => setPolicyModalOpen(true)}
      accessibilityRole="button"
      accessibilityLabel="View leave balance breakdown and policy"
      style={[
        styles.card,
        { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
      ]}
    >
      <View style={styles.rowBetween}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <BarChart3 size={18} color={tokens.primary} />
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
            {t("teacherLeave.balanceTitle", "Leave Balance")}{" "}
            <Text style={{ fontSize: 12, fontWeight: "500", color: tokens.textSecondary }}>
              (This Session)
            </Text>
          </Text>
        </View>
        <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: "700" }}>Policy</Text>
      </View>

      <View style={styles.statsGrid}>
        <View
          style={[
            styles.statTile,
            { backgroundColor: tokens.blueTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Calendar size={17} color={tokens.blueTintText} />
          <Text style={[styles.statValue, { color: tokens.blueTintText }]}>{kpis.totalLeave}</Text>
          <Text numberOfLines={1} style={[styles.statLabel, { color: tokens.textSecondary }]}>
            {t("teacherLeave.totalLeave", "Total Leave")}
          </Text>
        </View>
        <View
          style={[
            styles.statTile,
            { backgroundColor: tokens.successTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <CheckCircle2 size={17} color={tokens.successTintText} />
          <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{kpis.availed}</Text>
          <Text numberOfLines={1} style={[styles.statLabel, { color: tokens.textSecondary }]}>
            {t("teacherLeave.availed", "Availed")}
          </Text>
        </View>
        <View
          style={[
            styles.statTile,
            { backgroundColor: tokens.warningTintBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Clock size={17} color={tokens.warningTintText} />
          <Text style={[styles.statValue, { color: tokens.warningTintText }]}>
            {kpis.remaining}
          </Text>
          <Text numberOfLines={1} style={[styles.statLabel, { color: tokens.textSecondary }]}>
            {t("teacherLeave.remaining", "Remaining")}
          </Text>
        </View>
        <View
          style={[
            styles.statTile,
            { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <Percent size={17} color={tokens.primary} />
          <Text style={[styles.statValue, { color: tokens.primary }]}>{kpis.utilizedPct}%</Text>
          <Text numberOfLines={1} style={[styles.statLabel, { color: tokens.textSecondary }]}>
            {t("teacherLeave.utilized", "Utilized")}
          </Text>
        </View>
      </View>
    </Pressable>
  );

  const pickerOptions: Array<{ value: string; label: string }> =
    pickerModal === "formType"
      ? LEAVE_TYPE_OPTIONS
      : pickerModal === "formDuration"
        ? DURATION_OPTIONS
        : pickerModal === "filterType"
          ? [{ value: "ALL", label: "All Leave Types" }, ...LEAVE_TYPE_OPTIONS]
          : pickerModal === "filterStatus"
            ? STATUS_FILTER_OPTIONS
            : [
                { value: "current", label: `This Session (${workspace?.currentSession || "2026 – 2027"})` },
                { value: "previous", label: `Previous Session (${workspace?.previousSession || "2025 – 2026"})` },
                { value: "all", label: "All Sessions" },
              ];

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
            {activeTab === "apply" ? (
              <Calendar size={22} color="#FFFFFF" />
            ) : (
              <CalendarCheck size={22} color="#FFFFFF" />
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={styles.heroTitle}>
              {activeTab === "apply"
                ? t("teacherLeave.title", "Leave Application")
                : t("teacherLeave.historyTitle", "My Leave")}
            </Text>
            <Text numberOfLines={1} style={styles.heroSub}>
              {activeTab === "apply"
                ? t("teacherLeave.subtitle", "Apply and manage your leave requests")
                : t("teacherLeave.historySubtitle", "Track and manage your leave applications")}
            </Text>
          </View>
          {workspace?.storage ? (
            <View style={styles.storageBadge}>
              <Text style={styles.storageBadgeText}>
                {workspace.storage.activeProvider.toUpperCase()}
              </Text>
            </View>
          ) : null}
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
              { key: "apply", label: t("teacherLeave.tabApply", "Apply Leave"), Icon: Send },
              {
                key: "history",
                label: t("teacherLeave.tabHistory", "My Leave History"),
                Icon: Clock,
              },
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
                  <LinearGradient
                    colors={["#A52BFF", "#6815F5", "#1535D9"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.tabBtn}
                  >
                    <TabIcon size={15} color="#FFFFFF" />
                    <Text style={styles.tabTextActive}>{tab.label}</Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.tabBtn}>
                    <TabIcon size={15} color={tokens.textSecondary} />
                    <Text style={[styles.tabTextIdle, { color: tokens.textPrimary }]}>
                      {tab.label}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Success Banner */}
        {successBanner ? (
          <View
            style={[
              styles.banner,
              { backgroundColor: tokens.successTintBg, borderColor: tokens.success + "40" },
            ]}
          >
            <CheckCircle2 size={18} color={tokens.successTintText} />
            <Text style={[styles.bannerText, { color: tokens.successTintText }]}>
              {successBanner}
            </Text>
            <Pressable
              accessibilityLabel="Dismiss notification"
              onPress={() => setSuccessBanner(null)}
            >
              <X size={16} color={tokens.successTintText} />
            </Pressable>
          </View>
        ) : null}

        {/* API Error Banner */}
        {errorText ? (
          <View
            style={[
              styles.banner,
              { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintText + "35" },
            ]}
          >
            <AlertCircle size={18} color={tokens.pinkTintText} />
            <Text style={[styles.bannerText, { color: tokens.pinkTintText }]}>{errorText}</Text>
          </View>
        ) : null}

        {/* Teacher-only Approval Route Hint */}
        <View
          style={[
            styles.infoStrip,
            { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
          ]}
        >
          <ShieldCheck size={15} color={tokens.primary} />
          <Text style={{ flex: 1, fontSize: 11.5, fontWeight: "600", color: tokens.textPrimary }}>
            Teacher-only portal: Submitted requests route directly to{" "}
            {workspace?.approvalTargets || "Principal / Authorized Admin"} for approval.
          </Text>
        </View>

        {activeTab === "apply" ? (
          <>
            {/* Leave Application Form Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Send size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("teacherLeave.title", "Leave Application")}
                </Text>
              </View>

              {formError ? (
                <View
                  style={[
                    styles.banner,
                    { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintText + "30" },
                  ]}
                >
                  <AlertCircle size={16} color={tokens.pinkTintText} />
                  <Text style={[styles.bannerText, { color: tokens.pinkTintText }]}>
                    {formError}
                  </Text>
                </View>
              ) : null}

              {/* Leave Type & Duration */}
              <View style={styles.grid2}>
                <View style={styles.fieldCol}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Leave Type <Text style={{ color: tokens.pinkTintText }}>*</Text>
                  </Text>
                  <Pressable
                    onPress={() => setPickerModal("formType")}
                    style={[
                      styles.selectInput,
                      { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: leaveType ? tokens.textPrimary : tokens.textSecondary,
                        fontSize: 12.5,
                        fontWeight: "600",
                      }}
                    >
                      {selectedTypeLabel}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.fieldCol}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Duration <Text style={{ color: tokens.pinkTintText }}>*</Text>
                  </Text>
                  <Pressable
                    onPress={() => setPickerModal("formDuration")}
                    style={[
                      styles.selectInput,
                      { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: durationOption ? tokens.textPrimary : tokens.textSecondary,
                        fontSize: 12.5,
                        fontWeight: "600",
                      }}
                    >
                      {selectedDurationLabel}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* From Date & To Date */}
              <View style={styles.grid2}>
                <View style={styles.fieldCol}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    From Date <Text style={{ color: tokens.pinkTintText }}>*</Text>
                  </Text>
                  <TextInput
                    value={fromDate}
                    onChangeText={handleFromDateChange}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={tokens.textSecondary}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: tokens.canvasBg,
                        borderColor: tokens.surfaceBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldCol}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    To Date <Text style={{ color: tokens.pinkTintText }}>*</Text>
                  </Text>
                  <TextInput
                    value={toDate}
                    editable={
                      durationOption !== "HALF_DAY_FIRST" && durationOption !== "HALF_DAY_SECOND"
                    }
                    onChangeText={setToDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={tokens.textSecondary}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: tokens.canvasBg,
                        borderColor: tokens.surfaceBorder,
                        color: tokens.textPrimary,
                        opacity:
                          durationOption === "HALF_DAY_FIRST" ||
                          durationOption === "HALF_DAY_SECOND"
                            ? 0.65
                            : 1,
                      },
                    ]}
                  />
                </View>
              </View>

              {/* Reason */}
              <View style={styles.fieldCol}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  Reason for Leave <Text style={{ color: tokens.pinkTintText }}>*</Text>
                </Text>
                <TextInput
                  value={reason}
                  onChangeText={(txt) => setReason(txt.slice(0, 300))}
                  placeholder="Enter the reason for your leave..."
                  placeholderTextColor={tokens.textSecondary}
                  multiline
                  maxLength={300}
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: tokens.canvasBg,
                      borderColor: tokens.surfaceBorder,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
                <Text
                  style={{
                    textAlign: "right",
                    fontSize: 11,
                    color: tokens.textSecondary,
                  }}
                >
                  {reason.length} / 300
                </Text>
              </View>

              {/* Attachment (Optional) */}
              <View style={styles.fieldCol}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  Attachment{" "}
                  <Text style={{ fontWeight: "500", color: tokens.textSecondary }}>
                    (Optional)
                  </Text>
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Pressable
                    disabled={uploading}
                    onPress={() => void handlePickAttachment()}
                    style={[styles.chooseFileBtn, { backgroundColor: tokens.lavenderBg }]}
                  >
                    {uploading ? (
                      <ActivityIndicator size="small" color={tokens.primary} />
                    ) : (
                      <Paperclip size={15} color={tokens.primary} />
                    )}
                    <Text style={{ color: tokens.primary, fontSize: 12, fontWeight: "700" }}>
                      {t("teacherLeave.chooseFile", "Choose File")}
                    </Text>
                  </Pressable>
                  <Text
                    numberOfLines={1}
                    style={{ flex: 1, fontSize: 12, color: tokens.textSecondary }}
                  >
                    {attachment ? attachment.fileName : t("teacherLeave.noFile", "No file selected")}
                  </Text>
                  {attachment ? (
                    <Pressable
                      accessibilityLabel="Remove attachment"
                      onPress={() => setAttachment(null)}
                      style={[styles.removeChipBtn, { backgroundColor: tokens.pinkTintBg }]}
                    >
                      <X size={14} color={tokens.pinkTintText} />
                    </Pressable>
                  ) : null}
                </View>
                <Text style={{ fontSize: 11, color: tokens.textSecondary }}>
                  {t("teacherLeave.fileHint", "Supported formats: PDF, JPG, PNG (Max 5 MB)")}
                </Text>
              </View>

              {/* Form Actions */}
              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, paddingTop: 4 }}>
                <Pressable
                  onPress={resetForm}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <RotateCcw size={14} color={tokens.textPrimary} />
                  <Text style={{ color: tokens.textPrimary, fontSize: 12.5, fontWeight: "700" }}>
                    {t("teacherLeave.reset", "Reset")}
                  </Text>
                </Pressable>
                <Pressable disabled={submitting} onPress={handleValidateAndConfirm}>
                  <LinearGradient
                    colors={["#A52BFF", "#6815F5", "#1535D9"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.primaryBtn, { opacity: submitting ? 0.7 : 1 }]}
                  >
                    {submitting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Send size={14} color="#FFFFFF" />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {t("teacherLeave.submitLeave", "Submit Application")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </View>
            </View>

            {/* Leave Balance 4-Stat Card */}
            {renderBalanceCard()}

            {/* Recent Applications (Top 3 + View All) */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Briefcase size={18} color={tokens.primary} />
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {t("teacherLeave.recentTitle", "Recent Applications")}
                  </Text>
                </View>
                <Pressable onPress={() => setActiveTab("history")}>
                  <Text style={{ color: tokens.primary, fontSize: 12.5, fontWeight: "700" }}>
                    {t("teacherLeave.viewAll", "View All")}
                  </Text>
                </Pressable>
              </View>

              {loading && !workspace ? (
                <ActivityIndicator color={tokens.primary} style={{ marginVertical: 14 }} />
              ) : recent.length === 0 ? (
                <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                  No leave applications submitted yet.
                </Text>
              ) : (
                recent.map((app, idx) => {
                  const vis = statusVisual(app.status);
                  return (
                    <Pressable
                      key={app.id}
                      onPress={() => setSelectedRecord(app)}
                      style={[
                        styles.recentRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: tokens.surfaceBorder },
                      ]}
                    >
                      <View style={[styles.iconTile, { backgroundColor: vis.iconBg }]}>
                        <Calendar size={18} color={vis.iconFg} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                          {app.leaveTypeLabel}
                        </Text>
                        <Text numberOfLines={1} style={[styles.rowSub, { color: tokens.textSecondary }]}>
                          {formatDateRange(app.fromDate, app.toDate)}
                        </Text>
                      </View>
                      <View style={[styles.statusPill, { backgroundColor: vis.bg }]}>
                        <Text style={{ color: vis.fg, fontSize: 10.5, fontWeight: "700" }}>
                          {vis.label}
                        </Text>
                      </View>
                      <ChevronRight size={17} color={tokens.textSecondary} />
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        ) : (
          <>
            {/* Leave Balance 4-Stat Card */}
            {renderBalanceCard()}

            {/* Leave History Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <FileText size={18} color={tokens.primary} />
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  Leave History
                </Text>
              </View>

              {/* 3 Filter Dropdowns */}
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Pressable
                  onPress={() => setPickerModal("filterType")}
                  style={[
                    styles.filterPill,
                    { flex: 1.25, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 11.5, fontWeight: "600" }}>
                    {filterTypeLabel}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setPickerModal("filterStatus")}
                  style={[
                    styles.filterPill,
                    { flex: 0.95, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 11.5, fontWeight: "600" }}>
                    {filterStatusLabel}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setPickerModal("filterSession")}
                  style={[
                    styles.filterPill,
                    { flex: 1.05, backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 11.5, fontWeight: "600" }}>
                    {filterSessionLabel}
                  </Text>
                </Pressable>
              </View>

              {loading && !workspace ? (
                <ActivityIndicator color={tokens.primary} style={{ marginVertical: 20 }} />
              ) : items.length === 0 ? (
                <View
                  style={[
                    styles.emptyBox,
                    { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.emptyCircle, { backgroundColor: tokens.lavenderBg }]}>
                    <CalendarX size={20} color={tokens.primary} />
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                    {t("teacherLeave.emptyHistoryTitle", "No leave applications found.")}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: tokens.textSecondary, textAlign: "center" }}>
                    {t(
                      "teacherLeave.emptyHistoryBody",
                      "Try changing your leave type, status, or session filters.",
                    )}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {items.map((item) => {
                    const vis = statusVisual(item.status);
                    const StatusIcon = vis.Icon;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => setSelectedRecord(item)}
                        style={[
                          styles.historyCard,
                          { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                        ]}
                      >
                        <View style={[styles.iconTile, { backgroundColor: vis.iconBg }]}>
                          <Calendar size={18} color={vis.iconFg} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text numberOfLines={1} style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                            {item.leaveTypeLabel}
                          </Text>
                          <Text numberOfLines={1} style={[styles.rowSub, { color: tokens.textSecondary }]}>
                            {formatDateRange(item.fromDate, item.toDate)}
                          </Text>
                          <Text style={[styles.rowSub, { color: tokens.textSecondary }]}>
                            {item.durationLabel}
                          </Text>
                        </View>
                        <View style={{ alignItems: "flex-end", gap: 4 }}>
                          <View
                            style={[
                              styles.statusPill,
                              { backgroundColor: vis.bg, flexDirection: "row", alignItems: "center", gap: 3 },
                            ]}
                          >
                            <StatusIcon size={11} color={vis.fg} />
                            <Text style={{ color: vis.fg, fontSize: 10.5, fontWeight: "700" }}>
                              {vis.label}
                            </Text>
                          </View>
                          <Text style={{ color: tokens.textSecondary, fontSize: 10 }}>
                            {item.actionDateLabel}
                          </Text>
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
                  <Text style={{ color: tokens.textSecondary, fontSize: 11.5 }}>
                    Showing {startIdx} – {endIdx} of {pagination.total}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Pressable
                      disabled={pagination.page <= 1}
                      onPress={() =>
                        props.onChangeFilters({ page: Math.max(1, pagination.page - 1) })
                      }
                      style={[
                        styles.pageBtn,
                        {
                          backgroundColor: tokens.surfaceCard,
                          borderColor: tokens.surfaceBorder,
                          opacity: pagination.page <= 1 ? 0.4 : 1,
                        },
                      ]}
                    >
                      <ChevronLeft size={14} color={tokens.textPrimary} />
                    </Pressable>
                    {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => i + 1).map(
                      (p) => {
                        const active = p === pagination.page;
                        return (
                          <Pressable key={p} onPress={() => props.onChangeFilters({ page: p })}>
                            {active ? (
                              <LinearGradient
                                colors={["#A52BFF", "#6815F5", "#1535D9"]}
                                style={styles.pageBtnActive}
                              >
                                <Text style={{ color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" }}>
                                  {p}
                                </Text>
                              </LinearGradient>
                            ) : (
                              <View
                                style={[
                                  styles.pageBtn,
                                  {
                                    backgroundColor: tokens.surfaceCard,
                                    borderColor: tokens.surfaceBorder,
                                  },
                                ]}
                              >
                                <Text
                                  style={{ color: tokens.textPrimary, fontSize: 11.5, fontWeight: "600" }}
                                >
                                  {p}
                                </Text>
                              </View>
                            )}
                          </Pressable>
                        );
                      },
                    )}
                    <Pressable
                      disabled={pagination.page >= pagination.totalPages}
                      onPress={() =>
                        props.onChangeFilters({
                          page: Math.min(pagination.totalPages, pagination.page + 1),
                        })
                      }
                      style={[
                        styles.pageBtn,
                        {
                          backgroundColor: tokens.surfaceCard,
                          borderColor: tokens.surfaceBorder,
                          opacity: pagination.page >= pagination.totalPages ? 0.4 : 1,
                        },
                      ]}
                    >
                      <ChevronRight size={14} color={tokens.textPrimary} />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>

      {/* Confirmation Modal */}
      <Modal visible={confirmOpen} transparent animationType="fade">
        <View style={styles.backdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={[styles.iconTile, { backgroundColor: tokens.lavenderBg }]}>
                <Send size={18} color={tokens.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                  {t("teacherLeave.confirmTitle", "Submit Leave Request?")}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                  {t(
                    "teacherLeave.confirmBody",
                    "Please review your leave details before sending to the Principal / Authorized Admin.",
                  )}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.summaryBox,
                { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                {selectedTypeLabel} • {selectedDurationLabel}
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textSecondary, marginTop: 2 }}>
                {formatDateRange(fromDate, durationOption?.startsWith("HALF") ? fromDate : toDate)}
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textPrimary, marginTop: 4 }}>
                {reason.trim()}
              </Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
              <Pressable
                onPress={() => setConfirmOpen(false)}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                ]}
              >
                <Text style={{ color: tokens.textPrimary, fontSize: 12.5, fontWeight: "700" }}>
                  {t("teacherLeave.cancel", "Cancel")}
                </Text>
              </Pressable>
              <Pressable onPress={() => void handleConfirmedSubmit()}>
                <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>
                    {t("teacherLeave.confirmSubmit", "Confirm & Submit")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Dropdown Picker Modal */}
      <Modal visible={Boolean(pickerModal)} transparent animationType="slide">
        <Pressable style={styles.sheetBackdrop} onPress={() => setPickerModal(null)}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Select Option</Text>
              <Pressable onPress={() => setPickerModal(null)}>
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>
            {pickerOptions.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => {
                  if (pickerModal === "formType") setLeaveType(opt.value);
                  else if (pickerModal === "formDuration") {
                    handleSelectDuration(opt.value as TeacherLeaveDurationOption);
                  } else if (pickerModal === "filterType") {
                    props.onChangeFilters({ leaveType: opt.value, page: 1 });
                  } else if (pickerModal === "filterStatus") {
                    props.onChangeFilters({ status: opt.value, page: 1 });
                  } else if (pickerModal === "filterSession") {
                    props.onChangeFilters({
                      session: opt.value as TeacherLeaveSessionFilter,
                      page: 1,
                    });
                  }
                  setPickerModal(null);
                }}
                style={[styles.optionRow, { borderBottomColor: tokens.surfaceBorder }]}
              >
                <Text style={{ fontSize: 13.5, fontWeight: "600", color: tokens.textPrimary }}>
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* Application Details Modal */}
      <Modal visible={Boolean(selectedRecord)} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          {selectedRecord ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder, gap: 10 },
              ]}
            >
              <View style={styles.rowBetween}>
                <View>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primary }}>
                    {selectedRecord.referenceCode}
                  </Text>
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                    {selectedRecord.leaveTypeLabel}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedRecord(null)}>
                  <X size={20} color={tokens.textSecondary} />
                </Pressable>
              </View>

              <View
                style={[
                  styles.summaryBox,
                  { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder, gap: 4 },
                ]}
              >
                <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                  Dates: {formatDateRange(selectedRecord.fromDate, selectedRecord.toDate)}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                  Duration: {selectedRecord.durationLabel}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                  Status: {statusVisual(selectedRecord.status).label} • {selectedRecord.actionDateLabel}
                </Text>
                <Text style={{ fontSize: 12.5, color: tokens.textPrimary, marginTop: 4 }}>
                  {selectedRecord.reason}
                </Text>
                {selectedRecord.substituteTeacherName ? (
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.successTintText }}>
                    Substitute Teacher: {selectedRecord.substituteTeacherName}
                  </Text>
                ) : null}
                {selectedRecord.reviewerNote ? (
                  <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.primary }}>
                    Principal / Admin Remark: {selectedRecord.reviewerNote}
                  </Text>
                ) : null}
              </View>

              {selectedRecord.resolvedAttachments.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    Supporting Documents
                  </Text>
                  {selectedRecord.resolvedAttachments.map((att) => (
                    <Pressable
                      key={att.id}
                      onPress={() => {
                        if (att.downloadUrl || att.previewUrl) {
                          props.onOpenAssetUrl(att.downloadUrl || att.previewUrl!);
                        }
                      }}
                      style={[
                        styles.attRow,
                        { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                      ]}
                    >
                      <Paperclip size={15} color={tokens.primary} />
                      <Text
                        numberOfLines={1}
                        style={{ flex: 1, fontSize: 12, fontWeight: "600", color: tokens.textPrimary }}
                      >
                        {att.fileName}
                      </Text>
                      <Download size={15} color={tokens.primary} />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {(selectedRecord.status === "PENDING" || selectedRecord.status === "DRAFT") ? (
                <Pressable
                  onPress={async () => {
                    await props.onWithdrawLeave(selectedRecord.id);
                    setSelectedRecord(null);
                  }}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: tokens.pinkTintBg, borderColor: tokens.pinkTintText + "35" },
                  ]}
                >
                  <Text style={{ color: tokens.pinkTintText, fontSize: 12.5, fontWeight: "700" }}>
                    Withdraw Application
                  </Text>
                </Pressable>
              ) : null}

              {selectedRecord.status === "APPROVED" ? (
                <View style={{ gap: 6 }}>
                  <TextInput
                    value={cancelReason}
                    onChangeText={setCancelReason}
                    placeholder="Reason for cancellation request..."
                    placeholderTextColor={tokens.textSecondary}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: tokens.canvasBg,
                        borderColor: tokens.surfaceBorder,
                        color: tokens.textPrimary,
                      },
                    ]}
                  />
                  <Pressable
                    disabled={cancelReason.trim().length < 3}
                    onPress={async () => {
                      await props.onRequestCancellation(selectedRecord.id, cancelReason.trim());
                      setCancelReason("");
                      setSelectedRecord(null);
                    }}
                    style={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: tokens.warningTintBg,
                        borderColor: tokens.warningTintText + "35",
                        opacity: cancelReason.trim().length < 3 ? 0.5 : 1,
                      },
                    ]}
                  >
                    <Text style={{ color: tokens.warningTintText, fontSize: 12.5, fontWeight: "700" }}>
                      Request Leave Cancellation
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Balance Breakdown & Policy Modal */}
      <Modal visible={policyModalOpen} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          <View
            style={[
              styles.sheetCard,
              {
                backgroundColor: tokens.surfaceCard,
                borderColor: tokens.surfaceBorder,
                maxHeight: "82%",
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Leave Balance & Policy
              </Text>
              <Pressable onPress={() => setPolicyModalOpen(false)}>
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8, paddingTop: 6 }}>
              {(workspace?.balance.breakdown ?? []).map((row) => (
                <View
                  key={row.leaveType}
                  style={[
                    styles.summaryBox,
                    { backgroundColor: tokens.canvasBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                      {row.label}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                      {row.remaining} left
                    </Text>
                  </View>
                  <Text style={{ fontSize: 11.5, color: tokens.textSecondary, marginTop: 2 }}>
                    Entitled: {row.entitled} • Used: {row.used} • Pending: {row.pending}
                  </Text>
                </View>
              ))}
              {workspace?.policy ? (
                <View
                  style={[
                    styles.summaryBox,
                    { backgroundColor: tokens.lavenderBg, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                    Approval Routing & Guidelines
                  </Text>
                  <Text style={{ fontSize: 11.5, color: tokens.textSecondary, marginTop: 3 }}>
                    Approver: {workspace.policy.finalApprover}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: tokens.textSecondary }}>
                    Min Notice: {workspace.policy.minNoticeHours}h • Max Consecutive:{" "}
                    {workspace.policy.maxConsecutiveDays} days
                  </Text>
                  <Text style={{ fontSize: 11.5, color: tokens.textSecondary, marginTop: 2 }}>
                    {workspace.policy.emergencyNote}
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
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
  heroBackBtn: {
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
  storageBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  storageBadgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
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
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bannerText: { flex: 1, fontSize: 12, fontWeight: "600" },
  infoStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  grid2: { flexDirection: "row", gap: 10 },
  fieldCol: { flex: 1, gap: 5 },
  fieldLabel: { fontSize: 12, fontWeight: "600" },
  selectInput: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  textInput: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 12.5,
  },
  textArea: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 78,
    textAlignVertical: "top",
    fontSize: 12.5,
  },
  chooseFileBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  removeChipBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  statsGrid: { flexDirection: "row", gap: 6 },
  statTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 3,
  },
  statValue: { fontSize: 15, fontWeight: "800" },
  statLabel: { fontSize: 10.5, fontWeight: "600", textAlign: "center" },
  recentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { fontSize: 13.5, fontWeight: "700" },
  rowSub: { fontSize: 11.5 },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  filterPill: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  historyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  emptyBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 6,
  },
  emptyCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
    gap: 8,
  },
  pageBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageBtnActive: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(23,23,46,0.52)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  summaryBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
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
    gap: 8,
  },
  optionRow: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  attRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
});
