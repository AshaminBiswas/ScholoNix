import React, { startTransition, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bed,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  History,
  Hourglass,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Upload,
  X,
  XCircle,
} from "lucide-react-native";
import type {
  AcademicsThemeTokens,
  MobileLocale,
  StudentLeaveApplicationItem,
} from "@scholonix/mobile-shared";
import { AcademicDatePickerModal, formatIsoDate } from "./academics-date-modal";
import { USE_NATIVE_DRIVER, useSmoothKeyTransition } from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

export type LeaveTabKey = "apply" | "pending" | "approved" | "rejected" | "history";

export interface SubmitLeaveFormPayload {
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
  attachmentName?: string | null;
  attachmentMimeType?: string | null;
  attachmentSizeBytes?: number | null;
  attachmentDataUrl?: string | null;
}

export interface AcademicsLeaveSectionProps {
  tokens: AcademicsThemeTokens;
  locale: MobileLocale;
  role: "PARENT" | "STUDENT" | "TEACHER";
  studentDisplayLabel: string;
  leaveRequests: StudentLeaveApplicationItem[];
  submitting?: boolean;
  cancellingId?: string | null;
  onSubmitLeave: (payload: SubmitLeaveFormPayload) => Promise<void>;
  onCancelLeave?: (requestId: string) => Promise<void>;
  onBack: () => void;
  isFocused?: boolean;
}

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

