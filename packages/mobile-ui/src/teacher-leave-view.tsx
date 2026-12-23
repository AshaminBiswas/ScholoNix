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
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import {
  AlertCircle,
  Award,
  Calculator,
  Calendar,
  CalendarDays,
  CalendarX,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileCheck,
  FileText,
  Hourglass,
  Plus,
  RefreshCw,
  Save,
  School,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react-native";
import {
  type ResolvedThemeMode,
  type TeacherLeaveAttachmentItem,
  type TeacherLeaveBalanceSummary,
  type TeacherLeavePolicyConfig,
  type TeacherLeaveRequestItem,
} from "@scholonix/mobile-shared";

export type TeacherLeaveTab = "applications" | "balance" | "policy";
export type TeacherLeaveSortKey = "submitted-desc" | "start-desc" | "days-desc";

export interface TeacherLeaveSubmitPayload {
  requestId?: string;
  leaveType: "CASUAL" | "SICK" | "MEDICAL" | "EARNED" | "PERSONAL" | "DUTY" | "UNPAID";
  academicYear: string;
  durationMode: "FULL" | "HALF";
  halfDaySession?: "FIRST_HALF" | "SECOND_HALF" | null;
  fromDate: string;
  toDate: string;
  reason: string;
  contactNumber: string;
  alternateContact: string;
  saveAsDraft: boolean;
  attachments: TeacherLeaveAttachmentItem[];
}

export interface TeacherLeaveViewProps {
  mode: ResolvedThemeMode;
  schoolName: string;
  teacherPhone?: string | null;
  requests: TeacherLeaveRequestItem[];
  policy?: TeacherLeavePolicyConfig | null;
  balance?: TeacherLeaveBalanceSummary | null;
  loading?: boolean;
  refreshing?: boolean;
  errorMessage?: string | null;
  onBack: () => void;
  onRefresh: () => void;
  onUploadAttachment?: (file: { name: string; type: string; size: number; webFile?: File }) => Promise<TeacherLeaveAttachmentItem>;
  onSubmitLeave: (payload: TeacherLeaveSubmitPayload) => Promise<void>;
  onWithdrawLeave: (requestId: string) => Promise<void>;
  onRequestCancellation: (requestId: string, reason: string) => Promise<void>;
  onOpenAttachment?: (att: TeacherLeaveAttachmentItem) => Promise<void>;
}

const LEAVE_TYPE_OPTIONS: Array<{
  key: TeacherLeaveSubmitPayload["leaveType"];
  label: string;
}> = [
  { key: "CASUAL", label: "Casual Leave" },
  { key: "SICK", label: "Sick Leave" },
  { key: "MEDICAL", label: "Medical Leave" },
  { key: "EARNED", label: "Earned Leave" },
  { key: "PERSONAL", label: "Personal Leave" },
  { key: "UNPAID", label: "Unpaid Leave" },
];

const LEAVE_LABELS: Record<string, string> = {
  CASUAL: "Casual Leave",
  SICK: "Sick Leave",
  MEDICAL: "Medical Leave",
  EARNED: "Earned Leave",
  PERSONAL: "Personal Leave",
  DUTY: "Duty Leave",
  UNPAID: "Unpaid Leave",
};

const ACADEMIC_YEARS = ["2026 – 2027", "2025 – 2026", "2027 – 2028"];

const DEFAULT_POLICY: TeacherLeavePolicyConfig = {
  academicYear: "2026 – 2027",
  minNoticeHours: 48,
  maxConsecutiveDays: 7,
  retrospectiveMedicalDays: 3,
  reportingAuthority: "Academic Coordinator",
  finalApprover: "School Principal",
  expectedTurnaround: "Within 24 Hours",
  emergencyNote:
    "Emergency same-day leave must be notified to the Academic Coordinator by phone before 07:30 AM for substitute class arrangement.",
  categories: [
    {
      leaveType: "CASUAL",
      label: "Casual Leave",
      annualQuota: 4,
      allowHalfDay: true,
      requiresDocumentAfterDays: null,
      carryForwardMax: 0,
      description:
        "For personal errands or urgent domestic work. Unused days do not carry forward.",
    },
    {
      leaveType: "SICK",
      label: "Sick & Medical Leave",
      annualQuota: 5,
      allowHalfDay: true,
      requiresDocumentAfterDays: 2,
      carryForwardMax: 0,
      description:
        "Medical certificate required if absence exceeds 2 consecutive working days.",
    },
    {
      leaveType: "EARNED",
      label: "Earned Leave",
      annualQuota: 3,
      allowHalfDay: false,
      requiresDocumentAfterDays: null,
      carryForwardMax: 2,
      description:
        "Up to 2 unused days carry forward to the next academic year for confirmed faculty.",
    },
  ],
};

function CalendarClockIllustration() {
  return (
    <Svg width={94} height={78} viewBox="0 0 104 86" fill="none">
      <Path d="M16 74C8 66 6 54 12 46C18 52 21 63 16 74Z" fill="#34D399" fillOpacity={0.85} />
      <Path d="M22 76C16 71 12 63 14 56C20 60 23 68 22 76Z" fill="#10B981" fillOpacity={0.9} />
      <Path d="M88 70C95 61 98 48 92 38C85 46 83 58 88 70Z" fill="#34D399" fillOpacity={0.85} />
      <Rect x={20} y={16} width={62} height={58} rx={10} fill="#FFFFFF" fillOpacity={0.96} />
      <Path d="M20 26C20 20.4772 24.4772 16 30 16H72C77.5228 16 82 20.4772 82 26V30H20V26Z" fill="#A78BFA" />
      <Rect x={33} y={9} width={6} height={14} rx={3} fill="#EDE9FE" />
      <Rect x={63} y={9} width={6} height={14} rx={3} fill="#EDE9FE" />
      <Rect x={28} y={36} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={42} y={36} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={56} y={36} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={28} y={48} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={42} y={48} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={56} y={48} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={28} y={60} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Rect x={42} y={60} width={10} height={8} rx={2} fill="#E0E7FF" />
      <Path d="M30 40L32.2 42.2L36 38" stroke="#10B981" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={77} cy={64} r={15} fill="#7C3AED" stroke="#EDE9FE" strokeWidth={2.5} />
      <Circle cx={77} cy={64} r={11.5} fill="#F5F3FF" />
      <Path d="M77 57V64L81.5 67" stroke="#080B63" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function formatDateRangeLines(from?: string, to?: string): { top: string; bottom: string } {
  if (!from) return { top: "—", bottom: "" };
  const s = new Date(`${from.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(s.getTime())) return { top: from, bottom: "" };
  const sDay = String(s.getUTCDate()).padStart(2, "0");
  const sMon = s.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
  const sYr = String(s.getUTCFullYear());

  if (!to || to.slice(0, 10) === from.slice(0, 10)) {
    return { top: `${sDay} ${sMon}`, bottom: sYr };
  }
  const e = new Date(`${to.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(e.getTime())) return { top: `${sDay} ${sMon}`, bottom: sYr };
  const eDay = String(e.getUTCDate()).padStart(2, "0");
  const eMon = e.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
  const eYr = String(e.getUTCFullYear());
  if (sMon === eMon && sYr === eYr) {
    return { top: `${sDay} – ${eDay}`, bottom: `${sMon} ${sYr}` };
  }
  return { top: `${sDay} ${sMon}`, bottom: `– ${eDay} ${eMon}` };
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function computeDays(fromDate: string, toDate: string, mode: "FULL" | "HALF"): number {
  if (mode === "HALF") return 0.5;
  const s = new Date(`${fromDate}T00:00:00Z`);
  const e = new Date(`${toDate}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 0;
  const diff = Math.floor((e.getTime() - s.getTime()) / 86_400_000) + 1;
  return diff;
}

export function TeacherLeaveView({
  mode,
  schoolName,
  teacherPhone,
  requests,
  policy: policyProp,
  balance: balanceProp,
  loading = false,
  refreshing = false,
  errorMessage = null,
  onRefresh,
  onUploadAttachment,
  onSubmitLeave,
  onWithdrawLeave,
  onRequestCancellation,
  onOpenAttachment,
}: TeacherLeaveViewProps) {
  const isDark = mode === "dark";
  const policy = policyProp ?? DEFAULT_POLICY;

  const palette = useMemo(
    () => ({
      bg: isDark ? "#0D0F21" : "#F3F0FF",
      card: isDark ? "#171A33" : "#FFFFFF",
      surface: isDark ? "#1E2240" : "#F7F8FF",
      lavender: isDark ? "#281D4D" : "#F1ECFF",
      border: isDark ? "#2E335C" : "#E5E7F5",
      text: isDark ? "#F5F7FF" : "#17172E",
      muted: isDark ? "#A1A7C8" : "#686B85",
      primary: "#6815F5",
      deepPurple: isDark ? "#C4B5FD" : "#080B63",
      electricBlue: "#1535D9",
      successBg: isDark ? "#0A3A2B" : "#E6F9F2",
      successFg: isDark ? "#6EE7B7" : "#065F46",
      blueBg: isDark ? "#13294B" : "#EBF3FF",
      blueFg: isDark ? "#93C5FD" : "#1E40AF",
      warnBg: isDark ? "#452A06" : "#FFF4E5",
      warnFg: isDark ? "#FCD34D" : "#92400E",
      pinkBg: isDark ? "#4A1230" : "#FCE7F3",
      pinkFg: isDark ? "#F9A8D4" : "#9D174D",
    }),
    [isDark],
  );

  // Navigation & filter state
  const [activeTab, setActiveTab] = useState<TeacherLeaveTab>("applications");
  const [balanceYear, setBalanceYear] = useState(policy.academicYear || "2026 – 2027");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<TeacherLeaveSortKey>("submitted-desc");
  const [filterOpen, setFilterOpen] = useState(false);

  // Modals
  const [selectedDetail, setSelectedDetail] = useState<TeacherLeaveRequestItem | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<TeacherLeaveRequestItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TeacherLeaveRequestItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [busyAction, setBusyAction] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Apply / Edit Form
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formType, setFormType] = useState<TeacherLeaveSubmitPayload["leaveType"]>("CASUAL");
  const [formDuration, setFormDuration] = useState<"FULL" | "HALF">("FULL");
  const [formHalfSession, setFormHalfSession] = useState<"FIRST_HALF" | "SECOND_HALF">("FIRST_HALF");
  const [formStartDate, setFormStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formEndDate, setFormEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formReason, setFormReason] = useState("");
  const [formContact, setFormContact] = useState(teacherPhone || "");
  const [formAltContact, setFormAltContact] = useState("");
  const [formAttachments, setFormAttachments] = useState<TeacherLeaveAttachmentItem[]>([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2600);
  };

  // Balance calculations (prefer authoritative backend summary; fallback compute locally)
  const balance: TeacherLeaveBalanceSummary = useMemo(() => {
    if (balanceProp && balanceProp.academicYear === balanceYear) return balanceProp;
    const totalEntitled = policy.categories.reduce((s, c) => s + c.annualQuota, 0);
    const scoped = requests.filter((r) => !r.academicYear || r.academicYear === balanceYear);
    const breakdown = policy.categories.map((cat) => {
      const match = (lt: string) =>
        lt === cat.leaveType ||
        (cat.leaveType === "SICK" && lt === "MEDICAL") ||
        (cat.leaveType === "CASUAL" && lt === "PERSONAL");
      const used = scoped
        .filter((r) => match(r.leaveType) && (r.status === "APPROVED" || r.status === "CANCEL_REQUESTED"))
        .reduce((s, r) => s + (r.daysCount || 0), 0);
      const pending = scoped
        .filter((r) => match(r.leaveType) && r.status === "PENDING")
        .reduce((s, r) => s + (r.daysCount || 0), 0);
      return {
        leaveType: cat.leaveType,
        label: cat.label,
        entitled: cat.annualQuota,
        used,
        pending,
        remaining: Math.max(0, cat.annualQuota - used - pending),
        carryForward: cat.carryForwardMax,
      };
    });
    const used = breakdown.reduce((s, b) => s + b.used, 0);
    const pending = breakdown.reduce((s, b) => s + b.pending, 0);
    return {
      academicYear: balanceYear,
      totalEntitled,
      used,
      pending,
      remaining: Math.max(0, totalEntitled - used - pending),
      carryForward: breakdown.reduce((s, b) => s + b.carryForward, 0),
      unpaidTaken: scoped
        .filter((r) => r.leaveType === "UNPAID" && r.status === "APPROVED")
        .reduce((s, r) => s + (r.daysCount || 0), 0),
      categories: policy.categories,
      breakdown,
      monthlyHistory: balanceProp?.monthlyHistory ?? [],
    };
  }, [balanceProp, balanceYear, policy.categories, requests]);

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "APPROVED":
        return { label: "Approved", bg: palette.successBg, fg: palette.successFg };
      case "PENDING":
        return { label: "Pending", bg: palette.warnBg, fg: palette.warnFg };
      case "REJECTED":
        return { label: "Rejected", bg: palette.pinkBg, fg: palette.pinkFg };
      case "CANCEL_REQUESTED":
        return { label: "Cancel Req", bg: palette.lavender, fg: palette.primary };
      case "WITHDRAWN":
        return { label: "Withdrawn", bg: palette.surface, fg: palette.muted };
      case "CANCELLED":
        return { label: "Cancelled", bg: palette.surface, fg: palette.muted };
      case "DRAFT":
      default:
        return { label: "Draft", bg: palette.blueBg, fg: palette.blueFg };
    }
  };

  const hasActiveFilter = statusFilter !== "ALL" || typeFilter !== "ALL" || sortBy !== "submitted-desc";

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = requests.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (typeFilter !== "ALL" && item.leaveType !== typeFilter) return false;
      if (!q) return true;
      const lbl = LEAVE_LABELS[item.leaveType] || item.leaveType;
      return (
        lbl.toLowerCase().includes(q) ||
        item.reason.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q) ||
        (item.fromDate || "").includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "start-desc") return (b.fromDate || "").localeCompare(a.fromDate || "");
      if (sortBy === "days-desc") return (b.daysCount || 0) - (a.daysCount || 0);
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });
  }, [requests, searchQuery, statusFilter, typeFilter, sortBy]);

  const formDays = computeDays(formStartDate, formEndDate, formDuration);

  const balanceForType = (lt: string) => {
    if (lt === "UNPAID") return "Unlimited";
    const row = balance.breakdown.find(
      (b) =>
        b.leaveType === lt ||
        (b.leaveType === "SICK" && lt === "MEDICAL") ||
        (b.leaveType === "CASUAL" && lt === "PERSONAL"),
    );
    return row ? `${row.remaining} left` : "Available";
  };

  const openApplyForm = (prefill?: TeacherLeaveRequestItem, asEdit = false) => {
    setEditingId(asEdit && prefill ? prefill.id : undefined);
    setFormType(
      ((prefill?.leaveType as TeacherLeaveSubmitPayload["leaveType"]) || "CASUAL"),
    );
    setFormDuration(prefill?.durationMode === "HALF" ? "HALF" : "FULL");
    setFormHalfSession(prefill?.halfDaySession === "SECOND_HALF" ? "SECOND_HALF" : "FIRST_HALF");
    const today = new Date().toISOString().slice(0, 10);
    setFormStartDate((asEdit ? prefill?.fromDate : today) || today);
    setFormEndDate((asEdit ? prefill?.toDate : today) || today);
    setFormReason(asEdit ? prefill?.reason || "" : "");
    setFormContact(prefill?.contactNumber || teacherPhone || "");
    setFormAltContact(prefill?.alternateContact || "");
    setFormAttachments(asEdit ? prefill?.attachments ?? [] : []);
    setFormError(null);
    setSelectedDetail(null);
    setFormOpen(true);
  };

  const handlePickDocument = () => {
    if (!onUploadAttachment) return;
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".pdf,.jpg,.jpeg,.png";
      input.onchange = async () => {
        const f = input.files?.[0];
        if (!f) return;
        setUploadingDoc(true);
        setFormError(null);
        try {
          const uploaded = await onUploadAttachment({
            name: f.name,
            type: f.type || "application/octet-stream",
            size: f.size,
            webFile: f,
          });
          setFormAttachments((prev) => [...prev, uploaded]);
          showToast("Document attached securely");
        } catch (err) {
          setFormError(err instanceof Error ? err.message : "Upload failed");
        } finally {
          setUploadingDoc(false);
        }
      };
      input.click();
    }
  };

  const validateAndConfirm = (saveAsDraft: boolean) => {
    setFormError(null);
    if (formDays <= 0) {
      setFormError("End Date must be on or after the Start Date.");
      return;
    }
    if (formReason.trim().length < 5) {
      setFormError("Please enter a brief reason (minimum 5 characters).");
      return;
    }
    if (saveAsDraft) {
      void executeSubmit(true);
      return;
    }
    setConfirmOpen(true);
  };

  const executeSubmit = async (saveAsDraft: boolean) => {
    setBusyAction(true);
    setConfirmOpen(false);
    try {
      await onSubmitLeave({
        requestId: editingId,
        leaveType: formType,
        academicYear: balanceYear,
        durationMode: formDuration,
        halfDaySession: formDuration === "HALF" ? formHalfSession : null,
        fromDate: formStartDate,
        toDate: formDuration === "HALF" ? formStartDate : formEndDate,
        reason: formReason.trim(),
        contactNumber: formContact.trim(),
        alternateContact: formAltContact.trim(),
        saveAsDraft,
        attachments: formAttachments,
      });
      setFormOpen(false);
      showToast(saveAsDraft ? "Leave saved as draft" : "Leave application submitted!");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to submit leave request");
    } finally {
      setBusyAction(false);
    }
  };

  const handleWithdraw = async () => {
    if (!withdrawTarget) return;
    setBusyAction(true);
    try {
      await onWithdrawLeave(withdrawTarget.id);
      if (selectedDetail?.id === withdrawTarget.id) setSelectedDetail(null);
      setWithdrawTarget(null);
      showToast("Application withdrawn & balance restored");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Withdraw failed");
    } finally {
      setBusyAction(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!cancelTarget || cancelReason.trim().length < 3) return;
    setBusyAction(true);
    try {
      await onRequestCancellation(cancelTarget.id, cancelReason.trim());
      setCancelTarget(null);
      setCancelReason("");
      setSelectedDetail(null);
      showToast("Cancellation request sent to Principal");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Cancellation request failed");
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={[styles.root, { backgroundColor: palette.bg }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 112 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.primary}
            colors={[palette.primary]}
          />
        }
      >
        {/* Gradient Header */}
        <LinearGradient
          colors={["#080B63", "#1535D9", "#6815F5"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroBlob1} />
          <View style={styles.heroBlob2} />
          <View style={styles.between}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.heroTitleRow}>
                <Text style={styles.heroTitle}>Leave Application</Text>
              </View>
              <Text style={styles.heroSub} numberOfLines={1}>
                {schoolName}
              </Text>
            </View>
            <CalendarClockIllustration />
          </View>
        </LinearGradient>

        <View style={styles.main}>
          {/* Leave Balance Summary Card */}
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              Leave Balance{" "}
              <Text style={{ fontSize: 12, fontWeight: "500", color: palette.muted }}>
                (This Academic Year)
              </Text>
            </Text>

            <View style={styles.statGrid}>
              {[
                { label: "Total Leave", val: balance.totalEntitled, bg: palette.successBg, fg: palette.successFg, icon: <CalendarDays size={15} color={palette.successFg} /> },
                { label: "Used", val: balance.used, bg: palette.blueBg, fg: palette.blueFg, icon: <CheckCircle2 size={15} color={palette.electricBlue} /> },
                { label: "Pending", val: balance.pending, bg: palette.lavender, fg: palette.deepPurple, icon: <Hourglass size={15} color={palette.primary} /> },
                { label: "Remaining", val: balance.remaining, bg: palette.pinkBg, fg: palette.pinkFg, icon: <CalendarX size={15} color={palette.pinkFg} /> },
              ].map((st) => (
                <Pressable
                  key={st.label}
                  onPress={() => setActiveTab("balance")}
                  style={[styles.statTile, { backgroundColor: st.bg, borderColor: palette.border }]}
                >
                  <View style={styles.between}>
                    <View style={[styles.statIcon, { backgroundColor: isDark ? "rgba(255,255,255,0.12)" : "#FFFFFF" }]}>
                      {st.icon}
                    </View>
                    <Text style={[styles.statNum, { color: palette.text }]}>{st.val}</Text>
                  </View>
                  <Text style={[styles.statLabel, { color: st.fg }]} numberOfLines={1}>
                    {st.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable onPress={() => openApplyForm()} accessibilityRole="button">
              <LinearGradient
                colors={["#6815F5", "#1535D9"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaBtn}
              >
                <Plus size={19} color="#FFFFFF" />
                <Text style={styles.ctaText}>Apply for Leave</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {/* 3 Navigation Tabs */}
          <View
            style={[
              styles.tabShell,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            {(
              [
                { key: "applications", label: "My Applications" },
                { key: "balance", label: "Leave Balance" },
                { key: "policy", label: "Leave Policy" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  style={{ flex: 1 }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  {active ? (
                    <LinearGradient
                      colors={["#A52BFF", "#6815F5", "#1535D9"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.tabActive}
                    >
                      <Text style={styles.tabTextActive} numberOfLines={1}>
                        {tab.label}
                      </Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.tabInactive}>
                      <Text style={[styles.tabTextInactive, { color: palette.text }]} numberOfLines={1}>
                        {tab.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          {errorMessage ? (
            <View style={[styles.errorBox, { backgroundColor: palette.pinkBg, borderColor: palette.pinkFg }]}>
              <Text style={{ color: palette.pinkFg, fontSize: 12, fontWeight: "700" }}>{errorMessage}</Text>
            </View>
          ) : null}

          {/* TAB 1: MY APPLICATIONS */}
          {activeTab === "applications" ? (
            <>
              <View style={styles.searchRow}>
                <View style={[styles.searchBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Search size={16} color={palette.muted} />
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search leave applications..."
                    placeholderTextColor={palette.muted}
                    style={[
                      styles.searchInput,
                      { color: palette.text },
                      Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                    ]}
                  />
                </View>
                <Pressable
                  onPress={() => setFilterOpen(true)}
                  style={[styles.filterBtn, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <SlidersHorizontal size={18} color={palette.text} />
                  {hasActiveFilter ? <View style={styles.filterDot} /> : null}
                </Pressable>
              </View>

              {hasActiveFilter ? (
                <View style={[styles.activeFilterBar, { backgroundColor: palette.lavender }]}>
                  <Text style={{ fontSize: 12, color: palette.text, fontWeight: "600" }}>
                    {[statusFilter !== "ALL" ? statusFilter : null, typeFilter !== "ALL" ? typeFilter : null]
                      .filter(Boolean)
                      .join(" • ") || "Sorted"}{" "}
                    — {filteredRequests.length} shown
                  </Text>
                  <Pressable
                    onPress={() => {
                      setStatusFilter("ALL");
                      setTypeFilter("ALL");
                      setSortBy("submitted-desc");
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: palette.primary }}>Clear</Text>
                  </Pressable>
                </View>
              ) : null}

              {loading && requests.length === 0 ? (
                <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <ActivityIndicator color={palette.primary} />
                </View>
              ) : filteredRequests.length === 0 ? (
                <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <View style={[styles.emptyIcon, { backgroundColor: palette.lavender }]}>
                    <Calendar size={24} color={palette.primary} />
                  </View>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    No Leave Applications Found
                  </Text>
                  <Text style={{ fontSize: 12, color: palette.muted, textAlign: "center" }}>
                    Try adjusting your search or filter criteria, or submit a new leave request.
                  </Text>
                </View>
              ) : (
                filteredRequests.map((req) => {
                  const range = formatDateRangeLines(req.fromDate || req.startDate, req.toDate || req.endDate);
                  const st = getStatusStyle(req.status);
                  const days = req.daysCount ?? 1;
                  return (
                    <Pressable
                      key={req.id}
                      onPress={() => setSelectedDetail(req)}
                      style={[
                        styles.appCard,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <View style={[styles.dateBox, { backgroundColor: palette.lavender }]}>
                        <Text style={[styles.dateTop, { color: palette.deepPurple }]}>
                          {range.top}
                        </Text>
                        {range.bottom ? (
                          <Text style={[styles.dateTop, { color: palette.deepPurple }]}>
                            {range.bottom}
                          </Text>
                        ) : null}
                        <Text style={[styles.dateDays, { color: palette.primary }]}>
                          ({days} {days === 1 ? "Day" : "Days"})
                        </Text>
                      </View>

                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.appTitle, { color: palette.text }]} numberOfLines={1}>
                          {LEAVE_LABELS[req.leaveType] || req.leaveType}
                        </Text>
                        <Text style={{ fontSize: 12, color: palette.muted }} numberOfLines={1}>
                          Reason: {req.reason}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                          <Calendar size={12} color={palette.muted} />
                          <Text style={{ fontSize: 11, color: palette.muted }}>
                            Applied on: {formatTimestamp(req.createdAt)}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                          <Text style={[styles.statusText, { color: st.fg }]}>{st.label}</Text>
                        </View>
                        <ChevronRight size={17} color={palette.muted} />
                      </View>
                    </Pressable>
                  );
                })
              )}
            </>
          ) : null}

          {/* TAB 2: LEAVE BALANCE */}
          {activeTab === "balance" ? (
            <View style={{ gap: 10 }}>
              <View style={[styles.yearBar, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <School size={17} color={palette.primary} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>
                    Academic Year
                  </Text>
                </View>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {ACADEMIC_YEARS.slice(0, 2).map((yr) => {
                    const active = balanceYear === yr;
                    return (
                      <Pressable
                        key={yr}
                        onPress={() => setBalanceYear(yr)}
                        style={[
                          styles.chipSm,
                          {
                            backgroundColor: active ? palette.primary : palette.surface,
                            borderColor: active ? palette.primary : palette.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: active ? "#FFFFFF" : palette.text }}>
                          {yr}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {balance.breakdown.map((row) => {
                const pct = row.entitled > 0 ? Math.min(100, Math.round(((row.used + row.pending) / row.entitled) * 100)) : 0;
                const isLow = row.remaining === 0;
                return (
                  <View
                    key={row.leaveType}
                    style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}
                  >
                    <View style={styles.between}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                        <View style={[styles.catIconBox, { backgroundColor: palette.lavender }]}>
                          <Award size={18} color={palette.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.cardTitle, { color: palette.text }]}>{row.label}</Text>
                          <Text style={{ fontSize: 12, color: palette.muted }}>
                            {row.entitled} Entitled • {row.used} Used • {row.pending} Pending
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.statusPill, { backgroundColor: isLow ? palette.pinkBg : palette.successBg }]}>
                        <Text style={[styles.statusText, { color: isLow ? palette.pinkFg : palette.successFg }]}>
                          {row.remaining} Left
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: palette.lavender }]}>
                      <LinearGradient
                        colors={isLow ? ["#EC4899", "#F472B6"] : ["#6815F5", "#1535D9"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={[styles.progressFill, { width: `${pct}%` }]}
                      />
                    </View>
                  </View>
                );
              })}

              <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={styles.row2}>
                  <View style={[styles.miniStatBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                    <Text style={{ fontSize: 11, color: palette.muted }}>Carry-Forward</Text>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: palette.text }}>
                      {balance.carryForward} Days
                    </Text>
                  </View>
                  <View style={[styles.miniStatBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                    <Text style={{ fontSize: 11, color: palette.muted }}>Unpaid Taken</Text>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: palette.text }}>
                      {balance.unpaidTaken} Days
                    </Text>
                  </View>
                </View>
              </View>

              <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>Monthly Leave History</Text>
                {balance.monthlyHistory.length === 0 ? (
                  <Text style={{ fontSize: 12, color: palette.muted }}>No approved or pending leave recorded yet.</Text>
                ) : (
                  balance.monthlyHistory.map((m) => (
                    <View key={m.monthKey} style={[styles.kvRow, { borderBottomColor: palette.border }]}>
                      <Text style={{ fontSize: 13, color: palette.text }}>{m.label}</Text>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: palette.primary }}>
                        {m.approvedDays}d Approved
                        {m.pendingDays > 0 ? ` • ${m.pendingDays}d Pending` : ""}
                      </Text>
                    </View>
                  ))
                )}
              </View>
            </View>
          ) : null}

          {/* TAB 3: LEAVE POLICY */}
          {activeTab === "policy" ? (
            <View style={{ gap: 10 }}>
              <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <ShieldCheck size={18} color={palette.primary} />
                  <Text style={[styles.cardTitle, { color: palette.text }]}>General Leave Policy</Text>
                </View>
                {[
                  ["Minimum Notice Period", `${policy.minNoticeHours} Hours Prior`],
                  ["Max Consecutive Days", `${policy.maxConsecutiveDays} Working Days`],
                  ["Retrospective Leave", `Within ${policy.retrospectiveMedicalDays} Days (Medical)`],
                ].map(([k, v]) => (
                  <View key={k} style={[styles.kvRow, { borderBottomColor: palette.border }]}>
                    <Text style={{ fontSize: 12, color: palette.muted }}>{k}</Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>{v}</Text>
                  </View>
                ))}
              </View>

              <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <FileCheck size={18} color={palette.electricBlue} />
                  <Text style={[styles.cardTitle, { color: palette.text }]}>Category-Wise Rules</Text>
                </View>
                {policy.categories.map((cat) => (
                  <View
                    key={cat.leaveType}
                    style={[styles.ruleBox, { backgroundColor: palette.surface, borderColor: palette.border }]}
                  >
                    <View style={styles.between}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>
                        {cat.label} ({cat.annualQuota} Days/Yr)
                      </Text>
                      <View
                        style={[
                          styles.statusPill,
                          {
                            backgroundColor:
                              cat.carryForwardMax > 0
                                ? palette.successBg
                                : cat.requiresDocumentAfterDays
                                  ? palette.blueBg
                                  : palette.lavender,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            {
                              color:
                                cat.carryForwardMax > 0
                                  ? palette.successFg
                                  : cat.requiresDocumentAfterDays
                                    ? palette.blueFg
                                    : palette.primary,
                            },
                          ]}
                        >
                          {cat.carryForwardMax > 0
                            ? "Carry-Forward"
                            : cat.requiresDocumentAfterDays
                              ? `Doc > ${cat.requiresDocumentAfterDays} Days`
                              : cat.allowHalfDay
                                ? "Half-Day OK"
                                : "Full Day"}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 17 }}>
                      {cat.description}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Clock size={18} color={palette.successFg} />
                  <Text style={[styles.cardTitle, { color: palette.text }]}>Approval Hierarchy & SLA</Text>
                </View>
                {[
                  ["Reporting Authority", policy.reportingAuthority],
                  ["Final Approver", policy.finalApprover],
                  ["Expected Turnaround", policy.expectedTurnaround],
                ].map(([k, v]) => (
                  <View key={k} style={[styles.kvRow, { borderBottomColor: palette.border }]}>
                    <Text style={{ fontSize: 12, color: palette.muted }}>{k}</Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: k === "Expected Turnaround" ? palette.primary : palette.text }}>
                      {v}
                    </Text>
                  </View>
                ))}
                <View style={[styles.calloutBox, { backgroundColor: palette.warnBg }]}>
                  <Text style={{ fontSize: 12, color: palette.warnFg, lineHeight: 17 }}>
                    {policy.emergencyNote}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* FILTER & SORT SHEET */}
      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <View style={styles.overlayBottom}>
          <View style={[styles.sheet, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.between}>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>Filter & Sort Applications</Text>
              <Pressable onPress={() => setFilterOpen(false)} style={[styles.closeCircle, { backgroundColor: palette.lavender }]}>
                <X size={17} color={palette.primary} />
              </Pressable>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: palette.text }]}>Status</Text>
              <View style={styles.chipWrap}>
                {["ALL", "PENDING", "APPROVED", "REJECTED", "DRAFT", "WITHDRAWN", "CANCEL_REQUESTED"].map((st) => (
                  <Pressable
                    key={st}
                    onPress={() => setStatusFilter(st)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: statusFilter === st ? palette.primary : palette.surface,
                        borderColor: statusFilter === st ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: statusFilter === st ? "#FFFFFF" : palette.text }}>
                      {st === "ALL" ? "All" : st.replace("_", " ")}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: palette.text }]}>Leave Type</Text>
              <View style={styles.chipWrap}>
                {["ALL", "CASUAL", "SICK", "MEDICAL", "EARNED", "PERSONAL", "UNPAID"].map((tp) => (
                  <Pressable
                    key={tp}
                    onPress={() => setTypeFilter(tp)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: typeFilter === tp ? palette.primary : palette.surface,
                        borderColor: typeFilter === tp ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: typeFilter === tp ? "#FFFFFF" : palette.text }}>
                      {tp === "ALL" ? "All" : LEAVE_LABELS[tp] || tp}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: palette.text }]}>Sort By</Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    { key: "submitted-desc", label: "Newest First" },
                    { key: "start-desc", label: "Start Date" },
                    { key: "days-desc", label: "Duration" },
                  ] as const
                ).map((s) => (
                  <Pressable
                    key={s.key}
                    onPress={() => setSortBy(s.key)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: sortBy === s.key ? palette.primary : palette.surface,
                        borderColor: sortBy === s.key ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: sortBy === s.key ? "#FFFFFF" : palette.text }}>
                      {s.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.row2}>
              <Pressable
                onPress={() => {
                  setStatusFilter("ALL");
                  setTypeFilter("ALL");
                  setSortBy("submitted-desc");
                  setFilterOpen(false);
                }}
                style={[styles.secondaryBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>Reset</Text>
              </Pressable>
              <Pressable onPress={() => setFilterOpen(false)} style={{ flex: 1 }}>
                <LinearGradient colors={["#6815F5", "#1535D9"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaBtn}>
                  <Text style={styles.ctaText}>Apply Filters</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* SCREEN 4: APPLY / EDIT LEAVE FORM */}
      {formOpen ? (
        <Modal visible={formOpen} animationType="slide" onRequestClose={() => setFormOpen(false)}>
          <SafeAreaView edges={["top"]} style={[styles.root, { backgroundColor: palette.bg }]}>
            <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
              <LinearGradient
                colors={["#080B63", "#1535D9", "#6815F5"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.hero}
              >
                <View style={styles.between}>
                  <View style={styles.heroTitleRow}>
                    <Text style={styles.heroTitle}>
                      {editingId ? "Edit Leave Request" : "Apply for Leave"}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={styles.headerPillWhite}>
                      <Text style={{ fontSize: 11, fontWeight: "800", color: "#080B63" }}>
                        {balance.remaining} Left
                      </Text>
                    </View>
                    <Pressable onPress={() => setFormOpen(false)} style={styles.backBtn} accessibilityLabel="Close">
                      <X size={18} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              </LinearGradient>

              <View style={styles.main}>
                {formError ? (
                  <View style={[styles.errorBanner, { backgroundColor: palette.pinkBg, borderColor: palette.pinkFg }]}>
                    <AlertCircle size={17} color={palette.pinkFg} />
                    <Text style={{ flex: 1, fontSize: 12, color: palette.pinkFg, fontWeight: "600" }}>
                      {formError}
                    </Text>
                  </View>
                ) : null}

                <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <View style={styles.between}>
                    <Text style={[styles.cardTitle, { color: palette.text }]}>Leave Details</Text>
                    <View style={[styles.statusPill, { backgroundColor: palette.lavender }]}>
                      <Text style={[styles.statusText, { color: palette.primary }]}>
                        {LEAVE_LABELS[formType]}: {balanceForType(formType)}
                      </Text>
                    </View>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.label, { color: palette.text }]}>Leave Type</Text>
                    <View style={styles.chipWrap}>
                      {LEAVE_TYPE_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.key}
                          onPress={() => setFormType(opt.key)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: formType === opt.key ? palette.primary : palette.surface,
                              borderColor: formType === opt.key ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: formType === opt.key ? "#FFFFFF" : palette.text }}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <View style={{ gap: 6 }}>
                    <Text style={[styles.label, { color: palette.text }]}>Duration Mode</Text>
                    <View style={[styles.segmentTrack, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                      {(["FULL", "HALF"] as const).map((dm) => {
                        const active = formDuration === dm;
                        return (
                          <Pressable
                            key={dm}
                            onPress={() => {
                              setFormDuration(dm);
                              if (dm === "HALF") setFormEndDate(formStartDate);
                            }}
                            style={{ flex: 1 }}
                          >
                            {active ? (
                              <LinearGradient colors={["#A52BFF", "#6815F5", "#1535D9"]} style={styles.tabActive}>
                                <Text style={styles.tabTextActive}>
                                  {dm === "FULL" ? "Full Day" : "Half Day"}
                                </Text>
                              </LinearGradient>
                            ) : (
                              <View style={styles.tabInactive}>
                                <Text style={[styles.tabTextInactive, { color: palette.muted }]}>
                                  {dm === "FULL" ? "Full Day" : "Half Day"}
                                </Text>
                              </View>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {formDuration === "HALF" ? (
                    <View style={styles.row2}>
                      {(
                        [
                          { key: "FIRST_HALF", label: "First Half (08–12)" },
                          { key: "SECOND_HALF", label: "Second Half (12–04)" },
                        ] as const
                      ).map((hs) => (
                        <Pressable
                          key={hs.key}
                          onPress={() => setFormHalfSession(hs.key)}
                          style={[
                            styles.chip,
                            {
                              flex: 1,
                              alignItems: "center",
                              backgroundColor: formHalfSession === hs.key ? palette.lavender : palette.surface,
                              borderColor: formHalfSession === hs.key ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: formHalfSession === hs.key ? palette.primary : palette.text }}>
                            {hs.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}

                  <View style={styles.row2}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.label, { color: palette.text }]}>Start Date</Text>
                      <TextInput
                        value={formStartDate}
                        onChangeText={(txt) => {
                          setFormStartDate(txt);
                          if (formDuration === "HALF") setFormEndDate(txt);
                        }}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={palette.muted}
                        style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text }]}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.label, { color: palette.text }]}>End Date</Text>
                      <TextInput
                        value={formDuration === "HALF" ? formStartDate : formEndDate}
                        editable={formDuration === "FULL"}
                        onChangeText={setFormEndDate}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={palette.muted}
                        style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text }]}
                      />
                    </View>
                  </View>

                  <View style={[styles.daysBanner, { backgroundColor: palette.lavender }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Calculator size={17} color={palette.primary} />
                      <Text style={{ fontSize: 12, fontWeight: "600", color: palette.text }}>
                        Total Leave Days
                      </Text>
                    </View>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: palette.deepPurple }}>
                      {formDays > 0 ? `${formDays} ${formDays === 1 ? "Day" : "Days"}` : "Invalid range"}
                    </Text>
                  </View>
                </View>

                <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>Reason & Documents</Text>
                  <TextInput
                    value={formReason}
                    onChangeText={setFormReason}
                    placeholder="Briefly explain the reason for your leave request..."
                    placeholderTextColor={palette.muted}
                    multiline
                    style={[
                      styles.input,
                      { minHeight: 80, textAlignVertical: "top", backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
                    ]}
                  />

                  {onUploadAttachment ? (
                    <Pressable
                      disabled={uploadingDoc}
                      onPress={handlePickDocument}
                      style={[styles.dropzone, { backgroundColor: isDark ? "#20183D" : "#F5F1FF", borderColor: palette.primary }]}
                    >
                      {uploadingDoc ? (
                        <ActivityIndicator size="small" color={palette.primary} />
                      ) : (
                        <Upload size={22} color={palette.primary} />
                      )}
                      <Text style={{ fontSize: 12, fontWeight: "700", color: palette.primary }}>
                        Tap to attach PDF, JPG, or PNG
                      </Text>
                      <Text style={{ fontSize: 11, color: palette.muted }}>
                        Stored securely in ImageKit (R2 Ready)
                      </Text>
                    </Pressable>
                  ) : null}

                  {formAttachments.map((att) => (
                    <View key={att.id} style={[styles.fileRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                      <FileText size={16} color={palette.electricBlue} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.text }} numberOfLines={1}>
                          {att.fileName}
                        </Text>
                        <Text style={{ fontSize: 11, color: palette.muted }}>
                          {Math.max(1, Math.round(att.fileSizeBytes / 1024))} KB
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setFormAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                        style={[styles.closeCircleSm, { backgroundColor: palette.pinkBg }]}
                      >
                        <X size={14} color={palette.pinkFg} />
                      </Pressable>
                    </View>
                  ))}
                </View>

                <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>Contact During Leave</Text>
                  <View style={styles.row2}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.label, { color: palette.text }]}>Contact Number</Text>
                      <TextInput
                        value={formContact}
                        onChangeText={setFormContact}
                        placeholder="+91 ..."
                        placeholderTextColor={palette.muted}
                        keyboardType="phone-pad"
                        style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text }]}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[styles.label, { color: palette.text }]}>Alternate Contact</Text>
                      <TextInput
                        value={formAltContact}
                        onChangeText={setFormAltContact}
                        placeholder="+91 ..."
                        placeholderTextColor={palette.muted}
                        keyboardType="phone-pad"
                        style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text }]}
                      />
                    </View>
                  </View>
                </View>

                <View style={styles.row2}>
                  <Pressable
                    disabled={busyAction}
                    onPress={() => validateAndConfirm(true)}
                    style={[styles.secondaryBtn, { backgroundColor: palette.card, borderColor: palette.border }]}
                  >
                    <Save size={16} color={palette.text} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>Save as Draft</Text>
                  </Pressable>
                  <Pressable disabled={busyAction} onPress={() => validateAndConfirm(false)} style={{ flex: 1 }}>
                    <LinearGradient colors={["#6815F5", "#1535D9"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaBtn}>
                      <Send size={16} color="#FFFFFF" />
                      <Text style={styles.ctaText}>Submit Leave</Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      ) : null}

      {/* PRE-SUBMIT CONFIRMATION MODAL */}
      <Modal visible={confirmOpen} transparent animationType="fade" onRequestClose={() => setConfirmOpen(false)}>
        <View style={styles.overlayCenter}>
          <View style={[styles.dialog, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.sheetTitle, { color: palette.text }]}>Confirm Leave Request</Text>
            <Text style={{ fontSize: 12, color: palette.muted }}>
              Review summary before sending to {policy.finalApprover}.
            </Text>
            <View style={[styles.ruleBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.between}>
                <Text style={{ fontSize: 12, color: palette.muted }}>Leave Type</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>{LEAVE_LABELS[formType]}</Text>
              </View>
              <View style={styles.between}>
                <Text style={{ fontSize: 12, color: palette.muted }}>Dates</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>
                  {formStartDate}{formDuration === "HALF" ? " (Half Day)" : ` to ${formEndDate}`}
                </Text>
              </View>
              <View style={styles.between}>
                <Text style={{ fontSize: 12, color: palette.muted }}>Total Duration</Text>
                <Text style={{ fontSize: 13, fontWeight: "800", color: palette.primary }}>
                  {formDays} {formDays === 1 ? "Day" : "Days"}
                </Text>
              </View>
            </View>
            <View style={styles.row2}>
              <Pressable
                onPress={() => setConfirmOpen(false)}
                style={[styles.secondaryBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>Edit</Text>
              </Pressable>
              <Pressable onPress={() => void executeSubmit(false)} style={{ flex: 1 }}>
                <LinearGradient colors={["#6815F5", "#1535D9"]} style={styles.ctaBtn}>
                  <Text style={styles.ctaText}>Confirm & Send</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* SCREEN 5: APPLICATION DETAILS */}
      {selectedDetail ? (
        <Modal visible={Boolean(selectedDetail)} animationType="slide" onRequestClose={() => setSelectedDetail(null)}>
          {(() => {
            const st = getStatusStyle(selectedDetail.status);
            return (
              <SafeAreaView edges={["top"]} style={[styles.root, { backgroundColor: palette.bg }]}>
                <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
                  <LinearGradient
                    colors={["#080B63", "#1535D9", "#6815F5"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.hero}
                  >
                    <View style={styles.between}>
                      <View style={styles.heroTitleRow}>
                        <Text style={styles.heroTitle}>Application Details</Text>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                          <Text style={[styles.statusText, { color: st.fg }]}>{st.label}</Text>
                        </View>
                        <Pressable onPress={() => setSelectedDetail(null)} style={styles.backBtn} accessibilityLabel="Close">
                          <X size={18} color="#FFFFFF" />
                        </Pressable>
                      </View>
                    </View>
                  </LinearGradient>

                  <View style={styles.main}>
                    <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                      <View style={styles.between}>
                        <View>
                          <Text style={[styles.sheetTitle, { color: palette.text }]}>
                            {LEAVE_LABELS[selectedDetail.leaveType] || selectedDetail.leaveType}
                          </Text>
                          <Text style={{ fontSize: 12, color: palette.muted }}>
                            Submitted on {formatTimestamp(selectedDetail.createdAt)}
                          </Text>
                        </View>
                        <View style={[styles.daysPill, { backgroundColor: palette.lavender }]}>
                          <Text style={{ fontSize: 14, fontWeight: "800", color: palette.deepPurple }}>
                            {selectedDetail.daysCount ?? 1} {(selectedDetail.daysCount ?? 1) === 1 ? "Day" : "Days"}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.row2, { backgroundColor: palette.surface, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: palette.border }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 11, color: palette.muted }}>Start Date</Text>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>
                            {selectedDetail.fromDate || selectedDetail.startDate}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 11, color: palette.muted }}>End Date</Text>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>
                            {selectedDetail.toDate || selectedDetail.endDate}
                          </Text>
                        </View>
                      </View>

                      {selectedDetail.durationMode === "HALF" ? (
                        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.primary }}>
                          Half Day • {selectedDetail.halfDaySession === "SECOND_HALF" ? "Second Half (12:00 – 04:00 PM)" : "First Half (08:00 AM – 12:00 PM)"}
                        </Text>
                      ) : null}

                      <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: palette.muted }}>Leave Reason</Text>
                        <Text style={{ fontSize: 14, color: palette.text, lineHeight: 20 }}>
                          {selectedDetail.reason}
                        </Text>
                      </View>

                      <View style={[styles.row2, { paddingTop: 8, borderTopWidth: 1, borderTopColor: palette.border }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 11, color: palette.muted }}>Contact Number</Text>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: palette.text }}>
                            {selectedDetail.contactNumber || teacherPhone || "—"}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 11, color: palette.muted }}>Approving Authority</Text>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: palette.text }}>
                            {selectedDetail.reviewerName || policy.finalApprover}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {selectedDetail.attachments && selectedDetail.attachments.length > 0 ? (
                      <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                        <Text style={[styles.cardTitle, { color: palette.text }]}>Supporting Document</Text>
                        {selectedDetail.attachments.map((att) => (
                          <View key={att.id} style={[styles.fileRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                            <FileText size={18} color={palette.electricBlue} />
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 12, fontWeight: "700", color: palette.text }} numberOfLines={1}>
                                {att.fileName}
                              </Text>
                              <Text style={{ fontSize: 11, color: palette.muted }}>
                                {Math.max(1, Math.round(att.fileSizeBytes / 1024))} KB
                              </Text>
                            </View>
                            <Pressable
                              onPress={() => void onOpenAttachment?.(att)}
                              style={[styles.viewPill, { backgroundColor: palette.blueBg }]}
                            >
                              <Eye size={13} color={palette.blueFg} />
                              <Text style={{ fontSize: 11, fontWeight: "700", color: palette.blueFg }}>View</Text>
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    <View style={[styles.sectionCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
                      <Text style={[styles.cardTitle, { color: palette.text }]}>Review & Remarks</Text>
                      <Text style={{ fontSize: 13, color: palette.muted, lineHeight: 19 }}>
                        {selectedDetail.reviewerNote ||
                          (selectedDetail.status === "APPROVED"
                            ? `Approved by ${selectedDetail.reviewerName || policy.finalApprover}.${selectedDetail.substituteTeacherName ? ` Substitute assigned: ${selectedDetail.substituteTeacherName}.` : ""}`
                            : selectedDetail.status === "REJECTED"
                              ? "Application was rejected. Please contact the Principal's office for details."
                              : `Awaiting review by ${policy.finalApprover}. Expected turnaround: ${policy.expectedTurnaround}.`)}
                      </Text>
                      {selectedDetail.substituteTeacherName ? (
                        <View style={[styles.statusPill, { backgroundColor: palette.successBg, alignSelf: "flex-start" }]}>
                          <Text style={[styles.statusText, { color: palette.successFg }]}>
                            Substitute: {selectedDetail.substituteTeacherName}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Status-Based Actions */}
                    {selectedDetail.status === "PENDING" || selectedDetail.status === "DRAFT" ? (
                      <View style={styles.row2}>
                        <Pressable
                          onPress={() => openApplyForm(selectedDetail, true)}
                          style={[styles.secondaryBtn, { backgroundColor: palette.lavender, borderColor: palette.lavender }]}
                        >
                          <Edit3 size={16} color={palette.primary} />
                          <Text style={{ fontSize: 13, fontWeight: "700", color: palette.primary }}>
                            Edit Request
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setWithdrawTarget(selectedDetail)}
                          style={[styles.secondaryBtn, { backgroundColor: palette.pinkBg, borderColor: palette.pinkBg }]}
                        >
                          <Trash2 size={16} color={palette.pinkFg} />
                          <Text style={{ fontSize: 13, fontWeight: "700", color: palette.pinkFg }}>
                            Withdraw
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}

                    {selectedDetail.status === "APPROVED" ? (
                      <Pressable
                        onPress={() => setCancelTarget(selectedDetail)}
                        style={[styles.secondaryBtn, { backgroundColor: palette.pinkBg, borderColor: palette.pinkFg }]}
                      >
                        <XCircle size={16} color={palette.pinkFg} />
                        <Text style={{ fontSize: 13, fontWeight: "700", color: palette.pinkFg }}>
                          Request Leave Cancellation
                        </Text>
                      </Pressable>
                    ) : null}

                    {selectedDetail.status === "REJECTED" ||
                    selectedDetail.status === "WITHDRAWN" ||
                    selectedDetail.status === "CANCELLED" ? (
                      <Pressable onPress={() => openApplyForm(selectedDetail, false)}>
                        <LinearGradient colors={["#6815F5", "#1535D9"]} style={styles.ctaBtn}>
                          <RefreshCw size={16} color="#FFFFFF" />
                          <Text style={styles.ctaText}>Apply Again</Text>
                        </LinearGradient>
                      </Pressable>
                    ) : null}
                  </View>
                </ScrollView>
              </SafeAreaView>
            );
          })()}
        </Modal>
      ) : null}

      {/* WITHDRAW CONFIRMATION */}
      <Modal visible={Boolean(withdrawTarget)} transparent animationType="fade" onRequestClose={() => setWithdrawTarget(null)}>
        <View style={styles.overlayCenter}>
          <View style={[styles.dialog, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.sheetTitle, { color: palette.text }]}>Withdraw Leave Request?</Text>
            <Text style={{ fontSize: 13, color: palette.muted, lineHeight: 19 }}>
              Withdrawing this pending application will restore {withdrawTarget?.daysCount ?? 1} day(s) to your available balance.
            </Text>
            <View style={styles.row2}>
              <Pressable
                onPress={() => setWithdrawTarget(null)}
                style={[styles.secondaryBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>Keep</Text>
              </Pressable>
              <Pressable
                disabled={busyAction}
                onPress={() => void handleWithdraw()}
                style={[styles.secondaryBtn, { backgroundColor: palette.pinkBg, borderColor: palette.pinkBg }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.pinkFg }}>Yes, Withdraw</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* REQUEST CANCELLATION */}
      <Modal visible={Boolean(cancelTarget)} transparent animationType="fade" onRequestClose={() => setCancelTarget(null)}>
        <View style={styles.overlayCenter}>
          <View style={[styles.dialog, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.sheetTitle, { color: palette.text }]}>Request Leave Cancellation</Text>
            <TextInput
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Explain why you want to cancel this approved leave..."
              placeholderTextColor={palette.muted}
              multiline
              style={[
                styles.input,
                { minHeight: 72, textAlignVertical: "top", backgroundColor: palette.surface, borderColor: palette.border, color: palette.text },
              ]}
            />
            <View style={styles.row2}>
              <Pressable
                onPress={() => setCancelTarget(null)}
                style={[styles.secondaryBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.text }}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={busyAction || cancelReason.trim().length < 3}
                onPress={() => void handleCancelRequest()}
                style={{ flex: 1 }}
              >
                <LinearGradient colors={["#6815F5", "#1535D9"]} style={styles.ctaBtn}>
                  <Text style={styles.ctaText}>Send Request</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {toastMsg ? (
        <View style={[styles.toast, { backgroundColor: isDark ? "#F5F7FF" : "#17172E" }]}>
          <Text style={{ color: isDark ? "#17172E" : "#FFFFFF", fontSize: 12, fontWeight: "700" }}>
            {toastMsg}
          </Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 22,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
    position: "relative",
    zIndex: 1,
  },
  heroBlob1: {
    position: "absolute",
    top: -40,
    right: -30,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  heroBlob2: {
    position: "absolute",
    bottom: -30,
    left: -30,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(40,120,240,0.28)",
  },
  heroTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  heroSub: { color: "rgba(255,255,255,0.88)", fontSize: 12, fontWeight: "600", marginLeft: 44 },
  headerPillWhite: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "#FFFFFF" },
  main: { paddingHorizontal: 16, paddingTop: 14, gap: 12, position: "relative", zIndex: 2 },
  summaryCard: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 12 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  statGrid: { flexDirection: "row", gap: 6 },
  statTile: { flex: 1, borderRadius: 14, borderWidth: 1, paddingHorizontal: 6, paddingVertical: 8, gap: 6 },
  statIcon: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  statNum: { fontSize: 17, fontWeight: "800" },
  statLabel: { fontSize: 10, fontWeight: "700" },
  ctaBtn: {
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  ctaText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  secondaryBtn: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  tabShell: { flexDirection: "row", borderRadius: 999, borderWidth: 1, padding: 4, gap: 4 },
  tabActive: { borderRadius: 999, paddingVertical: 9, alignItems: "center" },
  tabInactive: { borderRadius: 999, paddingVertical: 9, alignItems: "center" },
  tabTextActive: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabTextInactive: { fontSize: 12, fontWeight: "600" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  row2: { flexDirection: "row", gap: 8 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 13 },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterDot: { position: "absolute", top: 7, right: 7, width: 7, height: 7, borderRadius: 4, backgroundColor: "#6815F5" },
  activeFilterBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  appCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dateBox: { width: 78, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 4, alignItems: "center" },
  dateTop: { fontSize: 12, fontWeight: "800", textAlign: "center" },
  dateDays: { fontSize: 10, fontWeight: "700", marginTop: 2 },
  appTitle: { fontSize: 14, fontWeight: "700" },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusText: { fontSize: 10, fontWeight: "700" },
  yearBar: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chipSm: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  sectionCard: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 10 },
  catIconBox: { width: 38, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  miniStatBox: { flex: 1, borderRadius: 12, borderWidth: 1, padding: 10, gap: 2 },
  kvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  ruleBox: { borderRadius: 14, borderWidth: 1, padding: 10, gap: 5 },
  calloutBox: { borderRadius: 12, padding: 10 },
  emptyCard: { borderRadius: 20, borderWidth: 1, padding: 28, alignItems: "center", gap: 6 },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  errorBox: { borderRadius: 14, borderWidth: 1, padding: 12 },
  errorBanner: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, padding: 12 },
  overlayBottom: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "flex-end" },
  overlayCenter: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "center", padding: 16 },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 18, gap: 14 },
  dialog: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
  sheetTitle: { fontSize: 16, fontWeight: "800" },
  closeCircle: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  closeCircleSm: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontWeight: "700" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  segmentTrack: { flexDirection: "row", borderRadius: 999, borderWidth: 1, padding: 3, gap: 4 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  daysBanner: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dropzone: {
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    paddingVertical: 16,
    alignItems: "center",
    gap: 3,
  },
  fileRow: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, borderWidth: 1, padding: 10 },
  daysPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  viewPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  toast: {
    position: "absolute",
    bottom: 24,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
});
