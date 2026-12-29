import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  BookOpen,
  Bus,
  Calendar,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Filter,
  FlaskConical,
  GraduationCap,
  Hourglass,
  Lock,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  Share2,
  User,
  X,
  XCircle,
} from "lucide-react-native";
import {
  formatInrFromPaise,
  getFeesThemeTokens,
  RADII,
  SPACING,
  type BuildFeePdfInput,
  type MobileLocale,
  type MobileSchoolSummary,
  type PortalFeeAssignmentItem,
  type PortalFeeInvoiceItem,
  type PortalFeePaymentOrderItem,
  type PortalFeeReceiptItem,
  type PortalFeeStructureItem,
  type PortalFeeSummary,
  type PortalStudentSummary,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { FeesSkeleton } from "./skeleton";
import { StudentAvatar } from "./student-avatar";
import {
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { useHardwareBack } from "./use-hardware-back";

export type FeesTabKey = "overview" | "transactions" | "invoices";
export type FeesPaymentMethodChoice = "UPI";

export interface FeesWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
  admissionNumber?: string;
}

export interface FeesPayRequest {
  feeLabels: string[];
  assignmentIds?: string[];
  categories?: string[];
  amountPaise: number;
  paymentMethod: FeesPaymentMethodChoice;
}

export interface FeesPayCheckoutMeta {
  orderId: string;
  amountPaise: number;
  amountRupees: number;
  upiUri: string;
  qrImage?: string;
  pspPaymentUrl?: string;
  vpa: string;
  merchantName: string;
}

export interface FeesPayResult {
  status?: "SUCCESS" | "PENDING_GATEWAY_CONFIRMATION";
  order?: PortalFeePaymentOrderItem;
  checkout?: FeesPayCheckoutMeta | null;
  message?: string | null;
  receipt?: Record<string, unknown>;
}

export interface FeesViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  school?: MobileSchoolSummary | null;
  selectedChild: PortalStudentSummary | null;
  childrenList?: FeesWardOption[];
  selectedChildId?: string | null;
  feeSummary: PortalFeeSummary | null | undefined;
  loading?: boolean;
  refreshing?: boolean;
  paying?: boolean;
  paymentError?: string | null;
  submittingUtr?: boolean;
  utrError?: string | null;
  cancellingOrder?: boolean;
  errorMessage?: string | null;
  onRefresh?: () => void;
  onSelectChild?: (studentId: string) => void;
  onViewProfile?: () => void;
  onPayDue?: (request: FeesPayRequest) => Promise<FeesPayResult | void>;
  onConfirmUtr?: (
    orderId: string,
    utr: string,
  ) => Promise<{ settled?: boolean; order: PortalFeePaymentOrderItem; message?: string | null } | void>;
  onCancelOrder?: (
    orderId: string,
    reason?: string,
  ) => Promise<{ order: PortalFeePaymentOrderItem; message?: string | null } | void>;
  onOpenUpiUrl?: (upiUri: string) => Promise<boolean> | boolean;
  onResetPaymentError?: () => void;
  onActiveOrderChange?: (orderId: string | null) => void;
  onFetchOrderCheckout?: (orderId: string) => Promise<FeesPayCheckoutMeta | null>;
  onDownloadPdf?: (input: BuildFeePdfInput, suggestedFileName: string) => Promise<void> | void;
  onBack: () => void;
  isFocused?: boolean;
}

const DONUT_RADIUS = 46;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

class SafeSvgCircle extends React.Component<
  React.ComponentProps<typeof Circle> & {
    collapsable?: boolean;
    style?: unknown;
  }
> {
  render() {
    const restProps = { ...this.props };
    delete restProps.collapsable;
    return <Circle {...(restProps as React.ComponentProps<typeof Circle>)} />;
  }
}

const AnimatedCircle = Animated.createAnimatedComponent(SafeSvgCircle);

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();
}

function resolveLocaleTag(locale: MobileLocale): string {
  if (locale === "hi") return "hi-IN";
  if (locale === "bn") return "bn-IN";
  if (locale === "ar") return "ar-EG";
  return "en-GB";
}