function LeaveCalendarCheckSvg() {
  return (
    <Svg width={64} height={54} viewBox="0 0 68 58" fill="none">
      <Rect x="6" y="10" width="46" height="40" rx="7" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="1.5" />
      <Rect x="6" y="10" width="46" height="11" rx="5" fill="#6815F5" />
      <Rect x="16" y="6" width="4" height="8" rx="2" fill="#4310C8" />
      <Rect x="27" y="6" width="4" height="8" rx="2" fill="#4310C8" />
      <Rect x="38" y="6" width="4" height="8" rx="2" fill="#4310C8" />
      <Rect x="13" y="26" width="7" height="6" rx="1.5" fill="#E0E7FF" />
      <Rect x="24" y="26" width="7" height="6" rx="1.5" fill="#E0E7FF" />
      <Rect x="35" y="26" width="7" height="6" rx="1.5" fill="#E0E7FF" />
      <Rect x="13" y="36" width="7" height="6" rx="1.5" fill="#E0E7FF" />
      <Rect x="24" y="36" width="7" height="6" rx="1.5" fill="#E0E7FF" />
      <Circle cx="48" cy="42" r="10" fill="#16B95A" />
      <Path
        d="M43.5 42L46.5 45L52.5 39"
        stroke="#FFFFFF"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function formatShortDateLabel(iso: string, locale: MobileLocale): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const tag = locale === "hi" ? "hi-IN" : locale === "bn" ? "bn-IN" : locale === "ar" ? "ar-EG" : "en-GB";
  try {
    return new Intl.DateTimeFormat(tag, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(d);
  } catch {
    return iso;
  }
}

export function AcademicsLeaveSection({
  tokens,
  locale,
  role,
  studentDisplayLabel,
  leaveRequests,
  submitting = false,
  cancellingId = null,
  onSubmitLeave,
  onCancelLeave,
  onBack,
  isFocused = true,
}: AcademicsLeaveSectionProps) {
  const { t } = useTranslation();
  const isRtl = locale === "ar";
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  const today = useMemo(() => new Date(), []);
  const todayIso = formatIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const leaveTypeOptions = useMemo(() => {
    if (role === "TEACHER") {
      return [
        { value: "CASUAL", label: "Casual Leave" },
        { value: "SICK", label: t("academics.leaveTypes.sick") },
        { value: "EARNED", label: "Earned Leave" },
        { value: "DUTY", label: "On Duty Leave" },
        { value: "UNPAID", label: "Unpaid Leave" },
      ];
    }
    return [
      { value: "Sick Leave", label: t("academics.leaveTypes.sick") },
      { value: "Medical Leave", label: t("academics.leaveTypes.medical") },
      { value: "Family Function", label: t("academics.leaveTypes.family") },
      { value: "Personal Leave", label: t("academics.leaveTypes.personal") },
      { value: "Emergency Leave", label: t("academics.leaveTypes.emergency") },
      { value: "Religious Holiday", label: t("academics.leaveTypes.religious") },
      { value: "Other", label: t("academics.leaveTypes.other") },
    ];
  }, [role, t]);

  const [activeTab, setActiveTab] = useState<LeaveTabKey>("apply");
  const [leaveType, setLeaveType] = useState("");
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [durationMode, setDurationMode] = useState<"single" | "multiple">("single");
  const [singleDate, setSingleDate] = useState(todayIso);
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [datePickerTarget, setDatePickerTarget] = useState<"single" | "start" | "end" | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [attachment, setAttachment] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string | null;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    title: string;
    body: string;
  } | null>(null);

  const [historyQuery, setHistoryQuery] = useState("");
  const [detailItemId, setDetailItemId] = useState<string | null>(null);

  const tabAnim = useSmoothKeyTransition(activeTab, 6);
  const modalAnim = useRef(new Animated.Value(0)).current;

  const detailItem = useMemo(
    () => leaveRequests.find((r) => r.id === detailItemId) ?? null,
    [detailItemId, leaveRequests],
  );

  useEffect(() => {
    if (detailItem) {
      modalAnim.setValue(0);
      Animated.timing(modalAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }
  }, [detailItem, modalAnim]);

  useHardwareBack(() => {
    if (detailItemId) {
      setDetailItemId(null);
      return true;
    }
    if (datePickerTarget) {
      setDatePickerTarget(null);
      return true;
    }
    if (typeModalOpen) {
      setTypeModalOpen(false);
      return true;
    }
    if (activeTab !== "apply") {
      setActiveTab("apply");
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  const counts = useMemo(() => {
    return {
      pending: leaveRequests.filter((l) => l.status === "PENDING").length,
      approved: leaveRequests.filter((l) => l.status === "APPROVED").length,
      rejected: leaveRequests.filter((l) => l.status === "REJECTED").length,
    };
  }, [leaveRequests]);

  const filteredList = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return leaveRequests.filter((item) => {
      if (activeTab === "pending") return item.status === "PENDING";
      if (activeTab === "approved") return item.status === "APPROVED";
      if (activeTab === "rejected") return item.status === "REJECTED";
      if (activeTab === "history") {
        if (!q) return true;
        return `${item.applicationCode} ${item.leaveType} ${item.reason}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [activeTab, historyQuery, leaveRequests]);

  const switchTab = (next: LeaveTabKey) => {
    if (next === activeTab) return;
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    startTransition(() => {
      setActiveTab(next);
    });
  };

  const resetForm = () => {
    setLeaveType("");
    setDurationMode("single");
    setSingleDate(todayIso);
    setStartDate(todayIso);
    setEndDate(todayIso);
    setReason("");
    setAttachment(null);
    setFeedback(null);
  };

  const handlePickAttachment = async () => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".pdf,.jpg,.jpeg,.png";
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        if (file.size > MAX_ATTACHMENT_BYTES) {
          setFeedback({
            ok: false,
            title: t("academics.errFileTooLarge"),
            body: t("academics.errFileTooLargeBody"),
          });
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          setAttachment({
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            sizeBytes: file.size,
            dataUrl: typeof reader.result === "string" ? reader.result : null,
          });
          setFeedback(null);
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }

    try {
      const picker = await import("expo-image-picker");
      const perm = await picker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const res = await picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        base64: true,
        quality: 0.75,
      });
      if (res.canceled || !res.assets[0]) return;
      const asset = res.assets[0];
      const estimatedSize =
        asset.fileSize ?? Math.round(((asset.base64?.length ?? 0) * 3) / 4);
      if (estimatedSize > MAX_ATTACHMENT_BYTES) {
        setFeedback({
          ok: false,
          title: t("academics.errFileTooLarge"),
          body: t("academics.errFileTooLargeBody"),
        });
        return;
      }
      const mime = asset.mimeType || "image/jpeg";
      setAttachment({
        name: asset.fileName || `leave_doc_${Date.now()}.jpg`,
        mimeType: mime,
        sizeBytes: estimatedSize,
        dataUrl: asset.base64 ? `data:${mime};base64,${asset.base64}` : null,
      });
      setFeedback(null);
    } catch {
      // Gracefully ignore picker cancel
    }
  };

  const handleSubmit = async () => {
    setFeedback(null);
    if (!leaveType) {
      setFeedback({
        ok: false,
        title: t("academics.errTypeRequired"),
        body: t("academics.errTypeRequiredBody"),
      });
      return;
    }
    const resolvedStart = durationMode === "single" ? singleDate : startDate;
    const resolvedEnd = durationMode === "single" ? singleDate : endDate;
    if (!resolvedStart || !resolvedEnd) {
      setFeedback({
        ok: false,
        title: t("academics.errDateRequired"),
        body: t("academics.errDateRequiredBody"),
      });
      return;
    }
    if (resolvedEnd < resolvedStart) {
      setFeedback({
        ok: false,
        title: t("academics.errDateRange"),
        body: t("academics.errDateRangeBody"),
      });
      return;
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      setFeedback({
        ok: false,
        title: t("academics.errReasonRequired"),
        body: t("academics.errReasonRequiredBody"),
      });
      return;
    }

    try {
      await onSubmitLeave({
        leaveType,
        startDate: resolvedStart,
        endDate: resolvedEnd,
        reason: cleanReason,
        attachmentName: attachment?.name ?? null,
        attachmentMimeType: attachment?.mimeType ?? null,
        attachmentSizeBytes: attachment?.sizeBytes ?? null,
        attachmentDataUrl: attachment?.dataUrl ?? null,
      });
      setLeaveType("");
      setDurationMode("single");
      setSingleDate(todayIso);
      setStartDate(todayIso);
      setEndDate(todayIso);
      setReason("");
      setAttachment(null);
      setFeedback({
        ok: true,
        title: t("academics.leaveSubmittedTitle"),
        body: t("academics.leaveSubmittedBody"),
      });
    } catch (err) {
      setFeedback({
        ok: false,
        title: t("common.retry"),
        body: err instanceof Error ? err.message : t("common.retry"),
      });
    }
  };

  const badgeStyleForStatus = (status: StudentLeaveApplicationItem["status"]) => {
    if (status === "APPROVED") {
      return { label: t("academics.statusApproved"), ...tokens.leaveBadges.approved };
    }
    if (status === "REJECTED") {
      return { label: t("academics.statusRejected"), ...tokens.leaveBadges.rejected };
    }
    if (status === "CANCELLED") {
      return { label: t("academics.statusCancelled"), ...tokens.leaveBadges.cancelled };
    }
    return { label: t("academics.statusPending"), ...tokens.leaveBadges.pending };
  };

  const leaveTabs: Array<{ key: LeaveTabKey; label: string; showHistoryIcon?: boolean }> = [
    { key: "apply", label: t("academics.tabApplyLeave") },
    { key: "pending", label: t("academics.tabPending", { count: counts.pending }) },
    { key: "approved", label: t("academics.tabApproved", { count: counts.approved }) },
    { key: "rejected", label: t("academics.tabRejected", { count: counts.rejected }) },
    { key: "history", label: t("academics.tabHistory"), showHistoryIcon: true },
  ];

  const selectedTypeDisplay =
    leaveTypeOptions.find((o) => o.value === leaveType)?.label ||
    leaveType ||
    t("academics.leaveTypeSelect");

  const emptyConfig = useMemo(() => {
    if (activeTab === "pending") {
      return {
        icon: <Hourglass size={26} color={tokens.textRoyal} />,
        title: t("academics.emptyPendingTitle"),
        body: t("academics.emptyPendingBody"),
      };
    }
    if (activeTab === "approved") {
      return {
        icon: <CheckCircle2 size={26} color={tokens.leaveBadges.approved.fg} />,
        title: t("academics.emptyApprovedTitle"),
        body: t("academics.emptyApprovedBody"),
      };
    }
    if (activeTab === "rejected") {
      return {
        icon: <XCircle size={26} color={tokens.leaveBadges.rejected.fg} />,
        title: t("academics.emptyRejectedTitle"),
        body: t("academics.emptyRejectedBody"),
      };
    }
    return {
      icon: <History size={26} color={tokens.textRoyal} />,
      title: t("academics.emptyHistoryTitle"),
      body: t("academics.emptyHistoryBody"),
    };
  }, [
    activeTab,
    t,
    tokens.leaveBadges.approved.fg,
    tokens.leaveBadges.rejected.fg,
    tokens.textRoyal,
  ]);

  return (
    <View style={styles.wrap}>
      {/* Back Button + Leave Application Title + Calendar Check Illustration */}
      <View
        style={[
          styles.sectionHeaderRow,
          isRtl ? styles.rowReverse : styles.rowNormal,
        ]}
      >
        <View
          style={[
            styles.headerLeft,
            isRtl ? styles.rowReverse : styles.rowNormal,
          ]}
        >
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            style={({ pressed }) => [
              styles.backCircleBtn,
              {
                backgroundColor: tokens.cardBg,
                borderColor: tokens.cardBorder,
                opacity: pressed ? 0.85 : 1,
              },
              webNoOutline,
            ]}
          >
            {isRtl ? (
              <ArrowRight size={20} color={tokens.textRoyal} />
            ) : (
              <ArrowLeft size={20} color={tokens.textRoyal} />
            )}
          </Pressable>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            {t("academics.leaveTitle")}
          </Text>
        </View>
        <LeaveCalendarCheckSvg />
      </View>

      {/* 5 Leave Management Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.tabsScrollRow,
          isRtl ? styles.rowReverse : styles.rowNormal,
        ]}
      >
        {leaveTabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => switchTab(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={webNoOutline}
            >
              {active ? (
                <LinearGradient
                  colors={tokens.activeTabGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.activeTabPill,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  {tab.showHistoryIcon ? <History size={14} color="#FFFFFF" /> : null}
                  <Text style={styles.activeTabText}>{tab.label}</Text>
                </LinearGradient>
              ) : (
                <View
                  style={[
                    styles.inactiveTabPill,
                    {
                      backgroundColor: tokens.inactiveTabBg,
                      borderColor: tokens.inactiveTabBorder,
                    },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  {tab.showHistoryIcon ? (
                    <History size={14} color={tokens.textRoyal} />
                  ) : null}
                  <Text style={[styles.inactiveTabText, { color: tokens.textPrimary }]}>
                    {tab.label}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      <Animated.View style={[styles.contentStack, tabAnim]}>
        {activeTab === "apply" ? (
          <View
            style={[
              styles.dashCard,
              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View
              style={[
                styles.formTitleRow,
                { borderBottomColor: tokens.modalSummaryBorder },
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <FilePlus2 size={19} color={tokens.textRoyal} />
              <Text style={[styles.formHeading, { color: tokens.textPrimary }]}>
                {t("academics.applyHeading")}
              </Text>
            </View>

            {feedback ? (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    backgroundColor: feedback.ok
                      ? tokens.feedbackSuccess.bg
                      : tokens.feedbackError.bg,
                    borderColor: feedback.ok
                      ? tokens.feedbackSuccess.border
                      : tokens.feedbackError.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.feedbackRow,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  {feedback.ok ? (
                    <CheckCircle2 size={18} color={tokens.feedbackSuccess.fg} />
                  ) : (
                    <AlertCircle size={18} color={tokens.feedbackError.fg} />
                  )}
                  <View style={styles.feedbackTextCol}>
                    <Text
                      style={[
                        styles.feedbackTitle,
                        {
                          color: feedback.ok
                            ? tokens.feedbackSuccess.fg
                            : tokens.feedbackError.fg,
                        },
                      ]}
                    >
                      {feedback.title}
                    </Text>
                    <Text
                      style={[
                        styles.feedbackBody,
                        {
                          color: feedback.ok
                            ? tokens.feedbackSuccess.fg
                            : tokens.feedbackError.fg,
                        },
                      ]}
                    >
                      {feedback.body}
                    </Text>
                  </View>
                </View>

                {feedback.ok ? (
                  <Pressable
                    onPress={() => switchTab("pending")}
                    style={webNoOutline}
                  >
                    <Text style={[styles.viewStatusLink, { color: tokens.textRoyal }]}>
                      {t("academics.viewStatusLink")}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* Row 1: Leave Type & Duration */}
            <View
              style={[
                styles.twoColRow,
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <View style={styles.colField}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  {t("academics.leaveTypeLabel")} <Text style={styles.requiredMark}>*</Text>
                </Text>
                <Pressable
                  onPress={() => setTypeModalOpen(true)}
                  accessibilityRole="button"
                  style={[
                    styles.pillSelectBtn,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor: tokens.inputBorder,
                    },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                    webNoOutline,
                  ]}
                >
                  <Bed size={15} color={tokens.textRoyal} />
                  <Text
                    style={[
                      styles.pillSelectText,
                      {
                        color: leaveType ? tokens.textPrimary : tokens.placeholderText,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {selectedTypeDisplay}
                  </Text>
                  <ChevronDown size={15} color={tokens.textMuted} />
                </Pressable>
              </View>

              <View style={styles.colField}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  {t("academics.durationLabel")} <Text style={styles.requiredMark}>*</Text>
                </Text>
                <View
                  style={[
                    styles.durationToggleCard,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor: tokens.inputBorder,
                    },
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <Pressable
                    onPress={() => setDurationMode("single")}
                    accessibilityRole="button"
                    accessibilityState={{ selected: durationMode === "single" }}
                    style={[styles.durBtnSlot, webNoOutline]}
                  >
                    {durationMode === "single" ? (
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.durActivePill}
                      >
                        <Text style={styles.durActiveText} numberOfLines={1}>
                          {t("academics.durationSingle")}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.durIdlePill}>
                        <Text style={[styles.durIdleText, { color: tokens.textPrimary }]} numberOfLines={1}>
                          {t("academics.durationSingle")}
                        </Text>
                      </View>
                    )}
                  </Pressable>

                  <Pressable
                    onPress={() => setDurationMode("multiple")}
                    accessibilityRole="button"
                    accessibilityState={{ selected: durationMode === "multiple" }}
                    style={[styles.durBtnSlot, webNoOutline]}
                  >
                    {durationMode === "multiple" ? (
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.durActivePill}
                      >
                        <Text style={styles.durActiveText} numberOfLines={1}>
                          {t("academics.durationMultiple")}
                        </Text>
                      </LinearGradient>
                    ) : (
                      <View style={styles.durIdlePill}>
                        <Text style={[styles.durIdleText, { color: tokens.textPrimary }]} numberOfLines={1}>
                          {t("academics.durationMultiple")}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Row 2: Date(s) & Reason */}
            <View
              style={[
                styles.twoColRow,
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <View style={styles.colField}>
                {durationMode === "single" ? (
                  <>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      {t("academics.leaveDateLabel")} <Text style={styles.requiredMark}>*</Text>
                    </Text>
                    <Pressable
                      onPress={() => setDatePickerTarget("single")}
                      accessibilityRole="button"
                      style={[
                        styles.pillSelectBtn,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor: tokens.inputBorder,
                        },
                        isRtl ? styles.rowReverse : styles.rowNormal,
                        webNoOutline,
                      ]}
                    >
                      <Calendar size={15} color={tokens.textRoyal} />
                      <Text
                        style={[styles.pillSelectText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {formatShortDateLabel(singleDate, locale)}
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <View style={styles.multiDateCol}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                      {t("academics.startDateLabel")} <Text style={styles.requiredMark}>*</Text>
                    </Text>
                    <Pressable
                      onPress={() => setDatePickerTarget("start")}
                      style={[
                        styles.pillSelectBtn,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor: tokens.inputBorder,
                        },
                        isRtl ? styles.rowReverse : styles.rowNormal,
                        webNoOutline,
                      ]}
                    >
                      <Calendar size={14} color={tokens.textRoyal} />
                      <Text
                        style={[styles.pillSelectText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {formatShortDateLabel(startDate, locale)}
                      </Text>
                    </Pressable>

                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary, marginTop: 4 }]}>
                      {t("academics.endDateLabel")} <Text style={styles.requiredMark}>*</Text>
                    </Text>
                    <Pressable
                      onPress={() => setDatePickerTarget("end")}
                      style={[
                        styles.pillSelectBtn,
                        {
                          backgroundColor: tokens.inputBg,
                          borderColor: tokens.inputBorder,
                        },
                        isRtl ? styles.rowReverse : styles.rowNormal,
                        webNoOutline,
                      ]}
                    >
                      <CalendarDays size={14} color={tokens.textRoyal} />
                      <Text
                        style={[styles.pillSelectText, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {formatShortDateLabel(endDate, locale)}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>

              <View style={styles.colField}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  {t("academics.reasonLabel")} <Text style={styles.requiredMark}>*</Text>
                </Text>
                <View
                  style={[
                    styles.reasonBox,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor: tokens.inputBorder,
                    },
                  ]}
                >
                  <TextInput
                    value={reason}
                    onChangeText={(txt) => setReason(txt.slice(0, 250))}
                    multiline
                    maxLength={250}
                    placeholder={t("academics.reasonPlaceholder")}
                    placeholderTextColor={tokens.placeholderText}
                    style={[
                      styles.reasonInput,
                      {
                        color: tokens.textPrimary,
                        textAlign: isRtl ? "right" : "left",
                      },
                      webNoOutline,
                    ]}
                  />
                  <Text style={[styles.charCounter, { color: tokens.textMuted }]}>
                    {reason.length} / 250
                  </Text>
                </View>
              </View>
            </View>

            {/* Row 3: Attach Document (Optional) */}
            <View style={styles.attachCol}>
              <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                {t("academics.attachDocLabel")}{" "}
                <Text style={{ color: tokens.textMuted, fontWeight: "500" }}>
                  {t("academics.optionalTag")}
                </Text>
              </Text>
              <View
                style={[
                  styles.attachDropzone,
                  {
                    backgroundColor: tokens.inputBg,
                    borderColor: tokens.modalSummaryBorder,
                  },
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <View
                  style={[
                    styles.attachLeft,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <Paperclip size={18} color={tokens.textRoyal} />
                  <View style={styles.attachTextCol}>
                    <Text
                      style={[
                        styles.attachFileName,
                        { color: attachment ? tokens.textPrimary : tokens.textMuted },
                      ]}
                      numberOfLines={1}
                    >
                      {attachment ? attachment.name : t("academics.attachEmptyLabel")}
                    </Text>
                    <Text style={[styles.attachMeta, { color: tokens.textMuted }]}>
                      {attachment
                        ? t("academics.readyToUploadMeta", {
                            size: `${Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB`,
                          })
                        : t("academics.attachHint")}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.attachActions,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <Pressable
                    onPress={() => void handlePickAttachment()}
                    style={[
                      styles.uploadPillBtn,
                      {
                        backgroundColor: tokens.outlineBtnBg,
                        borderColor: tokens.outlineBtnBorder,
                      },
                      isRtl ? styles.rowReverse : styles.rowNormal,
                      webNoOutline,
                    ]}
                  >
                    <Upload size={13} color={tokens.textRoyal} />
                    <Text style={[styles.uploadPillText, { color: tokens.textRoyal }]}>
                      {t("academics.uploadFileBtn")}
                    </Text>
                  </Pressable>
                  {attachment ? (
                    <Pressable
                      onPress={() => setAttachment(null)}
                      style={[
                        styles.removeFileBtn,
                        { backgroundColor: tokens.dangerChip.bg },
                        webNoOutline,
                      ]}
                    >
                      <X size={14} color={tokens.dangerChip.fg} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Clear + Submit Buttons */}
            <View
              style={[
                styles.submitRow,
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <Pressable
                onPress={resetForm}
                disabled={submitting}
                style={[
                  styles.clearBtn,
                  {
                    backgroundColor: tokens.outlineBtnBg,
                    borderColor: tokens.outlineBtnBorder,
                  },
                  isRtl ? styles.rowReverse : styles.rowNormal,
                  webNoOutline,
                ]}
              >
                <RefreshCw size={15} color={tokens.textRoyal} />
                <Text style={[styles.clearBtnText, { color: tokens.textPrimary }]}>
                  {t("academics.clearBtn")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handleSubmit()}
                disabled={submitting}
                style={[
                  styles.submitBtnWrap,
                  submitting ? { opacity: 0.72 } : null,
                  webNoOutline,
                ]}
              >
                <LinearGradient
                  colors={tokens.activeTabGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.submitBtn,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Send size={15} color="#FFFFFF" />
                  )}
                  <Text style={styles.submitBtnText} numberOfLines={1}>
                    {t("academics.submitLeaveBtn")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        ) : (
          /* List Views: Pending, Approved, Rejected, History */
          <View style={styles.listStack}>
            {activeTab === "history" ? (
              <View
                style={[
                  styles.searchWrap,
                  {
                    backgroundColor: tokens.inputBg,
                    borderColor: tokens.inputBorder,
                  },
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <Search size={17} color={tokens.textMuted} />
                <TextInput
                  value={historyQuery}
                  onChangeText={setHistoryQuery}
                  placeholder={t("academics.searchHistoryPlaceholder")}
                  placeholderTextColor={tokens.placeholderText}
                  style={[
                    styles.searchInput,
                    {
                      color: tokens.textPrimary,
                      textAlign: isRtl ? "right" : "left",
                    },
                    webNoOutline,
                  ]}
                />
                {historyQuery.length > 0 ? (
                  <Pressable onPress={() => setHistoryQuery("")} style={webNoOutline}>
                    <X size={16} color={tokens.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {filteredList.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
              >
                <View
                  style={[
                    styles.emptyIconCircle,
                    { backgroundColor: tokens.periodBadge.bg },
                  ]}
                >
                  {emptyConfig.icon}
                </View>
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  {emptyConfig.title}
                </Text>
                <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                  {emptyConfig.body}
                </Text>
              </View>
            ) : (
              filteredList.map((item) => {
                const badge = badgeStyleForStatus(item.status);
                const startLbl = formatShortDateLabel(item.startDate, locale);
                const endLbl = formatShortDateLabel(item.endDate, locale);
                const dateRangeLabel =
                  item.startDate === item.endDate ? startLbl : `${startLbl} – ${endLbl}`;
                const daysLabel =
                  item.daysCount === 1
                    ? t("academics.daySingle")
                    : t("academics.dayPlural", { count: item.daysCount });
                const isCancelling = cancellingId === item.id;

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.leaveCard,
                      { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <View
                      style={[
                        styles.leaveCardTop,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <View style={styles.leaveCardTitleCol}>
                        <Text style={[styles.leaveCode, { color: tokens.textRoyal }]}>
                          {item.applicationCode}
                        </Text>
                        <Text style={[styles.leaveTypeHeading, { color: tokens.textPrimary }]}>
                          {item.leaveType}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: badge.bg },
                        ]}
                      >
                        <Text style={[styles.statusBadgeText, { color: badge.fg }]}>
                          {badge.label}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.leaveMetaRow,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <View
                        style={[
                          styles.metaItem,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                        ]}
                      >
                        <Calendar size={13} color={tokens.textRoyal} />
                        <Text style={[styles.metaItemText, { color: tokens.textMuted }]}>
                          {dateRangeLabel} ({daysLabel})
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.metaItem,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                        ]}
                      >
                        <Clock size={13} color={tokens.textRoyal} />
                        <Text style={[styles.metaItemText, { color: tokens.textMuted }]}>
                          {t("academics.appliedOn", {
                            date: formatShortDateLabel(item.createdAt.slice(0, 10), locale),
                          })}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.reasonPreview,
                        { color: tokens.textPrimary, textAlign: isRtl ? "right" : "left" },
                      ]}
                    >
                      {item.reason}
                    </Text>

                    {item.status === "REJECTED" && item.reviewerNote ? (
                      <View
                        style={[
                          styles.rejectionBox,
                          {
                            backgroundColor: tokens.feedbackError.bg,
                            borderColor: tokens.feedbackError.border,
                          },
                        ]}
                      >
                        <Text style={[styles.rejectionText, { color: tokens.feedbackError.fg }]}>
                          {t("academics.rejectionReasonPrefix", { reason: item.reviewerNote })}
                        </Text>
                      </View>
                    ) : null}

                    <View
                      style={[
                        styles.cardFooterRow,
                        { borderTopColor: tokens.modalSummaryBorder },
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <Pressable
                        onPress={() => setDetailItemId(item.id)}
                        style={[
                          styles.viewDetailLink,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                          webNoOutline,
                        ]}
                      >
                        <Text style={[styles.viewDetailText, { color: tokens.textRoyal }]}>
                          {t("academics.viewDetailsBtn")}
                        </Text>
                        {isRtl ? (
                          <ChevronLeft size={16} color={tokens.textRoyal} />
                        ) : (
                          <ChevronRight size={16} color={tokens.textRoyal} />
                        )}
                      </Pressable>

                      <View
                        style={[
                          styles.cardFooterActions,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                        ]}
                      >
                        {item.status === "PENDING" && onCancelLeave ? (
                          <Pressable
                            onPress={() => void onCancelLeave(item.id)}
                            disabled={isCancelling}
                            style={[
                              styles.cancelPill,
                              {
                                backgroundColor: tokens.dangerChip.bg,
                                borderColor: tokens.dangerChip.border,
                              },
                              webNoOutline,
                            ]}
                          >
                            {isCancelling ? (
                              <ActivityIndicator size="small" color={tokens.dangerChip.fg} />
                            ) : (
                              <Text style={[styles.cancelPillText, { color: tokens.dangerChip.fg }]}>
                                {t("academics.cancelBtn")}
                              </Text>
                            )}
                          </Pressable>
                        ) : null}

                        {item.status === "REJECTED" ? (
                          <Pressable
                            onPress={() => {
                              setLeaveType(item.leaveType);
                              setReason(item.reason);
                              switchTab("apply");
                            }}
                            style={[
                              styles.reapplyPill,
                              { borderColor: tokens.outlineBtnBorder },
                              webNoOutline,
                            ]}
                          >
                            <Text style={[styles.reapplyPillText, { color: tokens.textRoyal }]}>
                              {t("academics.applyAgainBtn")}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </Animated.View>

      {/* Leave Type Picker Modal */}
      <Modal
        visible={typeModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTypeModalOpen(false)}
      >
        <Pressable
          onPress={() => setTypeModalOpen(false)}
          style={[styles.modalBackdrop, { backgroundColor: tokens.modalOverlayBg }]}
        >
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.modalSheetOuter}>
            <View
              style={[
                styles.pickerModalCard,
                { backgroundColor: tokens.modalBg, borderColor: tokens.modalBorder },
              ]}
            >
              <View
                style={[
                  styles.modalHeaderRow,
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <Text style={[styles.modalHeading, { color: tokens.textPrimary }]}>
                  {t("academics.leaveTypeLabel")}
                </Text>
                <Pressable onPress={() => setTypeModalOpen(false)} style={webNoOutline}>
                  <X size={20} color={tokens.textMuted} />
                </Pressable>
              </View>

              <View style={styles.pickerOptionsList}>
                {leaveTypeOptions.map((opt) => {
                  const selected = leaveType === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => {
                        setLeaveType(opt.value);
                        setTypeModalOpen(false);
                      }}
                      style={[
                        styles.pickerOptionRow,
                        selected ? { backgroundColor: tokens.periodBadge.bg } : null,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                        webNoOutline,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pickerOptionText,
                          {
                            color: selected ? tokens.textPurple : tokens.textPrimary,
                            fontWeight: selected ? "700" : "500",
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {selected ? <Check size={17} color={tokens.textPurple} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Date Picker Modal */}
      <AcademicDatePickerModal
        visible={Boolean(datePickerTarget)}
        valueIso={
          datePickerTarget === "start"
            ? startDate
            : datePickerTarget === "end"
              ? endDate
              : singleDate
        }
        minIso={datePickerTarget === "end" ? startDate : undefined}
        locale={locale}
        tokens={tokens}
        title={
          datePickerTarget === "start"
            ? t("academics.startDateLabel")
            : datePickerTarget === "end"
              ? t("academics.endDateLabel")
              : t("academics.leaveDateLabel")
        }
        onSelect={(iso) => {
          if (datePickerTarget === "single") setSingleDate(iso);
          else if (datePickerTarget === "start") {
            setStartDate(iso);
            if (endDate < iso) setEndDate(iso);
          } else if (datePickerTarget === "end") {
            setEndDate(iso);
          }
        }}
        onClose={() => setDatePickerTarget(null)}
      />

      {/* Leave Application Details + Timeline Modal */}
      <Modal
        visible={Boolean(detailItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailItemId(null)}
      >
        <Pressable
          onPress={() => setDetailItemId(null)}
          style={[styles.modalBackdrop, { backgroundColor: tokens.modalOverlayBg }]}
        >
          {detailItem ? (
            <Pressable onPress={(e) => e.stopPropagation()} style={styles.modalSheetOuter}>
              <Animated.View
                style={[
                  styles.detailModalCard,
                  {
                    backgroundColor: tokens.modalBg,
                    borderColor: tokens.modalBorder,
                    opacity: modalAnim,
                    transform: [
                      {
                        translateY: modalAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [26, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View
                  style={[
                    styles.modalHeaderRow,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View>
                    <Text style={[styles.leaveCode, { color: tokens.textRoyal }]}>
                      {detailItem.applicationCode}
                    </Text>
                    <Text style={[styles.modalHeading, { color: tokens.textPrimary }]}>
                      {detailItem.leaveType}
                    </Text>
                  </View>
                  <Pressable onPress={() => setDetailItemId(null)} style={webNoOutline}>
                    <X size={20} color={tokens.textMuted} />
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.modalInfoBox,
                    {
                      backgroundColor: tokens.modalSummaryBg,
                      borderColor: tokens.modalSummaryBorder,
                    },
                  ]}
                >
                  <View style={[styles.infoRow, isRtl ? styles.rowReverse : styles.rowNormal]}>
                    <Text style={[styles.infoLbl, { color: tokens.textMuted }]}>
                      {t("academics.modalStudentLabel")}
                    </Text>
                    <Text style={[styles.infoVal, { color: tokens.textPrimary }]}>
                      {detailItem.studentName || studentDisplayLabel}
                    </Text>
                  </View>
                  <View style={[styles.infoRow, isRtl ? styles.rowReverse : styles.rowNormal]}>
                    <Text style={[styles.infoLbl, { color: tokens.textMuted }]}>
                      {t("academics.modalLeaveDatesLabel")}
                    </Text>
                    <Text style={[styles.infoVal, { color: tokens.textPrimary }]}>
                      {detailItem.startDate === detailItem.endDate
                        ? formatShortDateLabel(detailItem.startDate, locale)
                        : `${formatShortDateLabel(detailItem.startDate, locale)} – ${formatShortDateLabel(
                            detailItem.endDate,
                            locale,
                          )}`}
                    </Text>
                  </View>
                  <View style={[styles.infoRow, isRtl ? styles.rowReverse : styles.rowNormal]}>
                    <Text style={[styles.infoLbl, { color: tokens.textMuted }]}>
                      {t("academics.modalDurationLabel")}
                    </Text>
                    <Text style={[styles.infoVal, { color: tokens.textPrimary }]}>
                      {detailItem.daysCount === 1
                        ? t("academics.daySingle")
                        : t("academics.dayPlural", { count: detailItem.daysCount })}
                    </Text>
                  </View>
                  {detailItem.attachmentName ? (
                    <View style={[styles.infoRow, isRtl ? styles.rowReverse : styles.rowNormal]}>
                      <Text style={[styles.infoLbl, { color: tokens.textMuted }]}>
                        {t("academics.modalAttachmentLabel")}
                      </Text>
                      <Text style={[styles.infoVal, { color: tokens.textRoyal }]} numberOfLines={1}>
                        {detailItem.attachmentName}
                      </Text>
                    </View>
                  ) : null}
                  <View
                    style={[
                      styles.reasonBlock,
                      { borderTopColor: tokens.modalSummaryBorder },
                    ]}
                  >
                    <Text style={[styles.infoLbl, { color: tokens.textMuted }]}>
                      {t("academics.modalReasonLabel")}
                    </Text>
                    <Text style={[styles.reasonFullText, { color: tokens.textPrimary }]}>
                      {detailItem.reason}
                    </Text>
                  </View>
                </View>

                {/* Application Timeline */}
                <View style={styles.timelineCol}>
                  <Text style={[styles.timelineHeading, { color: tokens.textPrimary }]}>
                    {t("academics.modalTimelineHeading")}
                  </Text>
                  {[
                    {
                      label: t("academics.timelineSubmitted"),
                      sub: formatShortDateLabel(detailItem.createdAt.slice(0, 10), locale),
                      done: true,
                    },
                    {
                      label: t("academics.timelineUnderReview"),
                      sub: t("academics.timelineReviewerScope"),
                      done: true,
                    },
                    {
                      label:
                        detailItem.status === "APPROVED"
                          ? t("academics.timelineApprovedBy", {
                              name: detailItem.reviewerName || "School",
                            })
                          : detailItem.status === "REJECTED"
                            ? t("academics.timelineRejectedBy", {
                                name: detailItem.reviewerName || "School",
                              })
                            : detailItem.status === "CANCELLED"
                              ? t("academics.timelineCancelledBy")
                              : t("academics.timelineAwaiting"),
                      sub: detailItem.reviewedAt
                        ? formatShortDateLabel(detailItem.reviewedAt.slice(0, 10), locale)
                        : detailItem.status === "PENDING"
                          ? t("academics.timelinePendingSub")
                          : formatShortDateLabel(detailItem.updatedAt.slice(0, 10), locale),
                      done: detailItem.status !== "PENDING",
                    },
                  ].map((step, idx) => (
                    <View
                      key={`step-${idx}`}
                      style={[
                        styles.timelineRow,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <CheckCircle2
                        size={16}
                        color={step.done ? tokens.textPurple : tokens.textMuted}
                      />
                      <View style={styles.timelineStepCol}>
                        <Text style={[styles.timelineStepTitle, { color: tokens.textPrimary }]}>
                          {step.label}
                        </Text>
                        <Text style={[styles.timelineStepSub, { color: tokens.textMuted }]}>
                          {step.sub}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </Animated.View>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  rowNormal: { flexDirection: "row" },
  rowReverse: { flexDirection: "row-reverse" },
  sectionHeaderRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerLeft: {
    flex: 1,
    alignItems: "center",
    gap: 10,
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "700",
    flexShrink: 1,
  },
  tabsScrollRow: {
    gap: 7,
    paddingVertical: 2,
  },
  activeTabPill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: "center",
    gap: 5,
    shadowColor: "#813BFF",
    shadowOpacity: 0.34,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  activeTabText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  inactiveTabPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: "center",
    gap: 5,
  },
  inactiveTabText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  contentStack: { gap: 10 },
  dashCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  formTitleRow: {
    alignItems: "center",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  formHeading: {
    fontSize: 17,
    fontWeight: "700",
  },
  feedbackBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  feedbackRow: {
    alignItems: "flex-start",
    gap: 8,
  },
  feedbackTextCol: {
    flex: 1,
    gap: 2,
  },
  feedbackTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  feedbackBody: {
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 17,
  },
  viewStatusLink: {
    fontSize: 12.5,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  twoColRow: {
    gap: 10,
    alignItems: "flex-start",
  },
  colField: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
  },
  requiredMark: { color: "#DC2626" },
  pillSelectBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 38,
    alignItems: "center",
    gap: 6,
  },
  pillSelectText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
  },
  durationToggleCard: {
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    height: 38,
    alignItems: "center",
    gap: 3,
  },
  durBtnSlot: { flex: 1 },
  durActivePill: {
    borderRadius: 999,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  durActiveText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  durIdlePill: {
    borderRadius: 999,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  durIdleText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  multiDateCol: { gap: 4 },
  reasonBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 84,
    justifyContent: "space-between",
  },
  reasonInput: {
    fontSize: 12.5,
    fontWeight: "500",
    minHeight: 54,
    textAlignVertical: "top",
  },
  charCounter: {
    alignSelf: "flex-end",
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  attachCol: { gap: 5 },
  attachDropzone: {
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    paddingHorizontal: 11,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  attachLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 9,
  },
  attachTextCol: {
    flex: 1,
    minWidth: 0,
  },
  attachFileName: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  attachMeta: {
    fontSize: 11,
    fontWeight: "500",
  },
  attachActions: {
    alignItems: "center",
    gap: 6,
  },
  uploadPillBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: "center",
    gap: 5,
  },
  uploadPillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  removeFileBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  submitRow: {
    gap: 8,
    paddingTop: 2,
  },
  clearBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  submitBtnWrap: { flex: 1 },
  submitBtn: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  listStack: { gap: 10 },
  searchWrap: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 42,
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "500",
    paddingVertical: 6,
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 16.5,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 12.5,
    fontWeight: "500",
    textAlign: "center",
    lineHeight: 18,
  },
  leaveCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 8,
    shadowColor: "#171638",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  leaveCardTop: {
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  leaveCardTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  leaveCode: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  leaveTypeHeading: {
    fontSize: 16.5,
    fontWeight: "700",
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  leaveMetaRow: {
    flexWrap: "wrap",
    gap: 10,
  },
  metaItem: {
    alignItems: "center",
    gap: 4,
  },
  metaItemText: {
    fontSize: 12,
    fontWeight: "500",
  },
  reasonPreview: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  rejectionBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  rejectionText: {
    fontSize: 12,
    fontWeight: "600",
  },
  cardFooterRow: {
    paddingTop: 8,
    borderTopWidth: 1,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  viewDetailLink: {
    alignItems: "center",
    gap: 3,
  },
  viewDetailText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  cardFooterActions: {
    alignItems: "center",
    gap: 8,
  },
  cancelPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  cancelPillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  reapplyPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  reapplyPillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    padding: 14,
  },
  modalSheetOuter: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  pickerModalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  pickerOptionsList: { gap: 4 },
  pickerOptionRow: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "space-between",
  },
  pickerOptionText: { fontSize: 14 },
  detailModalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  modalHeaderRow: {
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  modalHeading: {
    fontSize: 17,
    fontWeight: "700",
  },
  modalInfoBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 7,
  },
  infoRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  infoLbl: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  infoVal: {
    fontSize: 12.5,
    fontWeight: "700",
    maxWidth: "62%",
  },
  reasonBlock: {
    paddingTop: 7,
    borderTopWidth: 1,
    gap: 3,
  },
  reasonFullText: {
    fontSize: 12.5,
    fontWeight: "500",
    lineHeight: 18,
  },
  timelineCol: { gap: 8 },
  timelineHeading: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  timelineRow: {
    alignItems: "flex-start",
    gap: 9,
  },
  timelineStepCol: {
    flex: 1,
    gap: 1,
  },
  timelineStepTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  timelineStepSub: {
    fontSize: 11.5,
    fontWeight: "500",
  },
});