function formatDateShort(isoDate: string | null | undefined, locale: MobileLocale): string {
  if (!isoDate) return "—";
  const dt = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate.slice(0, 10);
  try {
    return new Intl.DateTimeFormat(resolveLocaleTag(locale), {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(dt);
  } catch {
    return isoDate.slice(0, 10);
  }
}

function formatMonthKeyLabel(monthKey: string, locale: MobileLocale): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, 1));
  try {
    return new Intl.DateTimeFormat(resolveLocaleTag(locale), {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(dt);
  } catch {
    return monthKey;
  }
}

function normalizeCategoryLabel(rawCat: string, feeHeadName: string): string {
  const hay = `${rawCat} ${feeHeadName}`.toLowerCase();
  if (hay.includes("transport") || hay.includes("bus")) return "Transport Fee";
  if (hay.includes("library") || hay.includes("book")) return "Library Fee";
  if (hay.includes("exam")) return "Examination Fee";
  if (hay.includes("activity") || hay.includes("sport") || hay.includes("club")) {
    return "Activity Fee";
  }
  if (hay.includes("lab")) return "Laboratory Fee";
  if (hay.includes("admis")) return "Admission Fee";
  if (hay.includes("tuition") || hay.includes("school")) return "Tuition Fee";
  return feeHeadName || "Miscellaneous Fee";
}

function renderFeeHeadIcon(label: string, color: string, size = 18) {
  const lower = label.toLowerCase();
  if (lower.includes("transport") || lower.includes("bus")) {
    return <Bus size={size} color={color} />;
  }
  if (lower.includes("library") || lower.includes("book")) {
    return <BookOpen size={size} color={color} />;
  }
  if (lower.includes("activity") || lower.includes("sport") || lower.includes("club")) {
    return <Activity size={size} color={color} />;
  }
  if (lower.includes("exam") || lower.includes("assess")) {
    return <ClipboardList size={size} color={color} />;
  }
  if (lower.includes("lab")) {
    return <FlaskConical size={size} color={color} />;
  }
  if (lower.includes("tuition") || lower.includes("admis")) {
    return <GraduationCap size={size} color={color} />;
  }
  return <Coins size={size} color={color} />;
}

export function FeesView({
  mode,
  locale,
  school,
  selectedChild,
  childrenList = [],
  selectedChildId,
  feeSummary,
  loading = false,
  refreshing = false,
  paying = false,
  paymentError,
  submittingUtr = false,
  utrError,
  cancellingOrder = false,
  errorMessage,
  onRefresh,
  onSelectChild,
  onViewProfile,
  onPayDue,
  onConfirmUtr,
  onCancelOrder,
  onOpenUpiUrl,
  onResetPaymentError,
  onActiveOrderChange,
  onFetchOrderCheckout,
  onDownloadPdf,
  onBack,
  isFocused = true,
}: FeesViewProps) {
  const { t } = useTranslation();
  const tokens = getFeesThemeTokens(mode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);

  useEffect(() => {
    if (
      Platform.OS === "android" &&
      UIManager.setLayoutAnimationEnabledExperimental
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    if (isFocused) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [isFocused]);

  const [activeTab, setActiveTab] = useState<FeesTabKey>("overview");
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);
  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedTxnModal, setSelectedTxnModal] = useState<PortalFeeReceiptItem | null>(null);
  const [selectedInvModal, setSelectedInvModal] = useState<PortalFeeInvoiceItem | null>(null);

  // Filter states
  const [txnStatusFilter, setTxnStatusFilter] = useState<
    "ALL" | "PAID" | "PENDING" | "FAILED" | "REFUNDED"
  >("ALL");
  const [invStatusFilter, setInvStatusFilter] = useState<
    "ALL" | "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE"
  >("ALL");
  const [invSearchQuery, setInvSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [minAmountRupees, setMinAmountRupees] = useState("");
  const [maxAmountRupees, setMaxAmountRupees] = useState("");
  const [appliedCategory, setAppliedCategory] = useState("ALL");
  const [appliedMinPaise, setAppliedMinPaise] = useState<number | null>(null);
  const [appliedMaxPaise, setAppliedMaxPaise] = useState<number | null>(null);

  // Payment modal state
  const [selectedPayHeadIds, setSelectedPayHeadIds] = useState<string[]>([]);
  const [activePayOrder, setActivePayOrder] = useState<PortalFeePaymentOrderItem | null>(null);
  const [activeCheckout, setActiveCheckout] = useState<FeesPayCheckoutMeta | null>(null);
  const [utrInput, setUtrInput] = useState("");
  const [localModalError, setLocalModalError] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  const tabTransition = useSmoothKeyTransition(activeTab, 8);

  useEffect(() => {
    if (!toastText) return;
    const timer = setTimeout(() => setToastText(null), 2600);
    return () => clearTimeout(timer);
  }, [toastText]);

  useHardwareBack(() => {
    if (selectedInvModal) {
      setSelectedInvModal(null);
      return true;
    }
    if (selectedTxnModal) {
      setSelectedTxnModal(null);
      return true;
    }
    if (filterSheetOpen) {
      setFilterSheetOpen(false);
      return true;
    }
    if (paymentModalOpen) {
      setPaymentModalOpen(false);
      setLocalModalError(null);
      onResetPaymentError?.();
      return true;
    }
    if (statusDropdownOpen) {
      setStatusDropdownOpen(false);
      return true;
    }
    if (monthPickerOpen) {
      setMonthPickerOpen(false);
      return true;
    }
    if (yearPickerOpen) {
      setYearPickerOpen(false);
      return true;
    }
    if (studentDropdownOpen) {
      setStudentDropdownOpen(false);
      return true;
    }
    onBack();
    return true;
  }, isFocused);

  const fallbackYear = selectedChild?.currentAcademicYear || "2026-27";

  const activeWardId =
    selectedChildId || selectedChild?.id || childrenList[0]?.studentId;
  const wardDisplayName =
    selectedChild?.studentName ||
    childrenList.find((w) => w.studentId === activeWardId)?.studentName ||
    "—";
  const wardMeta = selectedChild
    ? `${selectedChild.currentGrade}  •  ${selectedChild.currentSection}`
    : (() => {
        const match = childrenList.find((w) => w.studentId === activeWardId);
        return match ? `${match.grade}  •  ${match.section}` : "";
      })();
  const wardAdm =
    selectedChild?.admissionNumber ||
    childrenList.find((w) => w.studentId === activeWardId)?.admissionNumber ||
    "—";

  // Normalized assignments, transactions, and invoices with safe fallbacks
  const allAssignments: PortalFeeAssignmentItem[] = useMemo(() => {
    if (!feeSummary) return [];
    if (feeSummary.feeAssignments && feeSummary.feeAssignments.length > 0) {
      return feeSummary.feeAssignments;
    }
    const gross = feeSummary.totalFeePaise ?? feeSummary.paidPaise + feeSummary.outstandingPaise;
    if (gross <= 0) return [];
    return [
      {
        id: "summary-tuition",
        feeHeadId: "tuition",
        feeHeadName: "School Fee",
        category: "TUITION",
        academicYear: fallbackYear,
        amountPaise: Math.max(0, gross - (feeSummary.concessionPaise ?? 0)),
        paidPaise: feeSummary.paidPaise,
        duePaise: feeSummary.outstandingPaise,
        dueDate: new Date().toISOString().slice(0, 10),
      },
    ];
  }, [fallbackYear, feeSummary]);

  const allTransactions: PortalFeeReceiptItem[] = useMemo(() => {
    if (!feeSummary) return [];
    const list =
      feeSummary.transactions && feeSummary.transactions.length > 0
        ? feeSummary.transactions
        : feeSummary.recentReceipts ?? [];
    return list.map((r) => ({
      ...r,
      academicYear: r.academicYear || fallbackYear,
      status: r.status || "PAID",
    }));
  }, [fallbackYear, feeSummary]);

  const allInvoices: PortalFeeInvoiceItem[] = useMemo(() => {
    if (!feeSummary) return [];
    if (feeSummary.invoices && feeSummary.invoices.length > 0) {
      return feeSummary.invoices;
    }
    return allAssignments.map((a, idx) => ({
      id: `inv-${a.id}`,
      invoiceNumber: `INV-${(a.academicYear || fallbackYear).replace(/[^0-9]/g, "").slice(0, 4) || "2026"}-${String(idx + 1).padStart(3, "0")}`,
      feeHeadName: a.feeHeadName,
      category: a.category,
      academicYear: a.academicYear || fallbackYear,
      issueDate: (a.assignedAt || a.dueDate).slice(0, 10),
      dueDate: a.dueDate.slice(0, 10),
      totalPaise: a.amountPaise,
      paidPaise: a.paidPaise,
      balancePaise: a.duePaise,
      status:
        a.duePaise === 0
          ? "PAID"
          : a.paidPaise > 0
            ? "PARTIAL"
            : "UNPAID",
    }));
  }, [allAssignments, fallbackYear, feeSummary]);

  const yearOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of allAssignments) if (a.academicYear) set.add(a.academicYear);
    for (const tx of allTransactions) if (tx.academicYear) set.add(tx.academicYear);
    for (const inv of allInvoices) if (inv.academicYear) set.add(inv.academicYear);
    for (const st of feeSummary?.feeStructures ?? []) if (st.academicYear) set.add(st.academicYear);
    if (set.size === 0) set.add(fallbackYear);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allAssignments, allInvoices, allTransactions, fallbackYear, feeSummary?.feeStructures]);

  const [selectedYear, setSelectedYear] = useState<string>(yearOptions[0] ?? fallbackYear);
  const activeYear = yearOptions.includes(selectedYear) ? selectedYear : yearOptions[0] ?? fallbackYear;

  const classFeeStructures: PortalFeeStructureItem[] = useMemo(() => {
    const list = feeSummary?.feeStructures ?? [];
    if (list.length === 0) return [];
    const exactYear = list.filter((s) => s.academicYear === activeYear);
    return exactYear.length > 0 ? exactYear : list;
  }, [activeYear, feeSummary?.feeStructures]);

  const yearAssignments = useMemo(
    () => allAssignments.filter((a) => (a.academicYear || fallbackYear) === activeYear),
    [activeYear, allAssignments, fallbackYear],
  );

  const monthOptions = useMemo(() => {
    const keys = new Set<string>();
    for (const a of yearAssignments) {
      const m = a.dueDate?.slice(0, 7);
      if (m && /^\d{4}-\d{2}$/.test(m)) keys.add(m);
    }
    return ["ALL", ...Array.from(keys).sort((a, b) => b.localeCompare(a))];
  }, [yearAssignments]);

  const [selectedMonth, setSelectedMonth] = useState<string>("ALL");
  const activeMonth = monthOptions.includes(selectedMonth) ? selectedMonth : "ALL";

  const overviewHeads = useMemo(() => {
    if (activeMonth === "ALL") return yearAssignments;
    return yearAssignments.filter((a) => a.dueDate?.slice(0, 7) === activeMonth);
  }, [activeMonth, yearAssignments]);

  const overviewTotals = useMemo(() => {
    if (activeMonth === "ALL" && activeYear === fallbackYear && feeSummary && yearAssignments.length <= 1) {
      const total = feeSummary.totalFeePaise
        ? Math.max(0, feeSummary.totalFeePaise - (feeSummary.concessionPaise ?? 0))
        : feeSummary.paidPaise + feeSummary.outstandingPaise;
      const paid = feeSummary.paidPaise;
      const due = feeSummary.outstandingPaise;
      const pct =
        total > 0 ? (due > 0 ? Math.min(99, Math.floor((paid / total) * 100)) : 100) : 100;
      return { totalPaise: total, paidPaise: paid, duePaise: due, pct };
    }
    const totalPaise = overviewHeads.reduce((s, h) => s + h.amountPaise, 0);
    const paidPaise = overviewHeads.reduce((s, h) => s + h.paidPaise, 0);
    const duePaise = overviewHeads.reduce((s, h) => s + h.duePaise, 0);
    const pct =
      totalPaise > 0
        ? duePaise > 0
          ? Math.min(99, Math.floor((paidPaise / totalPaise) * 100))
          : 100
        : 100;
    return { totalPaise, paidPaise, duePaise, pct };
  }, [activeMonth, activeYear, fallbackYear, feeSummary, overviewHeads, yearAssignments.length]);

  const unpaidPayableHeads = useMemo(
    () => yearAssignments.filter((h) => h.duePaise > 0),
    [yearAssignments],
  );

  const selectedPayableHeads = useMemo(
    () => unpaidPayableHeads.filter((h) => selectedPayHeadIds.includes(h.id)),
    [selectedPayHeadIds, unpaidPayableHeads],
  );

  const selectedPayTotalPaise = useMemo(() => {
    if (unpaidPayableHeads.length === 0) return overviewTotals.duePaise;
    return selectedPayableHeads.reduce((s, h) => s + h.duePaise, 0);
  }, [overviewTotals.duePaise, selectedPayableHeads, unpaidPayableHeads.length]);

  const openPaymentModal = (targetHeadIds?: string[]) => {
    setActivePayOrder(null);
    setActiveCheckout(null);
    setUtrInput("");
    setLocalModalError(null);
    onResetPaymentError?.();
    const unpaidSet = new Set(unpaidPayableHeads.map((h) => h.id));
    if (targetHeadIds && targetHeadIds.length > 0) {
      const valid = targetHeadIds.filter((id) => unpaidSet.has(id));
      setSelectedPayHeadIds(
        valid.length > 0 ? valid : unpaidPayableHeads.map((h) => h.id),
      );
    } else {
      setSelectedPayHeadIds(unpaidPayableHeads.map((h) => h.id));
    }
    setPaymentModalOpen(true);
  };

  const openExistingOrderModal = (order: PortalFeePaymentOrderItem) => {
    setActivePayOrder(order);
    const baseCheckout: FeesPayCheckoutMeta | null =
      order.upiUri && order.receiverUpiId
        ? {
            orderId: order.orderId,
            amountPaise: order.amountPaise,
            amountRupees: Math.max(1, Math.round(order.amountPaise / 100)),
            upiUri: order.upiUri,
            vpa: order.receiverUpiId,
            merchantName: order.receiverName || school?.name || "ScholoNix",
          }
        : null;
    setActiveCheckout(baseCheckout);
    setUtrInput(order.submittedUtr || "");
    setLocalModalError(null);
    onResetPaymentError?.();
    setPaymentModalOpen(true);
    if (order.status === "INITIATED" && onFetchOrderCheckout) {
      void onFetchOrderCheckout(order.orderId)
        .then((fetched) => {
          if (fetched) setActiveCheckout(fetched);
        })
        .catch(() => undefined);
    }
  };

  useEffect(() => {
    if (!onActiveOrderChange) return;
    if (
      paymentModalOpen &&
      activePayOrder &&
      (activePayOrder.status === "INITIATED" || activePayOrder.status === "AWAITING_VERIFICATION")
    ) {
      onActiveOrderChange(activePayOrder.orderId);
    } else {
      onActiveOrderChange(null);
    }
  }, [activePayOrder, onActiveOrderChange, paymentModalOpen]);

  const actionablePendingOrders = useMemo(
    () =>
      (feeSummary?.pendingOrders ?? []).filter(
        (o) =>
          o.status === "INITIATED" ||
          o.status === "AWAITING_VERIFICATION" ||
          o.status === "FAILED" ||
          o.status === "AMOUNT_MISMATCH",
      ),
    [feeSummary?.pendingOrders],
  );

  const paymentConfig = feeSummary?.paymentConfig;
  const isUpiConfiguredForSchool = Boolean(
    paymentConfig?.isUpiActive && paymentConfig?.upiId,
  );

  // Keep active modal order synchronized with live background polling / foreground sync
  useEffect(() => {
    if (!activePayOrder || !feeSummary?.pendingOrders) return;
    const latest = feeSummary.pendingOrders.find((o) => o.orderId === activePayOrder.orderId);
    if (!latest) return;
    if (latest.status === "PAID") {
      setActivePayOrder(null);
      setActiveCheckout(null);
      setUtrInput("");
      setSelectedPayHeadIds([]);
      setLocalModalError(null);
      setPaymentModalOpen(false);
      setToastText(t("fees.paymentSuccessToast"));
      return;
    }
    if (
      latest.status === "FAILED" ||
      latest.status === "AMOUNT_MISMATCH" ||
      latest.status === "EXPIRED"
    ) {
      if (latest.status !== activePayOrder.status) {
        setActivePayOrder(latest);
        setLocalModalError(latest.failureReason || t("fees.orderFailed"));
      }
      return;
    }
    if (latest.status !== activePayOrder.status || latest.submittedUtr !== activePayOrder.submittedUtr) {
      setActivePayOrder(latest);
    }
  }, [activePayOrder, feeSummary?.pendingOrders, t]);

  const togglePayHeadId = (headId: string) => {
    setLocalModalError(null);
    onResetPaymentError?.();
    setSelectedPayHeadIds((prev) =>
      prev.includes(headId) ? prev.filter((id) => id !== headId) : [...prev, headId],
    );
  };

  // Smooth Donut Arc Animation (CSS transition on Web; native-compatible Animated on iOS/Android)
  const staticDashOffset = Number(
    (((100 - overviewTotals.pct) / 100) * DONUT_CIRCUMFERENCE).toFixed(2),
  );
  const donutAnim = useRef(new Animated.Value(overviewTotals.pct)).current;
  useEffect(() => {
    if (Platform.OS === "web") return;
    Animated.timing(donutAnim, {
      toValue: overviewTotals.pct,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [donutAnim, overviewTotals.pct]);

  const animatedDashOffset = donutAnim.interpolate({
    inputRange: [0, 100],
    outputRange: [DONUT_CIRCUMFERENCE, 0],
    extrapolate: "clamp",
  });

  // Year-scoped Transactions & Summaries
  const yearTransactions = useMemo(
    () => allTransactions.filter((tx) => (tx.academicYear || fallbackYear) === activeYear),
    [activeYear, allTransactions, fallbackYear],
  );

  const txnStats = useMemo(() => {
    const successful = yearTransactions.filter(
      (tx) => (tx.status || "PAID").toUpperCase() === "PAID",
    );
    const paidPaise = successful.reduce((s, tx) => s + tx.amountPaise, 0);
    const yearDuePaise = yearAssignments.reduce((s, a) => s + a.duePaise, 0);
    return {
      totalPaidPaise:
        yearTransactions.length > 0 ? paidPaise : feeSummary?.paidPaise ?? 0,
      successCount: successful.length,
      duePaise:
        yearAssignments.length > 0 ? yearDuePaise : feeSummary?.outstandingPaise ?? 0,
    };
  }, [feeSummary, yearAssignments, yearTransactions]);

  const filteredTransactions = useMemo(() => {
    return yearTransactions.filter((tx) => {
      const st = (tx.status || "PAID").toUpperCase();
      if (txnStatusFilter !== "ALL" && st !== txnStatusFilter) return false;
      const catLabel = normalizeCategoryLabel("", tx.feeHead);
      if (
        appliedCategory !== "ALL" &&
        catLabel !== appliedCategory &&
        !tx.feeHead.toLowerCase().includes(appliedCategory.toLowerCase())
      ) {
        return false;
      }
      if (appliedMinPaise !== null && tx.amountPaise < appliedMinPaise) return false;
      if (appliedMaxPaise !== null && tx.amountPaise > appliedMaxPaise) return false;
      return true;
    });
  }, [appliedCategory, appliedMaxPaise, appliedMinPaise, txnStatusFilter, yearTransactions]);

  // Year-scoped Invoices & Summaries
  const yearInvoices = useMemo(
    () => allInvoices.filter((inv) => (inv.academicYear || fallbackYear) === activeYear),
    [activeYear, allInvoices, fallbackYear],
  );

  const invStats = useMemo(() => {
    const total = yearInvoices.length;
    const paid = yearInvoices.filter((i) => i.status === "PAID").length;
    const unpaid = yearInvoices.filter((i) => i.status !== "PAID").length;
    const totalValuePaise = yearInvoices.reduce((s, i) => s + i.totalPaise, 0);
    return { total, paid, unpaid, totalValuePaise };
  }, [yearInvoices]);

  const filteredInvoices = useMemo(() => {
    const q = invSearchQuery.trim().toLowerCase();
    return yearInvoices.filter((inv) => {
      if (invStatusFilter !== "ALL" && inv.status !== invStatusFilter) return false;
      const catLabel = normalizeCategoryLabel(inv.category, inv.feeHeadName);
      if (
        appliedCategory !== "ALL" &&
        catLabel !== appliedCategory &&
        !inv.feeHeadName.toLowerCase().includes(appliedCategory.toLowerCase())
      ) {
        return false;
      }
      if (appliedMinPaise !== null && inv.totalPaise < appliedMinPaise) return false;
      if (appliedMaxPaise !== null && inv.totalPaise > appliedMaxPaise) return false;
      if (
        q &&
        !inv.invoiceNumber.toLowerCase().includes(q) &&
        !inv.feeHeadName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    appliedCategory,
    appliedMaxPaise,
    appliedMinPaise,
    invSearchQuery,
    invStatusFilter,
    yearInvoices,
  ]);

  const categoryChoices = useMemo(() => {
    const set = new Set<string>(["Tuition Fee", "Transport Fee", "Library Fee", "Activity Fee"]);
    for (const a of allAssignments) set.add(normalizeCategoryLabel(a.category, a.feeHeadName));
    for (const inv of allInvoices) set.add(normalizeCategoryLabel(inv.category, inv.feeHeadName));
    return ["ALL", ...Array.from(set)];
  }, [allAssignments, allInvoices]);

  const resetAllFilters = () => {
    setTxnStatusFilter("ALL");
    setInvStatusFilter("ALL");
    setInvSearchQuery("");
    setCategoryFilter("ALL");
    setMinAmountRupees("");
    setMaxAmountRupees("");
    setAppliedCategory("ALL");
    setAppliedMinPaise(null);
    setAppliedMaxPaise(null);
    setFilterSheetOpen(false);
  };

  const handleExportPdf = async (input: BuildFeePdfInput, filename: string, label: string) => {
    try {
      if (onDownloadPdf) {
        await onDownloadPdf(input, filename);
      } else {
        await Share.share({
          title: input.documentTitle,
          message: `${input.documentTitle} — ${input.studentName} (${input.summaryRightTop} | ${input.summaryRightBottom})`,
        });
      }
      setToastText(t("fees.pdfReadyToast", { label }));
    } catch {
      // Share sheet cancelled
    }
  };

  const renderStatusPill = (rawStatus: string) => {
    const st = rawStatus.toUpperCase();
    if (st === "PAID") {
      return (
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tokens.pillPaid.bg, borderColor: tokens.pillPaid.border },
          ]}
        >
          <Check size={11} color={tokens.pillPaid.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillPaid.fg }]}>
            {t("fees.statusPaid")}
          </Text>
        </View>
      );
    }
    if (st === "PARTIAL") {
      return (
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tokens.pillPartial.bg, borderColor: tokens.pillPartial.border },
          ]}
        >
          <Clock size={11} color={tokens.pillPartial.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillPartial.fg }]}>
            {t("fees.statusPartiallyPaid")}
          </Text>
        </View>
      );
    }
    if (st === "PENDING") {
      return (
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tokens.pillPartial.bg, borderColor: tokens.pillPartial.border },
          ]}
        >
          <Clock size={11} color={tokens.pillPartial.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillPartial.fg }]}>
            {t("fees.statusPending")}
          </Text>
        </View>
      );
    }
    if (st === "REFUNDED") {
      return (
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tokens.pillRefunded.bg, borderColor: tokens.pillRefunded.border },
          ]}
        >
          <RotateCcw size={11} color={tokens.pillRefunded.fg} />
          <Text style={[styles.statusPillText, { color: tokens.pillRefunded.fg }]}>
            {t("fees.statusRefunded")}
          </Text>
        </View>
      );
    }
    const label =
      st === "OVERDUE"
        ? t("fees.statusOverdue")
        : st === "FAILED"
          ? t("fees.statusFailed")
          : t("fees.statusUnpaid");
    return (
      <View
        style={[
          styles.statusPill,
          { backgroundColor: tokens.pillUnpaid.bg, borderColor: tokens.pillUnpaid.border },
        ]}
      >
        <XCircle size={11} color={tokens.pillUnpaid.fg} />
        <Text style={[styles.statusPillText, { color: tokens.pillUnpaid.fg }]}>{label}</Text>
      </View>
    );
  };

  const tabs: Array<{ key: FeesTabKey; label: string }> = [
    { key: "overview", label: t("fees.overviewTab") },
    { key: "transactions", label: t("fees.transactionsTab") },
    { key: "invoices", label: t("fees.invoicesTab") },
  ];

  const txnFilterLabel =
    txnStatusFilter === "ALL"
      ? t("fees.allTransactions")
      : txnStatusFilter === "PAID"
        ? t("fees.statusSuccessful")
        : txnStatusFilter === "PENDING"
          ? t("fees.statusPending")
          : txnStatusFilter === "FAILED"
            ? t("fees.statusFailed")
            : t("fees.statusRefunded");

  const invFilterLabel =
    invStatusFilter === "ALL"
      ? t("fees.allInvoices")
      : invStatusFilter === "PAID"
        ? t("fees.statusPaid")
        : invStatusFilter === "PARTIAL"
          ? t("fees.statusPartiallyPaid")
          : invStatusFilter === "OVERDUE"
            ? t("fees.statusOverdue")
            : t("fees.statusUnpaid");

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={tokens.canvasGradient}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={handleTabBarScroll}
        scrollEventThrottle={16}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={tokens.textAccent}
            />
          ) : undefined
        }
      >
        {/* Top Purple-Blue Gradient Header */}
        <LinearGradient
          colors={tokens.headerGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.headerContainer}
        >
          <Svg
            viewBox="0 0 390 210"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id="feeHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#00D9FF" stopOpacity={0.75} />
                <Stop offset="50%" stopColor="#E83CFF" stopOpacity={0.85} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.9} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d="M0 175 C 95 168, 175 138, 240 108 C 298 82, 348 80, 390 96 L 390 210 L 0 210 Z"
              fill="#6815F5"
              fillOpacity={0.24}
            />
            <Path
              d="M0 175 C 95 168, 175 138, 240 108 C 298 82, 348 80, 390 96"
              fill="none"
              stroke="url(#feeHdrWave)"
              strokeWidth={2}
            />
            <Path
              d="M180 198 C 245 165, 315 122, 390 126"
              fill="none"
              stroke="#00D9FF"
              strokeOpacity={0.45}
              strokeWidth={1.2}
            />
          </Svg>

          <SafeAreaView edges={["top"]}>
            <View style={styles.topAppBar}>
              <Pressable
                onPress={onBack}
                accessibilityRole="button"
                accessibilityLabel={t("notifications.backToDashboard")}
                hitSlop={10}
                style={styles.backBtn}
              >
                <ArrowLeft size={22} color="#FFFFFF" />
              </Pressable>
              <View style={styles.headerSpacer} />
            </View>

            <View style={styles.headingRow}>
              <Coins size={30} color="#FFFFFF" />
              <View style={styles.headingTextCol}>
                <Text style={styles.headingTitle}>{t("fees.title")}</Text>
                <Text style={styles.headingSub}>{t("fees.subtitle")}</Text>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Overlapping Student Profile Glass Card */}
        <View style={styles.overlapWrap}>
          <View
            style={[
              styles.studentGlassCard,
              {
                backgroundColor: tokens.glassCardBg,
                borderColor: tokens.glassCardBorder,
              },
            ]}
          >
            <Pressable
              onPress={() => {
                if (childrenList.length > 0 && onSelectChild) {
                  if (Platform.OS !== "web") {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  }
                  setStudentDropdownOpen((prev) => !prev);
                }
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: studentDropdownOpen }}
              style={styles.studentLeftBtn}
            >
              <StudentAvatar
                photoUrl={selectedChild?.photoUrl}
                name={wardDisplayName}
                size={48}
                gradientColors={tokens.activeTabGradient}
                imageStyle={styles.avatarImg}
                fallbackStyle={styles.avatarFallback}
                initialsStyle={styles.avatarInitials}
              />

              <View style={styles.studentInfoCol}>
                <View style={styles.studentNameRow}>
                  <Text
                    style={[styles.studentName, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {wardDisplayName}
                  </Text>
                  {childrenList.length > 0 && onSelectChild ? (
                    <ChevronDown
                      size={18}
                      color={tokens.textPrimary}
                      style={{
                        transform: [{ rotate: studentDropdownOpen ? "180deg" : "0deg" }],
                      }}
                    />
                  ) : null}
                </View>
                {wardMeta ? (
                  <Text
                    style={[styles.studentMeta, { color: tokens.textAccent }]}
                    numberOfLines={1}
                  >
                    {wardMeta}
                  </Text>
                ) : null}
                <Text
                  style={[styles.studentAdm, { color: tokens.textMuted }]}
                  numberOfLines={1}
                >
                  {t("fees.admissionNo", { num: wardAdm })}
                </Text>
              </View>
            </Pressable>

            {onViewProfile ? (
              <Pressable
                onPress={onViewProfile}
                accessibilityRole="button"
                style={[
                  styles.viewProfilePill,
                  {
                    backgroundColor: tokens.viewProfileBg,
                    borderColor: tokens.viewProfileBorder,
                  },
                ]}
              >
                <User size={14} color={tokens.viewProfileFg} />
                <Text style={[styles.viewProfileText, { color: tokens.viewProfileFg }]}>
                  {t("fees.viewProfile")}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {studentDropdownOpen && onSelectChild ? (
            <View
              style={[
                styles.dropdownCard,
                { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
              ]}
            >
              {childrenList.map((ward) => {
                const isSel = ward.studentId === activeWardId;
                return (
                  <Pressable
                    key={ward.studentId}
                    onPress={() => {
                      onSelectChild(ward.studentId);
                      setStudentDropdownOpen(false);
                    }}
                    style={[
                      styles.dropdownItem,
                      {
                        backgroundColor: isSel
                          ? "rgba(104, 21, 245, 0.12)"
                          : "transparent",
                      },
                    ]}
                  >
                    <View style={styles.dropdownLeft}>
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        style={styles.avatarSmall}
                      >
                        <Text style={styles.avatarSmallText}>
                          {getInitials(ward.studentName)}
                        </Text>
                      </LinearGradient>
                      <View>
                        <Text style={[styles.dropdownName, { color: tokens.textPrimary }]}>
                          {ward.studentName}
                        </Text>
                        <Text style={[styles.dropdownMeta, { color: tokens.textAccent }]}>
                          {ward.grade}  •  {ward.section}
                          {ward.admissionNumber ? ` • ${ward.admissionNumber}` : ""}
                        </Text>
                      </View>
                    </View>
                    {isSel ? <CheckCircle2 size={20} color="#6815F5" /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* Main Content */}
        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {loading ? (
            <FeesSkeleton mode={mode} />
          ) : (
            <>
              {errorMessage ? (
                <View
                  style={[
                    styles.dashCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {errorMessage}
                  </Text>
                </View>
              ) : null}

              {/* Segmented 3-Tab Pill Navigation (Overview | Transactions | Invoices) */}
              <View
                style={[
                  styles.segmentedBar,
                  { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                ]}
                accessibilityRole="tablist"
              >
                {tabs.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <Pressable
                      key={tab.key}
                      onPress={() => {
                        if (Platform.OS !== "web") {
                          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        }
                        setActiveTab(tab.key);
                      }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={styles.tabTouch}
                    >
                      {active ? (
                        <LinearGradient
                          colors={tokens.activeTabGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.tabActivePill}
                        >
                          <Text style={styles.tabActiveText} numberOfLines={1}>
                            {tab.label}
                          </Text>
                        </LinearGradient>
                      ) : (
                        <View style={styles.tabInactiveInner}>
                          <Text
                            style={[styles.tabInactiveText, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {tab.label}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>

              {/* Academic Year & Month Selector Row */}
              <View style={styles.selectorRow}>
                <Pressable
                  onPress={() => setYearPickerOpen(true)}
                  accessibilityRole="button"
                  style={[
                    activeTab === "overview" ? styles.selectorPillFlex : styles.selectorPillShrink,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <View style={styles.selectorPillLeft}>
                    <Calendar size={14} color={tokens.textAccent} />
                    <Text
                      style={[styles.selectorPillText, { color: tokens.textAccent }]}
                      numberOfLines={1}
                    >
                      {t("fees.academicYearPill", { year: activeYear })}
                    </Text>
                  </View>
                  <ChevronDown size={15} color={tokens.textPrimary} />
                </Pressable>

                {activeTab === "overview" ? (
                  <Pressable
                    onPress={() => setMonthPickerOpen(true)}
                    accessibilityRole="button"
                    style={[
                      styles.selectorPillShrink,
                      { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <CalendarRange size={14} color={tokens.textAccent} />
                    <Text style={[styles.selectorPillText, { color: tokens.textAccent }]}>
                      {activeMonth === "ALL"
                        ? t("fees.allMonths")
                        : formatMonthKeyLabel(activeMonth, locale)}
                    </Text>
                    <ChevronDown size={15} color={tokens.textPrimary} />
                  </Pressable>
                ) : null}
              </View>

              {/* TAB 1: OVERVIEW */}
              {activeTab === "overview" ? (
                <Animated.View style={[styles.tabStack, tabTransition]}>
                  {/* Fee Summary Donut + 3 Mini Cards */}
                  <View
                    style={[
                      styles.dashCard,
                      { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <View style={styles.donutSplitRow}>
                      <View style={styles.donutWrap}>
                        <Svg width={124} height={124} viewBox="0 0 120 120">
                          <G transform="rotate(-90 60 60)">
                            <Circle
                              cx={60}
                              cy={60}
                              r={DONUT_RADIUS}
                              fill="none"
                              stroke={tokens.donutTrack}
                              strokeWidth={13}
                            />
                            {Platform.OS === "web" ? (
                              <SafeSvgCircle
                                cx={60}
                                cy={60}
                                r={DONUT_RADIUS}
                                fill="none"
                                stroke={tokens.donutPaid}
                                strokeWidth={13}
                                strokeLinecap="round"
                                strokeDasharray={`${DONUT_CIRCUMFERENCE.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                                strokeDashoffset={staticDashOffset}
                                style={{
                                  transition:
                                    "stroke-dashoffset 520ms cubic-bezier(0.22, 1, 0.36, 1)",
                                }}
                              />
                            ) : (
                              <AnimatedCircle
                                cx={60}
                                cy={60}
                                r={DONUT_RADIUS}
                                fill="none"
                                stroke={tokens.donutPaid}
                                strokeWidth={13}
                                strokeLinecap="round"
                                strokeDasharray={`${DONUT_CIRCUMFERENCE.toFixed(2)} ${DONUT_CIRCUMFERENCE.toFixed(2)}`}
                                strokeDashoffset={animatedDashOffset}
                              />
                            )}
                          </G>
                        </Svg>
                        <View style={styles.donutCenterText}>
                          <Text style={[styles.donutPctText, { color: tokens.textPrimary }]}>
                            {overviewTotals.pct}%
                          </Text>
                          <Text style={[styles.donutSubText, { color: tokens.textMuted }]}>
                            {t("fees.paidLabel")}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.miniCardsCol, { borderLeftColor: tokens.divider }]}>
                        <View
                          style={[
                            styles.miniCard,
                            {
                              backgroundColor: tokens.miniCardBg,
                              borderColor: tokens.miniCardBorder,
                            },
                          ]}
                        >
                          <Coins size={18} color={tokens.textAccent} />
                          <View style={styles.miniCardTextWrap}>
                            <Text style={[styles.miniCardValue, { color: tokens.textPrimary }]}>
                              {formatInrFromPaise(overviewTotals.totalPaise)}
                            </Text>
                            <Text style={[styles.miniCardLabel, { color: tokens.textMuted }]}>
                              {t("fees.totalFees")}
                            </Text>
                          </View>
                        </View>

                        <View
                          style={[
                            styles.miniCard,
                            {
                              backgroundColor: tokens.miniCardBg,
                              borderColor: tokens.miniCardBorder,
                            },
                          ]}
                        >
                          <CheckCircle2 size={18} color={tokens.textPaid} />
                          <View style={styles.miniCardTextWrap}>
                            <Text style={[styles.miniCardValue, { color: tokens.textPrimary }]}>
                              {formatInrFromPaise(overviewTotals.paidPaise)}
                            </Text>
                            <Text style={[styles.miniCardLabel, { color: tokens.textMuted }]}>
                              {t("fees.paidAmount")}
                            </Text>
                          </View>
                        </View>

                        <View
                          style={[
                            styles.miniCard,
                            {
                              backgroundColor: tokens.miniCardBg,
                              borderColor: tokens.miniCardBorder,
                            },
                          ]}
                        >
                          <Hourglass size={18} color={tokens.textDue} />
                          <View style={styles.miniCardTextWrap}>
                            <Text style={[styles.miniCardValue, { color: tokens.textDue }]}>
                              {formatInrFromPaise(overviewTotals.duePaise)}
                            </Text>
                            <Text style={[styles.miniCardLabel, { color: tokens.textMuted }]}>
                              {t("fees.dueAmount")}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* Pending / Failed Online Payment Orders Card */}
                  {actionablePendingOrders.length > 0 ? (
                    <View
                      style={[
                        styles.dashCard,
                        {
                          backgroundColor: tokens.cardBg,
                          borderColor: tokens.cardBorder,
                          gap: 10,
                        },
                      ]}
                    >
                      <View style={styles.sectionTitleLeft}>
                        <QrCode size={17} color={tokens.textAccent} />
                        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                          {t("fees.pendingOrdersTitle")}
                        </Text>
                      </View>
                      {actionablePendingOrders.map((ord) => {
                        const isFailed =
                          ord.status === "FAILED" || ord.status === "AMOUNT_MISMATCH";
                        const isAwaiting = ord.status === "AWAITING_VERIFICATION";
                        return (
                          <View
                            key={ord.id}
                            style={[
                              styles.miniCard,
                              {
                                backgroundColor: tokens.miniCardBg,
                                borderColor: tokens.miniCardBorder,
                                justifyContent: "space-between",
                              },
                            ]}
                          >
                            <View style={{ flex: 1, gap: 2 }}>
                              <Text
                                style={[styles.headNameText, { color: tokens.textPrimary }]}
                                numberOfLines={1}
                              >
                                {ord.feeLabels.join(", ")} • {formatInrFromPaise(ord.amountPaise)}
                              </Text>
                              <Text
                                style={[
                                  styles.headCatSubText,
                                  {
                                    color: isFailed ? tokens.textDue : tokens.textAccent,
                                  },
                                ]}
                                numberOfLines={2}
                              >
                                {isFailed
                                  ? ord.failureReason || t("fees.orderFailed")
                                  : isAwaiting
                                    ? `${t("fees.orderAwaitingVerification")} (${ord.submittedUtr || ord.orderId})`
                                    : t("fees.orderInitiated")}
                              </Text>
                            </View>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                              {ord.status === "INITIATED" ? (
                                <>
                                  {ord.upiUri && onOpenUpiUrl ? (
                                    <Pressable
                                      onPress={() => {
                                        openExistingOrderModal(ord);
                                        void onOpenUpiUrl(ord.upiUri!);
                                      }}
                                      style={styles.inlinePayBadge}
                                    >
                                      <Text style={styles.inlinePayBadgeText}>
                                        {t("fees.payShort")}
                                      </Text>
                                    </Pressable>
                                  ) : null}
                                  <Pressable
                                    onPress={() => openExistingOrderModal(ord)}
                                    style={[
                                      styles.inlinePayBadge,
                                      ord.upiUri && onOpenUpiUrl
                                        ? { backgroundColor: "#0F172A" }
                                        : null,
                                    ]}
                                  >
                                    <Text style={styles.inlinePayBadgeText}>
                                      {t("fees.enterUtrBtn")}
                                    </Text>
                                  </Pressable>
                                </>
                              ) : isFailed ? (
                                <Pressable
                                  onPress={() => openPaymentModal(ord.assignmentIds)}
                                  style={styles.inlinePayBadge}
                                >
                                  <Text style={styles.inlinePayBadgeText}>
                                    {t("fees.retryPayBtn")}
                                  </Text>
                                </Pressable>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  {/* Fee Breakdown Section */}
                  <View style={styles.sectionBlock}>
                    <View style={styles.sectionTitleLeft}>
                      <Coins size={18} color={tokens.textAccent} />
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        {t("fees.feeBreakdown")}
                      </Text>
                    </View>

                    {overviewHeads.length === 0 ? (
                      <View
                        style={[
                          styles.dashCard,
                          styles.emptyStateCard,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        ]}
                      >
                        <Coins size={30} color={tokens.textAccent} />
                        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                          {t("fees.noOverviewTitle")}
                        </Text>
                        <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                          {t("fees.noOverviewBody")}
                        </Text>
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.tableCard,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        ]}
                      >
                        <View
                          style={[
                            styles.tableHeaderRow,
                            {
                              backgroundColor: tokens.tableHeaderBg,
                              borderBottomColor: tokens.divider,
                            },
                          ]}
                        >
                          <Text style={[styles.thText, styles.colHead, { color: tokens.textPrimary }]}>
                            {t("fees.feeHeadCol")}
                          </Text>
                          <Text
                            style={[
                              styles.thText,
                              styles.colMoney,
                              styles.textRight,
                              { color: tokens.textPrimary },
                            ]}
                          >
                            {t("fees.amountCol")}
                          </Text>
                          <Text
                            style={[
                              styles.thText,
                              styles.colMoney,
                              styles.textRight,
                              { color: tokens.textPrimary },
                            ]}
                          >
                            {t("fees.paidCol")}
                          </Text>
                          <Text
                            style={[
                              styles.thText,
                              styles.colMoney,
                              styles.textRight,
                              { color: tokens.textPrimary },
                            ]}
                          >
                            {t("fees.dueCol")}
                          </Text>
                        </View>

                        {overviewHeads.map((h) => (
                          <View
                            key={h.id}
                            style={[styles.tableRow, { borderBottomColor: tokens.divider }]}
                          >
                            <View style={[styles.headCell, styles.colHead]}>
                              {renderFeeHeadIcon(h.feeHeadName, tokens.textAccent, 16)}
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={[styles.headNameText, { color: tokens.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {h.feeHeadName}
                                </Text>
                                <Text
                                  style={[styles.headCatSubText, { color: tokens.textMuted }]}
                                  numberOfLines={1}
                                >
                                  {normalizeCategoryLabel(h.category, h.feeHeadName)}
                                </Text>
                              </View>
                            </View>
                            <Text
                              style={[
                                styles.cellNum,
                                styles.colMoney,
                                { color: tokens.textPrimary },
                              ]}
                            >
                              {formatInrFromPaise(h.amountPaise)}
                            </Text>
                            <Text
                              style={[
                                styles.cellPaid,
                                styles.colMoney,
                                { color: tokens.textPaid },
                              ]}
                            >
                              {formatInrFromPaise(h.paidPaise)}
                            </Text>
                            <View style={[styles.colMoney, styles.dueCellCol]}>
                              <Text
                                style={[
                                  styles.cellDue,
                                  {
                                    color:
                                      h.duePaise > 0 ? tokens.textDue : tokens.textMuted,
                                  },
                                ]}
                              >
                                {formatInrFromPaise(h.duePaise)}
                              </Text>
                              {h.duePaise > 0 && onPayDue ? (
                                <Pressable
                                  onPress={() => openPaymentModal([h.id])}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${t("fees.payShort")} ${h.feeHeadName}`}
                                  style={styles.inlinePayBadge}
                                >
                                  <Text style={styles.inlinePayBadgeText}>
                                    {t("fees.payShort")}
                                  </Text>
                                </Pressable>
                              ) : null}
                            </View>
                          </View>
                        ))}

                        {/* Total Footer Row */}
                        <View
                          style={[
                            styles.tableTotalRow,
                            {
                              backgroundColor: tokens.tableTotalBg,
                              borderTopColor: tokens.divider,
                            },
                          ]}
                        >
                          <Text style={[styles.totalLabel, styles.colHead, { color: tokens.textPrimary }]}>
                            {t("fees.totalRow")}
                          </Text>
                          <Text
                            style={[
                              styles.totalMoney,
                              styles.colMoney,
                              { color: tokens.textPrimary },
                            ]}
                          >
                            {formatInrFromPaise(overviewTotals.totalPaise)}
                          </Text>
                          <Text
                            style={[
                              styles.totalMoney,
                              styles.colMoney,
                              { color: tokens.textPaid },
                            ]}
                          >
                            {formatInrFromPaise(overviewTotals.paidPaise)}
                          </Text>
                          <Text
                            style={[
                              styles.totalMoney,
                              styles.colMoney,
                              { color: tokens.textDue },
                            ]}
                          >
                            {formatInrFromPaise(overviewTotals.duePaise)}
                          </Text>
                        </View>
                      </View>
                    )}
                  </View>

                  {/* Published Class Fee Structures Section */}
                  {classFeeStructures.length > 0 ? (
                    <View style={styles.sectionBlock}>
                      <View style={styles.sectionTitleLeft}>
                        <FileText size={18} color={tokens.textAccent} />
                        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                          {t("fees.classFeeStructureTitle")}
                        </Text>
                      </View>
                      {selectedChild?.currentGrade ? (
                        <Text style={[styles.structSubLabel, { color: tokens.textMuted }]}>
                          {t("fees.classFeeStructureSubtitle", {
                            className: selectedChild.currentGrade,
                          })}
                        </Text>
                      ) : null}

                      {classFeeStructures.map((struct) => (
                        <View
                          key={struct.id}
                          style={[
                            styles.tableCard,
                            { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                          ]}
                        >
                          <View
                            style={[
                              styles.structHeaderBox,
                              {
                                backgroundColor: tokens.tableHeaderBg,
                                borderBottomColor: tokens.divider,
                              },
                            ]}
                          >
                            <View style={styles.structHeaderTop}>
                              <Text
                                style={[styles.structNameText, { color: tokens.textPrimary }]}
                                numberOfLines={2}
                              >
                                {struct.name}
                              </Text>
                              <View
                                style={[
                                  styles.structFreqBadge,
                                  {
                                    backgroundColor: tokens.tilePurpleBg,
                                  },
                                ]}
                              >
                                <Text style={[styles.structFreqText, { color: tokens.tilePurpleFg }]}>
                                  {struct.frequency.replace("_", " ")}
                                </Text>
                              </View>
                            </View>
                            <Text style={[styles.structMetaText, { color: tokens.textMuted }]}>
                              {struct.className === "ALL" ? "All Classes" : struct.className}  •  {struct.academicYear}
                            </Text>
                            {struct.description ? (
                              <Text style={[styles.structDescText, { color: tokens.textMuted }]}>
                                {struct.description}
                              </Text>
                            ) : null}

                            {struct.enableInstallments ||
                            struct.allowPartialPayment ||
                            struct.allowConcession ? (
                              <View style={styles.structBadgesRow}>
                                {struct.enableInstallments ? (
                                  <View
                                    style={[
                                      styles.structMiniBadge,
                                      { backgroundColor: tokens.tileBlueBg },
                                    ]}
                                  >
                                    <Text
                                      style={[styles.structMiniBadgeText, { color: tokens.tileBlueFg }]}
                                    >
                                      {t("fees.installmentsAvailable")}
                                    </Text>
                                  </View>
                                ) : null}
                                {struct.allowPartialPayment ? (
                                  <View
                                    style={[
                                      styles.structMiniBadge,
                                      { backgroundColor: tokens.pillPartial.bg },
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.structMiniBadgeText,
                                        { color: tokens.pillPartial.fg },
                                      ]}
                                    >
                                      {t("fees.partialPaymentAllowed")}
                                    </Text>
                                  </View>
                                ) : null}
                                {struct.allowConcession ? (
                                  <View
                                    style={[
                                      styles.structMiniBadge,
                                      { backgroundColor: tokens.pillPaid.bg },
                                    ]}
                                  >
                                    <Text
                                      style={[styles.structMiniBadgeText, { color: tokens.pillPaid.fg }]}
                                    >
                                      {t("fees.concessionEligible")}
                                    </Text>
                                  </View>
                                ) : null}
                              </View>
                            ) : null}
                          </View>

                          {struct.lines.map((line) => (
                            <View
                              key={line.id}
                              style={[styles.tableRow, { borderBottomColor: tokens.divider }]}
                            >
                              <View style={[styles.headCell, { flex: 1 }]}>
                                {renderFeeHeadIcon(line.feeHeadName, tokens.textAccent, 16)}
                                <View style={{ flex: 1 }}>
                                  <Text
                                    style={[styles.headNameText, { color: tokens.textPrimary }]}
                                    numberOfLines={1}
                                  >
                                    {line.feeHeadName}
                                  </Text>
                                  {line.dueDate || line.mandatory !== undefined ? (
                                    <Text style={[styles.structLineMeta, { color: tokens.textMuted }]}>
                                      {line.dueDate
                                        ? t("fees.duePrefix", {
                                            date: formatDateShort(line.dueDate, locale),
                                          })
                                        : line.mandatory
                                          ? t("fees.compulsoryBadge")
                                          : t("fees.optionalBadge")}
                                      {line.frequency ? ` • ${line.frequency}` : ""}
                                    </Text>
                                  ) : null}
                                </View>
                              </View>
                              <Text style={[styles.cellPaid, { color: tokens.textPrimary }]}>
                                {formatInrFromPaise(line.amountPaise)}
                              </Text>
                            </View>
                          ))}

                          <View
                            style={[
                              styles.tableTotalRow,
                              {
                                backgroundColor: tokens.tableTotalBg,
                                borderTopColor: tokens.divider,
                                justifyContent: "space-between",
                              },
                            ]}
                          >
                            <Text style={[styles.totalLabel, { color: tokens.textPrimary }]}>
                              {t("fees.structureTotal")}
                            </Text>
                            <Text style={[styles.totalMoney, { color: tokens.textAccent }]}>
                              {formatInrFromPaise(struct.totalAmountPaise)}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {/* Bottom 2 Action Buttons */}
                  <View style={styles.actionGrid}>
                    <Pressable
                      onPress={() => {
                        void handleExportPdf(
                          {
                            schoolName: school?.name,
                            documentTitle: `Fee Breakdown Statement - AY ${activeYear}`,
                            studentName: wardDisplayName,
                            studentMeta: wardMeta,
                            admissionNumber: wardAdm,
                            academicYear: activeYear,
                            referenceLabel:
                              activeMonth === "ALL"
                                ? "Full Academic Year Summary"
                                : `Month: ${formatMonthKeyLabel(activeMonth, locale)}`,
                            summaryRightTop: `Total: ${formatInrFromPaise(overviewTotals.totalPaise)}`,
                            summaryRightBottom: `Paid: ${formatInrFromPaise(overviewTotals.paidPaise)} | Due: ${formatInrFromPaise(overviewTotals.duePaise)}`,
                            headers: ["FEE HEAD", "AMOUNT", "PAID", "DUE"],
                            rows: overviewHeads.map((h) => ({
                              label: h.feeHeadName,
                              col1: formatInrFromPaise(h.amountPaise),
                              col2: formatInrFromPaise(h.paidPaise),
                              col3: formatInrFromPaise(h.duePaise),
                            })),
                            footerSummary: `Total Payable Balance Due: ${formatInrFromPaise(overviewTotals.duePaise)}`,
                          },
                          `Fee_Statement_${wardAdm}_${activeYear.replace(/\s+/g, "")}.pdf`,
                          t("fees.overviewTab"),
                        );
                      }}
                      accessibilityRole="button"
                      style={[
                        styles.outlineActionBtn,
                        {
                          backgroundColor: tokens.outlineBtnBg,
                          borderColor: tokens.outlineBtnBorder,
                        },
                      ]}
                    >
                      <Download size={17} color={tokens.outlineBtnFg} />
                      <Text
                        style={[styles.outlineActionText, { color: tokens.outlineBtnFg }]}
                        numberOfLines={2}
                      >
                        {t("fees.downloadInvoicePdf")}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        if (overviewTotals.duePaise <= 0) {
                          setToastText(t("fees.allPaidToast"));
                          return;
                        }
                        openPaymentModal();
                      }}
                      accessibilityRole="button"
                      style={styles.payActionOuter}
                    >
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.payActionGrad}
                      >
                        <CreditCard size={19} color="#FFFFFF" />
                        <View style={styles.payActionTextWrap}>
                          <Text style={styles.payBtnSub}>{t("fees.payDueAmount")}</Text>
                          <Text style={styles.payBtnVal}>
                            {formatInrFromPaise(overviewTotals.duePaise)}
                          </Text>
                        </View>
                      </LinearGradient>
                    </Pressable>
                  </View>
                </Animated.View>
              ) : null}

              {/* TAB 2: TRANSACTIONS */}
              {activeTab === "transactions" ? (
                <Animated.View style={[styles.tabStack, tabTransition]}>
                  {/* 3 Summary Cards */}
                  <View style={styles.threeGrid}>
                    <LinearGradient
                      colors={tokens.sumValueGradient}
                      style={[styles.summaryBox3, { borderColor: tokens.sumValueBorder }]}
                    >
                      <Coins size={20} color={tokens.textAccent} />
                      <Text style={[styles.summaryVal3, { color: tokens.textPrimary }]}>
                        {formatInrFromPaise(txnStats.totalPaidPaise)}
                      </Text>
                      <Text style={[styles.summaryLbl, { color: tokens.textMuted }]}>
                        {t("fees.totalPaid")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumPaidGradient}
                      style={[styles.summaryBox3, { borderColor: tokens.sumPaidBorder }]}
                    >
                      <CheckCircle2 size={20} color={tokens.textPaid} />
                      <Text style={[styles.summaryVal3, { color: tokens.textPrimary }]}>
                        {txnStats.successCount}
                      </Text>
                      <Text style={[styles.summaryLbl, { color: tokens.textMuted }]}>
                        {t("fees.successfulPayments")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumUnpaidGradient}
                      style={[styles.summaryBox3, { borderColor: tokens.sumUnpaidBorder }]}
                    >
                      <Hourglass size={20} color={tokens.textDue} />
                      <Text style={[styles.summaryVal3, { color: tokens.textDue }]}>
                        {formatInrFromPaise(txnStats.duePaise)}
                      </Text>
                      <Text style={[styles.summaryLbl, { color: tokens.textMuted }]}>
                        {t("fees.dueAmount")}
                      </Text>
                    </LinearGradient>
                  </View>

                  {/* Transaction History Header + Filter Dropdown */}
                  <View style={styles.sectionHeaderRow}>
                    <View style={styles.sectionTitleLeft}>
                      <ArrowLeftRight size={18} color={tokens.textAccent} />
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        {t("fees.transactionHistory")}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => setStatusDropdownOpen(true)}
                      accessibilityRole="button"
                      style={[
                        styles.selectorPillShrink,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Text style={[styles.selectorPillText, { color: tokens.textPrimary }]}>
                        {txnFilterLabel}
                      </Text>
                      <ChevronDown size={15} color={tokens.textPrimary} />
                    </Pressable>
                  </View>

                  {/* Transactions List or Empty State */}
                  {filteredTransactions.length === 0 ? (
                    <View
                      style={[
                        styles.dashCard,
                        styles.emptyStateCard,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Receipt size={32} color={tokens.textAccent} />
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        {t("fees.noTransactionsTitle")}
                      </Text>
                      <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                        {t("fees.noTransactionsBody")}
                      </Text>
                      {txnStatusFilter !== "ALL" ||
                      appliedCategory !== "ALL" ||
                      appliedMinPaise !== null ||
                      appliedMaxPaise !== null ? (
                        <Pressable onPress={resetAllFilters} accessibilityRole="button">
                          <LinearGradient
                            colors={tokens.activeTabGradient}
                            style={styles.resetPillBtn}
                          >
                            <Text style={styles.resetPillText}>{t("fees.resetFilters")}</Text>
                          </LinearGradient>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : (
                    <View style={styles.cardsStack}>
                      {filteredTransactions.map((tx, idx) => {
                        const isPurple = idx % 2 === 0;
                        return (
                          <Pressable
                            key={tx.id}
                            onPress={() => setSelectedTxnModal(tx)}
                            accessibilityRole="button"
                            style={[
                              styles.recordCard,
                              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                            ]}
                          >
                            <View style={styles.txnRow}>
                              <View style={styles.recordLeft}>
                                <View
                                  style={[
                                    styles.circleIconTile,
                                    {
                                      backgroundColor: isPurple
                                        ? tokens.tilePurpleBg
                                        : tokens.tileBlueBg,
                                    },
                                  ]}
                                >
                                  {renderFeeHeadIcon(
                                    tx.feeHead,
                                    isPurple ? tokens.tilePurpleFg : tokens.tileBlueFg,
                                    20,
                                  )}
                                </View>
                                <View style={styles.recordCopy}>
                                  <Text
                                    style={[styles.recordTitle, { color: tokens.textPrimary }]}
                                    numberOfLines={1}
                                  >
                                    {tx.feeHead}
                                  </Text>
                                  <Text style={[styles.recordSub, { color: tokens.textMuted }]}>
                                    {t("fees.txnNo", { id: tx.receiptNumber })}
                                  </Text>
                                  <View style={styles.dateRow}>
                                    <Calendar size={12} color={tokens.textMuted} />
                                    <Text style={[styles.recordDate, { color: tokens.textMuted }]}>
                                      {formatDateShort(tx.paymentDate, locale)}
                                    </Text>
                                  </View>
                                </View>
                              </View>

                              <View style={styles.recordRight}>
                                <View style={styles.amountBadgeCol}>
                                  <Text style={[styles.amountGreen, { color: tokens.textPaid }]}>
                                    {formatInrFromPaise(tx.amountPaise)}
                                  </Text>
                                  {renderStatusPill(tx.status || "PAID")}
                                </View>
                                <ChevronRight size={18} color={tokens.textMuted} />
                              </View>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}

                  {/* Bottom Action Buttons */}
                  <View style={styles.actionGrid}>
                    <Pressable
                      onPress={() => {
                        void handleExportPdf(
                          {
                            schoolName: school?.name,
                            documentTitle: `Transactions Statement - AY ${activeYear}`,
                            studentName: wardDisplayName,
                            studentMeta: wardMeta,
                            admissionNumber: wardAdm,
                            academicYear: activeYear,
                            referenceLabel: `${filteredTransactions.length} payment receipt(s)`,
                            summaryRightTop: `Total Paid: ${formatInrFromPaise(txnStats.totalPaidPaise)}`,
                            summaryRightBottom: `Due: ${formatInrFromPaise(txnStats.duePaise)}`,
                            headers: ["RECEIPT / HEAD", "DATE", "MODE", "AMOUNT"],
                            rows: filteredTransactions.map((tx) => ({
                              label: `${tx.receiptNumber} (${tx.feeHead})`,
                              col1: formatDateShort(tx.paymentDate, locale),
                              col2: tx.paymentMode,
                              col3: formatInrFromPaise(tx.amountPaise),
                            })),
                            footerSummary: `Successful Receipts: ${txnStats.successCount} | Total Paid: ${formatInrFromPaise(txnStats.totalPaidPaise)}`,
                          },
                          `Transactions_${wardAdm}_${activeYear.replace(/\s+/g, "")}.pdf`,
                          t("fees.transactionsTab"),
                        );
                      }}
                      accessibilityRole="button"
                      style={[
                        styles.outlineActionBtnRound,
                        {
                          backgroundColor: tokens.outlineBtnBg,
                          borderColor: tokens.outlineBtnBorder,
                        },
                      ]}
                    >
                      <Download size={16} color={tokens.outlineBtnFg} />
                      <Text
                        style={[styles.outlineActionText, { color: tokens.outlineBtnFg }]}
                        numberOfLines={2}
                      >
                        {t("fees.downloadTransactionsPdf")}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setFilterSheetOpen(true)}
                      accessibilityRole="button"
                      style={styles.payActionOuter}
                    >
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.filterGradPill}
                      >
                        <Filter size={17} color="#FFFFFF" />
                        <Text style={styles.filterGradText}>{t("fees.filterBtn")}</Text>
                      </LinearGradient>
                    </Pressable>
                  </View>
                </Animated.View>
              ) : null}

              {/* TAB 3: INVOICES */}
              {activeTab === "invoices" ? (
                <Animated.View style={[styles.tabStack, tabTransition]}>
                  {/* 4 Compact Summary Cards */}
                  <View style={styles.fourGrid}>
                    <LinearGradient
                      colors={tokens.sumTotalGradient}
                      style={[styles.summaryBox4, { borderColor: tokens.sumTotalBorder }]}
                    >
                      <FileText size={18} color="#6815F5" />
                      <Text style={[styles.summaryVal4, { color: tokens.textPrimary }]}>
                        {invStats.total}
                      </Text>
                      <Text style={[styles.summaryLbl4, { color: tokens.textMuted }]}>
                        {t("fees.totalInvoices")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumPaidGradient}
                      style={[styles.summaryBox4, { borderColor: tokens.sumPaidBorder }]}
                    >
                      <CheckCircle2 size={18} color={tokens.textPaid} />
                      <Text style={[styles.summaryVal4, { color: tokens.textPrimary }]}>
                        {invStats.paid}
                      </Text>
                      <Text style={[styles.summaryLbl4, { color: tokens.textMuted }]}>
                        {t("fees.paidInvoices")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumUnpaidGradient}
                      style={[styles.summaryBox4, { borderColor: tokens.sumUnpaidBorder }]}
                    >
                      <Hourglass size={18} color={tokens.textDue} />
                      <Text style={[styles.summaryVal4, { color: tokens.textPrimary }]}>
                        {invStats.unpaid}
                      </Text>
                      <Text style={[styles.summaryLbl4, { color: tokens.textMuted }]}>
                        {t("fees.unpaidInvoices")}
                      </Text>
                    </LinearGradient>

                    <LinearGradient
                      colors={tokens.sumValueGradient}
                      style={[styles.summaryBox4, { borderColor: tokens.sumValueBorder }]}
                    >
                      <Coins size={18} color={tokens.textAccent} />
                      <Text
                        style={[styles.summaryVal4Sm, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {formatInrFromPaise(invStats.totalValuePaise)}
                      </Text>
                      <Text style={[styles.summaryLbl4, { color: tokens.textMuted }]}>
                        {t("fees.totalValue")}
                      </Text>
                    </LinearGradient>
                  </View>

                  {/* Invoices Header + Status Filter Dropdown */}
                  <View style={styles.sectionHeaderRow}>
                    <View style={styles.sectionTitleLeft}>
                      <FileText size={18} color={tokens.textAccent} />
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        {t("fees.invoicesHeading")}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => setStatusDropdownOpen(true)}
                      accessibilityRole="button"
                      style={[
                        styles.selectorPillShrink,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Text style={[styles.selectorPillText, { color: tokens.textPrimary }]}>
                        {invFilterLabel}
                      </Text>
                      <ChevronDown size={15} color={tokens.textPrimary} />
                    </Pressable>
                  </View>

                  {/* Search & Filter Bar */}
                  <View style={styles.searchRow}>
                    <View
                      style={[
                        styles.searchPill,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Search size={17} color={tokens.textMuted} />
                      <TextInput
                        value={invSearchQuery}
                        onChangeText={setInvSearchQuery}
                        placeholder={t("fees.searchInvoicesPlaceholder")}
                        placeholderTextColor={tokens.textMuted}
                        style={[
                          styles.searchInput,
                          { color: tokens.textPrimary },
                          Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                        ]}
                      />
                    </View>

                    <Pressable
                      onPress={() => setFilterSheetOpen(true)}
                      accessibilityRole="button"
                      accessibilityLabel={t("fees.filterTitle")}
                      style={[
                        styles.searchFilterBtn,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Filter size={18} color={tokens.textPrimary} />
                    </Pressable>
                  </View>

                  {/* Invoice Cards List or Empty State */}
                  {filteredInvoices.length === 0 ? (
                    <View
                      style={[
                        styles.dashCard,
                        styles.emptyStateCard,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <FileText size={32} color={tokens.textAccent} />
                      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                        {t("fees.noInvoicesTitle")}
                      </Text>
                      <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                        {t("fees.noInvoicesBody")}
                      </Text>
                      {invStatusFilter !== "ALL" ||
                      invSearchQuery.trim().length > 0 ||
                      appliedCategory !== "ALL" ||
                      appliedMinPaise !== null ||
                      appliedMaxPaise !== null ? (
                        <Pressable onPress={resetAllFilters} accessibilityRole="button">
                          <LinearGradient
                            colors={tokens.activeTabGradient}
                            style={styles.resetPillBtn}
                          >
                            <Text style={styles.resetPillText}>{t("fees.resetFilters")}</Text>
                          </LinearGradient>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : (
                    <View style={styles.cardsStack}>
                      {filteredInvoices.map((inv, idx) => {
                        const isPurple = idx % 2 === 0;
                        return (
                          <View
                            key={inv.id}
                            style={[
                              styles.recordCard,
                              { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                            ]}
                          >
                            <Pressable
                              onPress={() => setSelectedInvModal(inv)}
                              style={styles.invTopRow}
                            >
                              <View style={styles.recordLeftTop}>
                                <View
                                  style={[
                                    styles.circleIconTile,
                                    {
                                      backgroundColor: isPurple
                                        ? tokens.tilePurpleBg
                                        : tokens.tileBlueBg,
                                    },
                                  ]}
                                >
                                  {renderFeeHeadIcon(
                                    inv.feeHeadName,
                                    isPurple ? tokens.tilePurpleFg : tokens.tileBlueFg,
                                    20,
                                  )}
                                </View>
                                <View style={styles.recordCopy}>
                                  <Text
                                    style={[styles.recordTitle, { color: tokens.textPrimary }]}
                                    numberOfLines={1}
                                  >
                                    {inv.invoiceNumber}
                                  </Text>
                                  <Text
                                    style={[styles.invCatText, { color: tokens.textPrimary }]}
                                    numberOfLines={1}
                                  >
                                    {inv.feeHeadName}
                                  </Text>
                                  <View style={styles.invDatesRow}>
                                    <Calendar size={11} color={tokens.textMuted} />
                                    <Text style={[styles.recordDate, { color: tokens.textMuted }]}>
                                      {formatDateShort(inv.issueDate, locale)} •{" "}
                                      {t("fees.duePrefix", {
                                        date: formatDateShort(inv.dueDate, locale),
                                      })}
                                    </Text>
                                  </View>
                                </View>
                              </View>

                              <View style={styles.recordRight}>
                                <View style={styles.amountBadgeCol}>
                                  <Text style={[styles.invTotalAmt, { color: tokens.textPrimary }]}>
                                    {formatInrFromPaise(inv.totalPaise)}
                                  </Text>
                                  {renderStatusPill(inv.status)}
                                </View>
                                <ChevronRight size={17} color={tokens.textMuted} />
                              </View>
                            </Pressable>

                            <View style={styles.invBottomBar}>
                              <View
                                style={[
                                  styles.invStrip,
                                  { backgroundColor: tokens.invStripBg },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.invStripText,
                                    {
                                      color:
                                        inv.paidPaise === 0
                                          ? tokens.textDue
                                          : tokens.textPrimary,
                                    },
                                  ]}
                                >
                                  {t("fees.paidShort", {
                                    amt: formatInrFromPaise(inv.paidPaise),
                                  })}
                                </Text>
                                <Text style={{ color: tokens.divider }}>|</Text>
                                <Text
                                  style={[
                                    styles.invStripText,
                                    {
                                      color:
                                        inv.balancePaise > 0
                                          ? tokens.textDue
                                          : tokens.textPrimary,
                                    },
                                  ]}
                                >
                                  {t("fees.dueShort", {
                                    amt: formatInrFromPaise(inv.balancePaise),
                                  })}
                                </Text>
                              </View>

                              <View style={styles.invMiniBtns}>
                                <Pressable
                                  onPress={() => {
                                    void handleExportPdf(
                                      {
                                        schoolName: school?.name,
                                        documentTitle: `Fee Invoice ${inv.invoiceNumber}`,
                                        studentName: wardDisplayName,
                                        studentMeta: wardMeta,
                                        admissionNumber: wardAdm,
                                        academicYear: inv.academicYear,
                                        referenceLabel: `Issue: ${inv.issueDate}  |  Due: ${inv.dueDate}`,
                                        summaryRightTop: `Total: ${formatInrFromPaise(inv.totalPaise)}`,
                                        summaryRightBottom: `Paid: ${formatInrFromPaise(inv.paidPaise)} | Balance: ${formatInrFromPaise(inv.balancePaise)}`,
                                        headers: ["FEE HEAD", "TOTAL", "PAID", "BALANCE"],
                                        rows: [
                                          {
                                            label: inv.feeHeadName,
                                            col1: formatInrFromPaise(inv.totalPaise),
                                            col2: formatInrFromPaise(inv.paidPaise),
                                            col3: formatInrFromPaise(inv.balancePaise),
                                          },
                                        ],
                                        footerSummary: `Status: ${inv.status}`,
                                      },
                                      `${inv.invoiceNumber}.pdf`,
                                      inv.invoiceNumber,
                                    );
                                  }}
                                  accessibilityRole="button"
                                  style={[
                                    styles.miniOutlineBtn,
                                    {
                                      backgroundColor: tokens.outlineBtnBg,
                                      borderColor: tokens.outlineBtnBorder,
                                    },
                                  ]}
                                >
                                  <Download size={12} color="#6815F5" />
                                  <Text style={styles.miniOutlineText}>
                                    {t("fees.pdfShort")}
                                  </Text>
                                </Pressable>

                                <Pressable
                                  onPress={() => setSelectedInvModal(inv)}
                                  accessibilityRole="button"
                                  style={[
                                    styles.miniOutlineBtn,
                                    {
                                      backgroundColor: tokens.outlineBtnBg,
                                      borderColor: tokens.outlineBtnBorder,
                                    },
                                  ]}
                                >
                                  <Text style={styles.miniOutlineText}>
                                    {t("fees.viewShort")}
                                  </Text>
                                  <ArrowRight size={12} color="#6815F5" />
                                </Pressable>
                                {inv.balancePaise > 0 && onPayDue ? (
                                  <Pressable
                                    onPress={() => {
                                      const rawAssignId = inv.id.startsWith("inv-")
                                        ? inv.id.slice(4)
                                        : inv.id;
                                      const matched = unpaidPayableHeads.find(
                                        (h) =>
                                          h.id === rawAssignId ||
                                          h.feeHeadName.toLowerCase() ===
                                            inv.feeHeadName.toLowerCase(),
                                      );
                                      openPaymentModal(matched ? [matched.id] : undefined);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${t("fees.payShort")} ${inv.feeHeadName}`}
                                    style={styles.miniPaySolidBtn}
                                  >
                                    <Text style={styles.miniPaySolidText}>
                                      {t("fees.payShort")}
                                    </Text>
                                  </Pressable>
                                ) : null}
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}

                  {/* Bottom Action Buttons */}
                  <View style={styles.actionGrid}>
                    <Pressable
                      onPress={() => {
                        void handleExportPdf(
                          {
                            schoolName: school?.name,
                            documentTitle: `Consolidated Fee Invoices - AY ${activeYear}`,
                            studentName: wardDisplayName,
                            studentMeta: wardMeta,
                            admissionNumber: wardAdm,
                            academicYear: activeYear,
                            referenceLabel: `${filteredInvoices.length} invoice(s)`,
                            summaryRightTop: `Total Value: ${formatInrFromPaise(invStats.totalValuePaise)}`,
                            summaryRightBottom: `Paid: ${invStats.paid} | Unpaid: ${invStats.unpaid}`,
                            headers: ["INVOICE / HEAD", "DUE DATE", "PAID", "BALANCE"],
                            rows: filteredInvoices.map((inv) => ({
                              label: `${inv.invoiceNumber} (${inv.feeHeadName})`,
                              col1: formatDateShort(inv.dueDate, locale),
                              col2: formatInrFromPaise(inv.paidPaise),
                              col3: formatInrFromPaise(inv.balancePaise),
                            })),
                            footerSummary: `Total Invoice Value: ${formatInrFromPaise(invStats.totalValuePaise)}`,
                          },
                          `Invoices_${wardAdm}_${activeYear.replace(/\s+/g, "")}.pdf`,
                          t("fees.invoicesTab"),
                        );
                      }}
                      accessibilityRole="button"
                      style={[
                        styles.outlineActionBtnRound,
                        {
                          backgroundColor: tokens.outlineBtnBg,
                          borderColor: tokens.outlineBtnBorder,
                        },
                      ]}
                    >
                      <Download size={16} color={tokens.outlineBtnFg} />
                      <Text
                        style={[styles.outlineActionText, { color: tokens.outlineBtnFg }]}
                        numberOfLines={2}
                      >
                        {t("fees.downloadInvoicesPdf")}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setFilterSheetOpen(true)}
                      accessibilityRole="button"
                      style={styles.payActionOuter}
                    >
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.filterGradPill}
                      >
                        <Filter size={17} color="#FFFFFF" />
                        <Text style={styles.filterGradText}>{t("fees.filterBtn")}</Text>
                      </LinearGradient>
                    </Pressable>
                  </View>
                </Animated.View>
              ) : null}
            </>
          )}
        </Animated.View>
      </ScrollView>

      {/* Academic Year Picker Modal */}
      <Modal
        visible={yearPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setYearPickerOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("fees.selectAcademicYear")}
              </Text>
              <Pressable onPress={() => setYearPickerOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {yearOptions.map((yr) => {
                const isSel = yr === activeYear;
                return (
                  <Pressable
                    key={yr}
                    onPress={() => {
                      setSelectedYear(yr);
                      setYearPickerOpen(false);
                    }}
                    style={[
                      styles.modalOptionRow,
                      {
                        backgroundColor: isSel ? "rgba(104, 21, 245, 0.12)" : "transparent",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.modalOptTitle, { color: tokens.textPrimary }]}>
                      {t("fees.academicYearPill", { year: yr })}
                    </Text>
                    {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Month Picker Modal */}
      <Modal
        visible={monthPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMonthPickerOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("fees.selectMonth")}
              </Text>
              <Pressable onPress={() => setMonthPickerOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {monthOptions.map((mKey) => {
                const isSel = mKey === activeMonth;
                return (
                  <Pressable
                    key={mKey}
                    onPress={() => {
                      setSelectedMonth(mKey);
                      setMonthPickerOpen(false);
                    }}
                    style={[
                      styles.modalOptionRow,
                      {
                        backgroundColor: isSel ? "rgba(104, 21, 245, 0.12)" : "transparent",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.modalOptTitle, { color: tokens.textPrimary }]}>
                      {mKey === "ALL"
                        ? t("fees.allMonths")
                        : formatMonthKeyLabel(mKey, locale)}
                    </Text>
                    {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Status Dropdown Modal (Transactions or Invoices) */}
      <Modal
        visible={statusDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setStatusDropdownOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {activeTab === "transactions"
                  ? t("fees.transactionHistory")
                  : t("fees.invoicesHeading")}
              </Text>
              <Pressable onPress={() => setStatusDropdownOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <View style={styles.modalList}>
              {activeTab === "transactions"
                ? (
                    [
                      ["ALL", t("fees.allTransactions")],
                      ["PAID", t("fees.statusSuccessful")],
                      ["PENDING", t("fees.statusPending")],
                      ["FAILED", t("fees.statusFailed")],
                      ["REFUNDED", t("fees.statusRefunded")],
                    ] as const
                  ).map(([val, lbl]) => {
                    const isSel = txnStatusFilter === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => {
                          setTxnStatusFilter(val);
                          setStatusDropdownOpen(false);
                        }}
                        style={[
                          styles.modalOptionRow,
                          {
                            backgroundColor: isSel
                              ? "rgba(104, 21, 245, 0.12)"
                              : "transparent",
                            borderColor: tokens.cardBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.modalOptTitle, { color: tokens.textPrimary }]}>
                          {lbl}
                        </Text>
                        {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                      </Pressable>
                    );
                  })
                : (
                    [
                      ["ALL", t("fees.allInvoices")],
                      ["PAID", t("fees.statusPaid")],
                      ["PARTIAL", t("fees.statusPartiallyPaid")],
                      ["UNPAID", t("fees.statusUnpaid")],
                      ["OVERDUE", t("fees.statusOverdue")],
                    ] as const
                  ).map(([val, lbl]) => {
                    const isSel = invStatusFilter === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => {
                          setInvStatusFilter(val);
                          setStatusDropdownOpen(false);
                        }}
                        style={[
                          styles.modalOptionRow,
                          {
                            backgroundColor: isSel
                              ? "rgba(104, 21, 245, 0.12)"
                              : "transparent",
                            borderColor: tokens.cardBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.modalOptTitle, { color: tokens.textPrimary }]}>
                          {lbl}
                        </Text>
                        {isSel ? <CheckCircle2 size={18} color="#6815F5" /> : null}
                      </Pressable>
                    );
                  })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Filter Bottom Sheet Modal */}
      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t("fees.filterTitle")}
              </Text>
              <Pressable onPress={() => setFilterSheetOpen(false)}>
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.sheetFieldGroup}>
              <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                {t("fees.feeCategoryLabel")}
              </Text>
              <View style={styles.categoryChipsWrap}>
                {categoryChoices.map((cat) => {
                  const sel = categoryFilter === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setCategoryFilter(cat)}
                      style={[
                        styles.categoryChip,
                        {
                          backgroundColor: sel ? "rgba(104, 21, 245, 0.14)" : tokens.inputBg,
                          borderColor: sel ? "#6815F5" : tokens.inputBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.categoryChipText,
                          { color: sel ? tokens.textAccent : tokens.textPrimary },
                        ]}
                      >
                        {cat === "ALL" ? t("fees.allCategories") : cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.twoInputRow}>
              <View style={styles.halfFieldCol}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  {t("fees.minAmountLabel")}
                </Text>
                <TextInput
                  value={minAmountRupees}
                  onChangeText={setMinAmountRupees}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.sheetInput,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor: tokens.inputBorder,
                      color: tokens.textPrimary,
                    },
                    Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                  ]}
                />
              </View>
              <View style={styles.halfFieldCol}>
                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                  {t("fees.maxAmountLabel")}
                </Text>
                <TextInput
                  value={maxAmountRupees}
                  onChangeText={setMaxAmountRupees}
                  keyboardType="numeric"
                  placeholder="15000"
                  placeholderTextColor={tokens.textMuted}
                  style={[
                    styles.sheetInput,
                    {
                      backgroundColor: tokens.inputBg,
                      borderColor: tokens.inputBorder,
                      color: tokens.textPrimary,
                    },
                    Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                  ]}
                />
              </View>
            </View>

            <View style={styles.sheetActionsRow}>
              <Pressable
                onPress={resetAllFilters}
                style={[
                  styles.sheetResetBtn,
                  {
                    backgroundColor: tokens.outlineBtnBg,
                    borderColor: tokens.outlineBtnBorder,
                  },
                ]}
              >
                <Text style={[styles.outlineActionText, { color: tokens.outlineBtnFg }]}>
                  {t("fees.resetBtn")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const minV = Number(minAmountRupees.trim());
                  const maxV = Number(maxAmountRupees.trim());
                  setAppliedCategory(categoryFilter);
                  setAppliedMinPaise(
                    minAmountRupees.trim() && Number.isFinite(minV)
                      ? Math.round(minV * 100)
                      : null,
                  );
                  setAppliedMaxPaise(
                    maxAmountRupees.trim() && Number.isFinite(maxV)
                      ? Math.round(maxV * 100)
                      : null,
                  );
                  setFilterSheetOpen(false);
                }}
                style={styles.payActionOuter}
              >
                <LinearGradient
                  colors={tokens.activeTabGradient}
                  style={styles.filterGradPill}
                >
                  <Text style={styles.filterGradText}>{t("fees.applyFiltersBtn")}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Transaction Details Modal */}
      <Modal
        visible={Boolean(selectedTxnModal)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTxnModal(null)}
      >
        <View style={styles.sheetOverlay}>
          {selectedTxnModal ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <View>
                  <Text style={styles.modalOverline}>{t("fees.transactionReceipt")}</Text>
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {selectedTxnModal.feeHead}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedTxnModal(null)}>
                  <X size={20} color={tokens.textPrimary} />
                </Pressable>
              </View>

              <View
                style={[
                  styles.detailBox,
                  {
                    backgroundColor: tokens.miniCardBg,
                    borderColor: tokens.miniCardBorder,
                  },
                ]}
              >
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.transactionIdLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {selectedTxnModal.referenceNo || selectedTxnModal.id}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.amountPaidLabel")}
                  </Text>
                  <Text style={[styles.detailValBold, { color: tokens.textPaid }]}>
                    {formatInrFromPaise(selectedTxnModal.amountPaise)}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.dateTimeLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {formatDateShort(selectedTxnModal.paymentDate, locale)}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.paymentMethodLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {selectedTxnModal.paymentMode}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.receiptNoLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {selectedTxnModal.receiptNumber}
                  </Text>
                </View>
              </View>

              <View style={styles.sheetActionsRow}>
                <Pressable
                  onPress={() => {
                    const tx = selectedTxnModal;
                    setSelectedTxnModal(null);
                    void handleExportPdf(
                      {
                        schoolName: school?.name,
                        documentTitle: `Payment Receipt ${tx.receiptNumber}`,
                        studentName: wardDisplayName,
                        studentMeta: wardMeta,
                        admissionNumber: wardAdm,
                        academicYear: tx.academicYear || activeYear,
                        referenceLabel: `Date: ${formatDateShort(tx.paymentDate, locale)} | Mode: ${tx.paymentMode}`,
                        summaryRightTop: `Receipt: ${tx.receiptNumber}`,
                        summaryRightBottom: `Paid: ${formatInrFromPaise(tx.amountPaise)}`,
                        headers: ["FEE HEAD", "DATE", "MODE", "AMOUNT PAID"],
                        rows: [
                          {
                            label: tx.feeHead,
                            col1: formatDateShort(tx.paymentDate, locale),
                            col2: tx.paymentMode,
                            col3: formatInrFromPaise(tx.amountPaise),
                          },
                        ],
                        footerSummary: `Verified Settlement (${tx.status || "PAID"}) - Reference: ${tx.referenceNo || tx.receiptNumber}`,
                      },
                      `${tx.receiptNumber}.pdf`,
                      tx.receiptNumber,
                    );
                  }}
                  style={[
                    styles.sheetResetBtn,
                    {
                      backgroundColor: tokens.outlineBtnBg,
                      borderColor: tokens.outlineBtnBorder,
                    },
                  ]}
                >
                  <Download size={15} color={tokens.outlineBtnFg} />
                  <Text style={[styles.outlineActionText, { color: tokens.outlineBtnFg }]}>
                    {t("fees.receiptPdfBtn")}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const tx = selectedTxnModal;
                    setSelectedTxnModal(null);
                    void Share.share({
                      title: tx.receiptNumber,
                      message: `${school?.name || "ScholoNix"} Receipt ${tx.receiptNumber} for ${wardDisplayName}: ${formatInrFromPaise(tx.amountPaise)} paid for ${tx.feeHead} on ${formatDateShort(tx.paymentDate, locale)} via ${tx.paymentMode}.`,
                    }).catch(() => undefined);
                  }}
                  style={styles.payActionOuter}
                >
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    style={styles.filterGradPill}
                  >
                    <Share2 size={15} color="#FFFFFF" />
                    <Text style={styles.filterGradText}>{t("fees.shareReceiptBtn")}</Text>
                  </LinearGradient>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Invoice Details Modal */}
      <Modal
        visible={Boolean(selectedInvModal)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedInvModal(null)}
      >
        <View style={styles.sheetOverlay}>
          {selectedInvModal ? (
            <View
              style={[
                styles.sheetCard,
                { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
              ]}
            >
              <View style={styles.sectionHeaderRow}>
                <View>
                  <Text style={styles.modalOverline}>{selectedInvModal.feeHeadName}</Text>
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {selectedInvModal.invoiceNumber}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedInvModal(null)}>
                  <X size={20} color={tokens.textPrimary} />
                </Pressable>
              </View>

              <View
                style={[
                  styles.detailBox,
                  {
                    backgroundColor: tokens.miniCardBg,
                    borderColor: tokens.miniCardBorder,
                  },
                ]}
              >
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.studentLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {wardDisplayName} ({wardAdm})
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.issueDateLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {formatDateShort(selectedInvModal.issueDate, locale)}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.dueDateLabel")}
                  </Text>
                  <Text style={[styles.detailVal, { color: tokens.textPrimary }]}>
                    {formatDateShort(selectedInvModal.dueDate, locale)}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.totalAmountLabel")}
                  </Text>
                  <Text style={[styles.detailValBold, { color: tokens.textPrimary }]}>
                    {formatInrFromPaise(selectedInvModal.totalPaise)}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailKey, { color: tokens.textMuted }]}>
                    {t("fees.paidOutstandingLabel")}
                  </Text>
                  <Text
                    style={[
                      styles.detailValBold,
                      {
                        color:
                          selectedInvModal.balancePaise > 0
                            ? tokens.textDue
                            : tokens.textPaid,
                      },
                    ]}
                  >
                    {formatInrFromPaise(selectedInvModal.paidPaise)} /{" "}
                    {formatInrFromPaise(selectedInvModal.balancePaise)}
                  </Text>
                </View>
              </View>

              <View style={styles.sheetActionsRow}>
                <Pressable
                  onPress={() => {
                    const inv = selectedInvModal;
                    setSelectedInvModal(null);
                    void handleExportPdf(
                      {
                        schoolName: school?.name,
                        documentTitle: `Fee Invoice ${inv.invoiceNumber}`,
                        studentName: wardDisplayName,
                        studentMeta: wardMeta,
                        admissionNumber: wardAdm,
                        academicYear: inv.academicYear,
                        referenceLabel: `Issue: ${inv.issueDate} | Due: ${inv.dueDate}`,
                        summaryRightTop: `Total: ${formatInrFromPaise(inv.totalPaise)}`,
                        summaryRightBottom: `Paid: ${formatInrFromPaise(inv.paidPaise)} | Due: ${formatInrFromPaise(inv.balancePaise)}`,
                        headers: ["FEE HEAD", "TOTAL", "PAID", "BALANCE"],
                        rows: [
                          {
                            label: inv.feeHeadName,
                            col1: formatInrFromPaise(inv.totalPaise),
                            col2: formatInrFromPaise(inv.paidPaise),
                            col3: formatInrFromPaise(inv.balancePaise),
                          },
                        ],
                        footerSummary: `Status: ${inv.status}`,
                      },
                      `${inv.invoiceNumber}.pdf`,
                      inv.invoiceNumber,
                    );
                  }}
                  style={[
                    styles.sheetResetBtn,
                    {
                      backgroundColor: tokens.outlineBtnBg,
                      borderColor: tokens.outlineBtnBorder,
                    },
                  ]}
                >
                  <Download size={15} color={tokens.outlineBtnFg} />
                  <Text style={[styles.outlineActionText, { color: tokens.outlineBtnFg }]}>
                    {t("fees.downloadPdfBtn")}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const inv = selectedInvModal;
                    setSelectedInvModal(null);
                    void Share.share({
                      title: inv.invoiceNumber,
                      message: `${school?.name || "ScholoNix"} Invoice ${inv.invoiceNumber} (${inv.feeHeadName}) for ${wardDisplayName}: Total ${formatInrFromPaise(inv.totalPaise)}, Paid ${formatInrFromPaise(inv.paidPaise)}, Balance ${formatInrFromPaise(inv.balancePaise)}. Due: ${formatDateShort(inv.dueDate, locale)}.`,
                    }).catch(() => undefined);
                  }}
                  style={styles.payActionOuter}
                >
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    style={styles.filterGradPill}
                  >
                    <Share2 size={15} color="#FFFFFF" />
                    <Text style={styles.filterGradText}>{t("fees.shareInvoiceBtn")}</Text>
                  </LinearGradient>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Secure Payment Confirmation Modal */}
      <Modal
        visible={paymentModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPaymentModalOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {activePayOrder ? t("fees.scanOrOpenUpiApp") : t("fees.confirmFeePayment")}
              </Text>
              <Pressable
                onPress={() => {
                  setPaymentModalOpen(false);
                  setActivePayOrder(null);
                  setActiveCheckout(null);
                  setLocalModalError(null);
                  onResetPaymentError?.();
                }}
              >
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            {activePayOrder ? (
              <View style={styles.sheetFieldGroup}>
                <View
                  style={[
                    styles.miniCard,
                    styles.paySummaryBox,
                    {
                      backgroundColor: tokens.miniCardBg,
                      borderColor: tokens.miniCardBorder,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.modalOptTitle, { color: tokens.textPrimary }]}>
                      {activePayOrder.receiverName || school?.name || wardDisplayName}
                    </Text>
                    <Text
                      selectable
                      style={[styles.recordSub, { color: tokens.textAccent }]}
                      numberOfLines={1}
                    >
                      UPI ID: {activePayOrder.receiverUpiId || activeCheckout?.vpa || "School UPI"}
                    </Text>
                    {activePayOrder.receiverPhone || paymentConfig?.receiverPhone ? (
                      <Text
                        selectable
                        style={[styles.payCatMeta, { color: tokens.textPrimary, fontWeight: "700" }]}
                        numberOfLines={1}
                      >
                        Mobile: {activePayOrder.receiverPhone || paymentConfig?.receiverPhone}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.payDueHero, { color: "#6815F5" }]}>
                    {formatInrFromPaise(activePayOrder.amountPaise)}
                  </Text>
                </View>

                {activeCheckout?.qrImage ? (
                  <View
                    style={[
                      styles.qrPreviewBox,
                      {
                        backgroundColor: "#FFFFFF",
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <Image
                      source={{ uri: activeCheckout.qrImage }}
                      alt={`UPI QR Code for ${activePayOrder.receiverUpiId || "School"}`}
                      style={styles.qrImage}
                      resizeMode="contain"
                    />
                  </View>
                ) : null}

                <View style={styles.sheetActionsRow}>
                  {activePayOrder.receiverUpiId || activeCheckout?.vpa ? (
                    <Pressable
                      onPress={() => {
                        const vpa = activePayOrder.receiverUpiId || activeCheckout?.vpa || "";
                        if (
                          Platform.OS === "web" &&
                          typeof navigator !== "undefined" &&
                          navigator.clipboard?.writeText
                        ) {
                          void navigator.clipboard.writeText(vpa).catch(() => undefined);
                        }
                        setToastText(t("fees.upiIdCopied", { vpa }));
                      }}
                      style={[
                        styles.sheetResetBtn,
                        {
                          backgroundColor: tokens.outlineBtnBg,
                          borderColor: tokens.outlineBtnBorder,
                        },
                      ]}
                    >
                      <Copy size={14} color={tokens.outlineBtnFg} />
                      <Text style={[styles.outlineActionText, { color: tokens.outlineBtnFg }]}>
                        {t("fees.copyUpiIdBtn")}
                      </Text>
                    </Pressable>
                  ) : null}

                  {activeCheckout?.upiUri && onOpenUpiUrl ? (
                    <Pressable
                      onPress={async () => {
                        const opened = await onOpenUpiUrl(activeCheckout.upiUri);
                        if (!opened) {
                          setLocalModalError(
                            "No UPI app opened automatically. Scan the QR code or copy the UPI ID / Mobile Number above, then enter your UTR.",
                          );
                        }
                      }}
                      style={styles.payActionOuter}
                    >
                      <LinearGradient
                        colors={tokens.activeTabGradient}
                        style={styles.filterGradPill}
                      >
                        <ExternalLink size={14} color="#FFFFFF" />
                        <Text style={styles.filterGradText}>{t("fees.openUpiAppBtn")}</Text>
                      </LinearGradient>
                    </Pressable>
                  ) : null}
                </View>

                <Text style={[styles.payCatMeta, { color: tokens.textMuted }]}>
                  Scan the QR code in Paytm / PhonePe / GPay (or pay to the Mobile Number / UPI ID above) and submit your 12-digit UTR.
                </Text>

                <View style={styles.sheetFieldGroup}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    {t("fees.utrInputLabel")}
                  </Text>
                  <TextInput
                    value={utrInput}
                    onChangeText={(txt) => {
                      setUtrInput(txt);
                      setLocalModalError(null);
                    }}
                    placeholder={t("fees.utrPlaceholder")}
                    placeholderTextColor={tokens.textMuted}
                    autoCapitalize="characters"
                    style={[
                      styles.sheetInput,
                      {
                        backgroundColor: tokens.inputBg,
                        borderColor: tokens.inputBorder,
                        color: tokens.textPrimary,
                      },
                      Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                    ]}
                  />
                </View>

                {localModalError || utrError ? (
                  <Text style={[styles.paymentErrorText, { color: tokens.textDue }]}>
                    {localModalError || utrError}
                  </Text>
                ) : null}

                <Pressable
                  disabled={submittingUtr || utrInput.trim().length < 6}
                  onPress={async () => {
                    if (!onConfirmUtr) return;
                    try {
                      const res = await onConfirmUtr(activePayOrder.orderId, utrInput.trim());
                      if (res?.settled) {
                        setToastText(res.message || t("fees.paymentSuccessToast"));
                      } else {
                        setToastText(res?.message || t("fees.utrSubmittedToast"));
                      }
                      setActivePayOrder(null);
                      setActiveCheckout(null);
                      setUtrInput("");
                      setSelectedPayHeadIds([]);
                      setPaymentModalOpen(false);
                    } catch (err) {
                      setLocalModalError(
                        err instanceof Error ? err.message : "Failed to verify UTR.",
                      );
                    }
                  }}
                  accessibilityRole="button"
                >
                  <LinearGradient
                    colors={tokens.activeTabGradient}
                    style={[
                      styles.verifyPayBtn,
                      submittingUtr || utrInput.trim().length < 6 ? { opacity: 0.6 } : null,
                    ]}
                  >
                    {submittingUtr ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <CheckCircle2 size={17} color="#FFFFFF" />
                    )}
                    <Text style={styles.verifyPayText}>
                      {submittingUtr ? t("fees.submittingUtr") : t("fees.submitUtrBtn")}
                    </Text>
                  </LinearGradient>
                </Pressable>

                {onCancelOrder ? (
                  <Pressable
                    disabled={cancellingOrder}
                    onPress={async () => {
                      await onCancelOrder(activePayOrder.orderId);
                      setActivePayOrder(null);
                      setActiveCheckout(null);
                      setPaymentModalOpen(false);
                    }}
                    style={{ alignItems: "center", paddingVertical: 6 }}
                  >
                    <Text style={[styles.selectAllLink, { color: tokens.textDue }]}>
                      {t("fees.cancelOrderBtn")}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <>
                {paymentConfig?.isUpiActive && paymentConfig.upiId ? (
                  <View
                    style={[
                      styles.miniCard,
                      {
                        backgroundColor: tokens.tilePurpleBg,
                        borderColor: tokens.cardBorder,
                        justifyContent: "space-between",
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.headCatSubText, { color: tokens.textAccent }]}>
                        {t("fees.payingToReceiver", { name: paymentConfig.payeeName })}
                      </Text>
                      <Text style={[styles.modalOptTitle, { color: tokens.textPrimary }]}>
                        {paymentConfig.upiId}
                      </Text>
                    </View>
                    <QrCode size={20} color="#6815F5" />
                  </View>
                ) : null}

            <View
              style={[
                styles.miniCard,
                styles.paySummaryBox,
                {
                  backgroundColor: tokens.miniCardBg,
                  borderColor: tokens.miniCardBorder,
                },
              ]}
            >
              <View>
                <Text style={[styles.modalOptTitle, { color: tokens.textPrimary }]}>
                  {wardDisplayName}
                </Text>
                <Text style={[styles.recordSub, { color: tokens.textAccent }]}>
                  {t("fees.selectedPayableAmount")}
                </Text>
              </View>
              <Text style={[styles.payDueHero, { color: "#6815F5" }]}>
                {formatInrFromPaise(selectedPayTotalPaise)}
              </Text>
            </View>

            {unpaidPayableHeads.length > 0 ? (
              <View style={styles.sheetFieldGroup}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                    {t("fees.selectCategoriesToPay")}
                  </Text>
                  {unpaidPayableHeads.length > 1 ? (
                    <Pressable
                      onPress={() => {
                        if (selectedPayableHeads.length === unpaidPayableHeads.length) {
                          setSelectedPayHeadIds([]);
                        } else {
                          setSelectedPayHeadIds(unpaidPayableHeads.map((h) => h.id));
                        }
                      }}
                      hitSlop={6}
                    >
                      <Text style={[styles.selectAllLink, { color: tokens.textAccent }]}>
                        {selectedPayableHeads.length === unpaidPayableHeads.length
                          ? t("fees.clearSelectionLabel")
                          : t("fees.selectAllLabel")}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                <ScrollView
                  style={styles.payCategoryScroll}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.payCategoryList}>
                    {unpaidPayableHeads.map((head) => {
                      const isChecked = selectedPayHeadIds.includes(head.id);
                      const catLabel = normalizeCategoryLabel(head.category, head.feeHeadName);
                      return (
                        <Pressable
                          key={head.id}
                          onPress={() => togglePayHeadId(head.id)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isChecked }}
                          style={[
                            styles.payCategoryRow,
                            {
                              backgroundColor: isChecked
                                ? "rgba(104, 21, 245, 0.10)"
                                : tokens.miniCardBg,
                              borderColor: isChecked ? "#6815F5" : tokens.miniCardBorder,
                            },
                          ]}
                        >
                          <View style={styles.payCategoryLeft}>
                            <View
                              style={[
                                styles.payCheckbox,
                                {
                                  backgroundColor: isChecked ? "#6815F5" : "transparent",
                                  borderColor: isChecked ? "#6815F5" : tokens.textMuted,
                                },
                              ]}
                            >
                              {isChecked ? <Check size={12} color="#FFFFFF" /> : null}
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text
                                style={[styles.payCatHeadName, { color: tokens.textPrimary }]}
                                numberOfLines={1}
                              >
                                {head.feeHeadName}
                              </Text>
                              <Text
                                style={[styles.payCatMeta, { color: tokens.textMuted }]}
                                numberOfLines={1}
                              >
                                {catLabel} • {t("fees.duePrefix", { date: formatDateShort(head.dueDate, locale) })}
                              </Text>
                            </View>
                          </View>
                          <Text style={[styles.payCatAmt, { color: tokens.textDue }]}>
                            {formatInrFromPaise(head.duePaise)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>

                {selectedPayTotalPaise <= 0 ? (
                  <Text style={[styles.paymentErrorText, { color: tokens.textDue }]}>
                    {t("fees.selectAtLeastOneCategory")}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.sheetFieldGroup}>
              <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>
                {t("fees.selectPaymentMethod")}
              </Text>
              <View
                style={[
                  styles.payMethodPillInactive,
                  {
                    backgroundColor: "rgba(104, 21, 245, 0.08)",
                    borderColor: "#6815F5",
                    flexDirection: "row",
                    justifyContent: "space-between",
                    paddingHorizontal: 14,
                  },
                ]}
              >
                <Text style={[styles.payMethodTextInactive, { color: "#6815F5" }]}>
                  {t("fees.methodUpi")}
                </Text>
                <Text style={[styles.payCatMeta, { color: tokens.textMuted }]}>
                  GPay • PhonePe • Paytm • BHIM
                </Text>
              </View>
            </View>

            {paymentConfig && !isUpiConfiguredForSchool ? (
              <View style={styles.paymentErrorBox}>
                <AlertCircle size={15} color={tokens.textDue} />
                <Text style={[styles.paymentErrorText, { color: tokens.textDue, flex: 1 }]}>
                  {t("fees.upiNotConfigured")}
                </Text>
              </View>
            ) : localModalError || paymentError ? (
              <View style={styles.paymentErrorBox}>
                <AlertCircle size={15} color={tokens.textDue} />
                <Text style={[styles.paymentErrorText, { color: tokens.textDue, flex: 1 }]}>
                  {localModalError || paymentError}
                </Text>
              </View>
            ) : null}

            <Pressable
              disabled={
                paying ||
                selectedPayTotalPaise <= 0 ||
                (Boolean(paymentConfig) && !isUpiConfiguredForSchool)
              }
              onPress={async () => {
                if (!onPayDue || selectedPayTotalPaise <= 0) return;
                setLocalModalError(null);
                onResetPaymentError?.();
                const chosenHeads =
                  selectedPayableHeads.length > 0
                    ? selectedPayableHeads
                    : unpaidPayableHeads;
                const chosenLabels = chosenHeads.map((h) => h.feeHeadName);
                const chosenIds = chosenHeads
                  .filter((h) => h.id !== "summary-tuition")
                  .map((h) => h.id);
                const chosenCategories = Array.from(
                  new Set(chosenHeads.map((h) => h.category).filter(Boolean)),
                );
                // If an active INITIATED order already exists for this exact amount & selection, resume it & launch UPI app
                const existingInitiated = actionablePendingOrders.find((ord) => {
                  if (ord.status !== "INITIATED") return false;
                  if (ord.amountPaise !== selectedPayTotalPaise) return false;
                  if (new Date(ord.expiresAt).getTime() <= Date.now()) return false;
                  if (chosenIds.length === 0) return ord.assignmentIds.length === 0;
                  return (
                    ord.assignmentIds.length === chosenIds.length &&
                    chosenIds.every((id) => ord.assignmentIds.includes(id))
                  );
                });
                if (existingInitiated) {
                  openExistingOrderModal(existingInitiated);
                  if (existingInitiated.upiUri && onOpenUpiUrl) {
                    const opened = await onOpenUpiUrl(existingInitiated.upiUri);
                    if (!opened) {
                      setLocalModalError(
                        "No UPI app opened automatically. Scan the QR code or copy the UPI ID above, then enter your UTR.",
                      );
                    }
                  }
                  return;
                }
                try {
                  const result = await onPayDue({
                    feeLabels: chosenLabels.length > 0 ? chosenLabels : ["School Fee Dues"],
                    assignmentIds: chosenIds.length > 0 ? chosenIds : undefined,
                    categories: chosenCategories.length > 0 ? chosenCategories : undefined,
                    amountPaise: selectedPayTotalPaise,
                    paymentMethod: "UPI",
                  });
                  if (result && typeof result === "object" && result.status === "SUCCESS") {
                    setToastText(result.message || t("fees.paymentSuccessToast"));
                    setSelectedPayHeadIds([]);
                    setPaymentModalOpen(false);
                    return;
                  }
                  if (result && typeof result === "object" && result.order) {
                    setActivePayOrder(result.order);
                    setActiveCheckout(result.checkout ?? null);
                    setToastText(result.message || t("campus.paymentPendingTitle"));
                    return;
                  }
                  setToastText(
                    (result && typeof result === "object" && result.message) ||
                      t("campus.paymentPendingTitle"),
                  );
                  setSelectedPayHeadIds([]);
                  setPaymentModalOpen(false);
                } catch (err) {
                  setLocalModalError(
                    err instanceof Error ? err.message : "Failed to initialize payment.",
                  );
                }
              }}
              accessibilityRole="button"
            >
              <LinearGradient
                colors={tokens.activeTabGradient}
                style={[
                  styles.verifyPayBtn,
                  paying ||
                  selectedPayTotalPaise <= 0 ||
                  (Boolean(paymentConfig) && !isUpiConfiguredForSchool)
                    ? { opacity: 0.55 }
                    : null,
                ]}
              >
                {paying ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Lock size={17} color="#FFFFFF" />
                )}
                <Text style={styles.verifyPayText}>
                  {paying ? t("fees.processingPayment") : t("fees.verifyAndPayNow")}
                </Text>
              </LinearGradient>
            </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Toast Feedback */}
      {toastText ? (
        <View style={styles.toastBanner}>
          <CheckCircle2 size={16} color="#00D9FF" />
          <Text style={styles.toastText} numberOfLines={1}>
            {toastText}
          </Text>
          <Pressable onPress={() => setToastText(null)} hitSlop={8}>
            <X size={15} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: 112 },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 42,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  topAppBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  headerSpacer: { width: 38 },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 4,
  },
  headingTextCol: { flex: 1 },
  headingTitle: {
    color: "#FFFFFF",
    fontSize: 25,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  headingSub: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },
  overlapWrap: {
    paddingHorizontal: SPACING.lg,
    marginTop: -26,
    zIndex: 20,
  },
  studentGlassCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    shadowColor: "#080B63",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 4,
  },
  studentLeftBtn: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  avatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  studentInfoCol: { flex: 1 },
  studentNameRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  studentName: { fontSize: 16, fontWeight: "800", flexShrink: 1 },
  studentMeta: { fontSize: 12, fontWeight: "600", marginTop: 1 },
  studentAdm: { fontSize: 11, fontWeight: "500", marginTop: 1 },
  viewProfilePill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  viewProfileText: { fontSize: 11, fontWeight: "700" },
  dropdownCard: {
    marginTop: 8,
    borderRadius: 18,
    borderWidth: 1,
    padding: 6,
    gap: 4,
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  dropdownLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarSmallText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  dropdownName: { fontSize: 14, fontWeight: "700" },
  dropdownMeta: { fontSize: 12, fontWeight: "600" },
  mainBody: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: SPACING.md,
  },
  segmentedBar: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    flexDirection: "row",
    gap: 4,
  },
  tabTouch: { flex: 1 },
  tabActivePill: {
    borderRadius: RADII.pill,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabActiveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  tabInactiveInner: {
    borderRadius: RADII.pill,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabInactiveText: { fontSize: 12, fontWeight: "600" },
  selectorRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  selectorPillFlex: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  selectorPillShrink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignSelf: "flex-start",
  },
  selectorPillLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  selectorPillText: { fontSize: 12, fontWeight: "700" },
  tabStack: { gap: SPACING.md },
  dashCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  donutSplitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  donutWrap: {
    width: 124,
    height: 124,
    alignItems: "center",
    justifyContent: "center",
  },
  donutCenterText: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  donutPctText: { fontSize: 22, fontWeight: "800" },
  donutSubText: { fontSize: 11, fontWeight: "600", marginTop: 1 },
  miniCardsCol: {
    flex: 1,
    borderLeftWidth: 1,
    paddingLeft: SPACING.md,
    gap: 8,
  },
  miniCard: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  miniCardTextWrap: { flex: 1 },
  miniCardValue: { fontSize: 14, fontWeight: "800" },
  miniCardLabel: { fontSize: 11, fontWeight: "600" },
  sectionBlock: { gap: 8 },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitleLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionTitle: { fontSize: 17, fontWeight: "800" },
  tableCard: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  tableTotalRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  colHead: { flex: 2.1 },
  colMoney: { flex: 1.05, textAlign: "right" },
  textRight: { textAlign: "right" },
  thText: { fontSize: 11, fontWeight: "700" },
  headCell: { flexDirection: "row", alignItems: "center", gap: 7, paddingRight: 4 },
  headNameText: { fontSize: 12, fontWeight: "600", flex: 1 },
  cellNum: { fontSize: 12, fontWeight: "500" },
  cellPaid: { fontSize: 12, fontWeight: "700" },
  cellDue: { fontSize: 12, fontWeight: "700" },
  totalLabel: { fontSize: 13, fontWeight: "800" },
  totalMoney: { fontSize: 12, fontWeight: "800" },
  structSubLabel: { fontSize: 12, fontWeight: "600", marginTop: -4 },
  structHeaderBox: { padding: 12, borderBottomWidth: 1, gap: 4 },
  structHeaderTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  structNameText: { fontSize: 14, fontWeight: "800", flex: 1 },
  structFreqBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  structFreqText: { fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
  structMetaText: { fontSize: 11, fontWeight: "600" },
  structDescText: { fontSize: 11, fontWeight: "500", lineHeight: 16 },
  structBadgesRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  structMiniBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.pill },
  structMiniBadgeText: { fontSize: 10, fontWeight: "700" },
  structLineMeta: { fontSize: 10, fontWeight: "600", marginTop: 1 },
  actionGrid: { flexDirection: "row", alignItems: "stretch", gap: 10, paddingTop: 2 },
  outlineActionBtn: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1.5,
    paddingVertical: 11,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  outlineActionBtnRound: {
    flex: 1,
    borderRadius: RADII.pill,
    borderWidth: 1.5,
    paddingVertical: 11,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  outlineActionText: { fontSize: 12, fontWeight: "700", textAlign: "center" },
  payActionOuter: { flex: 1 },
  payActionGrad: {
    flex: 1,
    borderRadius: 22,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  payActionTextWrap: { gap: 1 },
  payBtnSub: { color: "rgba(255, 255, 255, 0.9)", fontSize: 11, fontWeight: "600" },
  payBtnVal: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  filterGradPill: {
    flex: 1,
    borderRadius: RADII.pill,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  filterGradText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  threeGrid: { flexDirection: "row", gap: 8 },
  summaryBox3: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  summaryVal3: { fontSize: 15, fontWeight: "800" },
  summaryLbl: { fontSize: 11, fontWeight: "600", textAlign: "center" },
  fourGrid: { flexDirection: "row", gap: 6 },
  summaryBox4: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  summaryVal4: { fontSize: 16, fontWeight: "800" },
  summaryVal4Sm: { fontSize: 13, fontWeight: "800" },
  summaryLbl4: { fontSize: 10, fontWeight: "600", textAlign: "center" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchPill: {
    flex: 1,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 2 },
  searchFilterBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cardsStack: { gap: 10 },
  recordCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 13,
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 2,
  },
  txnRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  invTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  recordLeft: { flexDirection: "row", alignItems: "center", gap: 11, flex: 1 },
  recordLeftTop: { flexDirection: "row", alignItems: "flex-start", gap: 10, flex: 1 },
  circleIconTile: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  recordCopy: { flex: 1, gap: 2 },
  recordTitle: { fontSize: 14, fontWeight: "800" },
  invCatText: { fontSize: 12, fontWeight: "600" },
  recordSub: { fontSize: 11, fontWeight: "500" },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  invDatesRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  recordDate: { fontSize: 11, fontWeight: "500" },
  recordRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  amountBadgeCol: { alignItems: "flex-end", gap: 4 },
  amountGreen: { fontSize: 15, fontWeight: "800" },
  invTotalAmt: { fontSize: 15, fontWeight: "800" },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  invBottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 4,
  },
  invStrip: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 1,
  },
  invStripText: { fontSize: 11, fontWeight: "700" },
  invMiniBtns: { flexDirection: "row", alignItems: "center", gap: 6 },
  miniOutlineBtn: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  miniOutlineText: { color: "#6815F5", fontSize: 11, fontWeight: "700" },
  emptyStateCard: { alignItems: "center", paddingVertical: SPACING.xxl },
  emptyBody: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  resetPillBtn: {
    borderRadius: RADII.pill,
    paddingHorizontal: 18,
    paddingVertical: 9,
    marginTop: 4,
  },
  resetPillText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.lg,
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  modalList: { gap: 8 },
  modalOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  modalOptTitle: { fontSize: 14, fontWeight: "700" },
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.55)",
    justifyContent: "flex-end",
    padding: SPACING.lg,
  },
  sheetCard: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  modalOverline: {
    color: "#6815F5",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  detailBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  detailKey: { fontSize: 12, fontWeight: "500" },
  detailVal: { fontSize: 12, fontWeight: "700" },
  detailValBold: { fontSize: 13, fontWeight: "800" },
  sheetFieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: "700" },
  categoryChipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  categoryChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  categoryChipText: { fontSize: 12, fontWeight: "600" },
  twoInputRow: { flexDirection: "row", gap: 10 },
  halfFieldCol: { flex: 1, gap: 5 },
  sheetInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  sheetActionsRow: { flexDirection: "row", gap: 10, paddingTop: 4 },
  sheetResetBtn: {
    flex: 1,
    borderRadius: RADII.pill,
    borderWidth: 1.5,
    paddingVertical: 11,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  paySummaryBox: { justifyContent: "space-between", paddingVertical: 12, paddingHorizontal: 14 },
  payDueHero: { fontSize: 18, fontWeight: "800" },
  payMethodsGrid: { flexDirection: "row", gap: 8 },
  payMethodTouch: { flex: 1 },
  payMethodPillActive: {
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  payMethodTextActive: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  payMethodPillInactive: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  payMethodTextInactive: { fontSize: 12, fontWeight: "700" },
  paymentErrorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(220, 38, 38, 0.28)",
    backgroundColor: "rgba(220, 38, 38, 0.08)",
  },
  paymentErrorText: { fontSize: 12, fontWeight: "600", lineHeight: 17 },
  verifyPayBtn: {
    borderRadius: 20,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  verifyPayText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  headCatSubText: { fontSize: 10, fontWeight: "600", marginTop: 1 },
  dueCellCol: { alignItems: "flex-end", gap: 3 },
  inlinePayBadge: {
    backgroundColor: "#6815F5",
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  inlinePayBadgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  miniPaySolidBtn: {
    backgroundColor: "#6815F5",
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  miniPaySolidText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  selectAllLink: { fontSize: 11, fontWeight: "700" },
  payCategoryScroll: { maxHeight: 190 },
  payCategoryList: { gap: 7 },
  payCategoryRow: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  payCategoryLeft: { flexDirection: "row", alignItems: "center", gap: 9, flex: 1 },
  payCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  payCatHeadName: { fontSize: 13, fontWeight: "700" },
  payCatMeta: { fontSize: 10, fontWeight: "500", marginTop: 1 },
  payCatAmt: { fontSize: 13, fontWeight: "800" },
  qrPreviewBox: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    alignSelf: "center",
  },
  qrImage: { width: 168, height: 168 },
  toastBanner: {
    position: "absolute",
    bottom: 96,
    alignSelf: "center",
    backgroundColor: "#080B63",
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#080B63",
    shadowOpacity: 0.28,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 8,
  },
  toastText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
});
