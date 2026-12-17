"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Info,
  Landmark,
  Layers,
  Lock,
  Mail,
  MessageSquare,
  Pencil,
  Percent,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Send,
  Settings,
  Smartphone,
  Trash2,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import {
  COMMON_UPI_HANDLES,
  isPlaceholderUpiId,
  normalizeIndianMobile,
  normalizeUpiHandle,
  normalizeUpiVpa,
} from "@/modules/fees/upi-validation";
import type {
  FeeCustomPermission,
  FeeInstallmentPlanConfig,
  FeeLateFeeRuleConfig,
  FeePaymentMethodConfig,
  FeePaymentPspProvider,
  FeePaymentReceiverType,
  FeePaymentSettlementMode,
  FeeReminderRuleConfig,
  FeeRoleDefinition,
  FeeSettingsConfig,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";

interface FeeSettingsPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
}

type SettingsSubTab =
  | "general"
  | "payment-methods"
  | "receipts"
  | "reminders"
  | "late-fee"
  | "installments"
  | "permissions"
  | "reports";

const DEFAULT_PAYMENT_METHOD_CONFIGS: FeePaymentMethodConfig[] = [
  {
    id: "UPI",
    name: "UPI",
    type: "ONLINE",
    providerDetails: "Google Pay, PhonePe, Paytm, etc.",
    description: "Pay using UPI apps like Google Pay, PhonePe, Paytm, etc.",
    isActive: true,
    isDefault: true,
    upiId: "school@upi",
    qrFileName: "school-upi-qr.png",
  },
  {
    id: "CASH",
    name: "Cash",
    type: "OFFLINE",
    providerDetails: "Cash at School Counter",
    description: "Direct cash collection at the school fee counter.",
    isActive: true,
    isDefault: false,
  },
  {
    id: "CHEQUE",
    name: "Cheque / DD",
    type: "OFFLINE",
    providerDetails: "Cheque / Demand Draft",
    description: "Cheque or Demand Draft payable at school office.",
    isActive: true,
    isDefault: false,
  },
  {
    id: "BANK_TRANSFER",
    name: "Bank Transfer (NEFT/RTGS/IMPS)",
    type: "OFFLINE",
    providerDetails: "Account Transfer (NEFT / RTGS / IMPS)",
    description: "Direct bank transfer to school collection account.",
    isActive: false,
    isDefault: false,
  },
];

const PAYMENT_METHOD_OPTIONS = [
  { id: "UPI", label: "UPI (Google Pay, PhonePe, etc.)", configurable: true },
  { id: "CASH", label: "Cash", configurable: false },
  { id: "CHEQUE", label: "Cheque / DD", configurable: false },
  { id: "BANK_TRANSFER", label: "Bank Transfer (NEFT / RTGS / IMPS)", configurable: true },
] as const;

const REMINDER_CHANNELS = [
  { id: "EMAIL", label: "Email" },
  { id: "SMS", label: "SMS" },
  { id: "PARENT_APP", label: "Parent App" },
] as const;

const DEFAULT_REMINDER_RULES: FeeReminderRuleConfig[] = [
  {
    id: "PAYMENT",
    label: "Payment Reminder",
    triggerText: "Before fee due date (e.g., 3 days before)",
    channels: ["EMAIL", "SMS", "PARENT_APP"],
    isActive: true,
  },
  {
    id: "DUE_DATE",
    label: "Due Date Reminder",
    triggerText: "On fee due date",
    channels: ["EMAIL", "SMS", "PARENT_APP"],
    isActive: true,
  },
  {
    id: "OVERDUE",
    label: "Overdue Reminder",
    triggerText: "After due date (e.g., every 3 days)",
    channels: ["EMAIL", "SMS", "PARENT_APP"],
    isActive: true,
  },
  {
    id: "INSTALLMENT",
    label: "Installment Reminder",
    triggerText: "Before installment date (e.g., 2 days before)",
    channels: ["EMAIL", "SMS", "PARENT_APP"],
    isActive: false,
  },
];

const DEFAULT_REMINDER_TEMPLATES: Record<string, string> = {
  PAYMENT:
    "Dear {{parent_name}},\n\nThis is a reminder to pay the fee of ₹{{amount}} for {{student_name}} (Class: {{class_section}}) by {{due_date}}.\nPlease ignore if already paid.\n– {{school_name}}",
  DUE_DATE:
    "Dear {{parent_name}},\n\nFee payment of ₹{{amount}} for {{student_name}} ({{class_section}}) is due today ({{due_date}}).\n– {{school_name}}",
  OVERDUE:
    "Dear {{parent_name}},\n\nYour fee of ₹{{amount}} for {{student_name}} ({{class_section}}) is overdue since {{due_date}}. Please clear dues at the earliest.\n– {{school_name}}",
  INSTALLMENT:
    "Dear {{parent_name}},\n\nUpcoming installment of ₹{{amount}} for {{student_name}} is due on {{due_date}}.\n– {{school_name}}",
};

const ALLOWED_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const DEFAULT_LATE_FEE_RULES: FeeLateFeeRuleConfig[] = [
  {
    id: "LF_GENERAL",
    name: "General Late Fee",
    applicability: "All Fee Heads",
    chargeType: "PERCENTAGE",
    value: 2,
    graceDays: 5,
    isActive: true,
  },
  {
    id: "LF_TRANSPORT",
    name: "Transport Fee Late Fee",
    applicability: "Transport Fee",
    chargeType: "FLAT",
    value: 100,
    graceDays: 3,
    isActive: true,
  },
  {
    id: "LF_ACTIVITY",
    name: "Activity Fee Late Fee",
    applicability: "Activity Fees",
    chargeType: "PERCENTAGE",
    value: 5,
    graceDays: 7,
    isActive: true,
  },
];

const DEFAULT_ROLES: FeeRoleDefinition[] = [
  { id: "SUPER_ADMIN", name: "Super Admin", usersCount: 1, description: "Full system access", isCustom: false, isActive: true },
  { id: "ADMIN", name: "Admin", usersCount: 3, description: "Manage all fee operations", isCustom: false, isActive: true },
  { id: "ACCOUNTS", name: "Accounts", usersCount: 5, description: "Finance and reconciliation", isCustom: false, isActive: true },
  { id: "FEE_MANAGER", name: "Fee Manager", usersCount: 8, description: "Manage fees, dues and concessions", isCustom: true, isActive: true },
  { id: "CASHIER", name: "Cashier", usersCount: 6, description: "Collect payments and issue receipts", isCustom: true, isActive: true },
  { id: "CLASS_TEACHER", name: "Class Teacher", usersCount: 42, description: "View assigned fee and student dues", isCustom: false, isActive: true },
  { id: "PARENT", name: "Parent", usersCount: 1156, description: "View fee, receipts and payment history", isCustom: false, isActive: true },
];

const PERMISSION_GROUPS: Array<{
  group: string;
  items: Array<{ id: string; label: string }>;
}> = [
  {
    group: "Fee Management",
    items: [
      { id: "view_dashboard", label: "View Fee Dashboard" },
      { id: "manage_heads", label: "Manage Fee Heads & Categories" },
      { id: "manage_structures", label: "Create / Edit Fee Structure" },
      { id: "assign_fees", label: "Assign Fees to Students" },
      { id: "manage_activity", label: "Manage Activity Fees" },
    ],
  },
  {
    group: "Fee Collection & Receipts",
    items: [
      { id: "collect_fee", label: "Collect Fee / Record Payment" },
      { id: "print_receipt", label: "Generate / Print Receipt" },
      { id: "online_payments", label: "Receive Online Payments" },
    ],
  },
  {
    group: "Dues & Adjustments",
    items: [
      { id: "view_dues", label: "View Due & Outstanding" },
      { id: "waive_late_fee", label: "Waive / Adjust Late Fee" },
    ],
  },
  {
    group: "Concessions & Refunds",
    items: [
      { id: "manage_concessions", label: "Manage Concessions" },
      { id: "approve_refunds", label: "Approve Refunds" },
    ],
  },
  {
    group: "Reports",
    items: [{ id: "view_reports", label: "View & Export Fee Reports" }],
  },
  {
    group: "Settings (Fees & Payments)",
    items: [{ id: "manage_settings", label: "Manage Fee Settings" }],
  },
];

const DEFAULT_PERMISSION_MATRIX: Record<string, string[]> = {
  SUPER_ADMIN: PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.id)),
  ADMIN: PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.id)),
  ACCOUNTS: PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.id)).filter(
    (id) => id !== "manage_settings",
  ),
  FEE_MANAGER: [
    "view_dashboard",
    "manage_heads",
    "manage_structures",
    "assign_fees",
    "manage_activity",
    "collect_fee",
    "print_receipt",
    "view_dues",
    "manage_concessions",
    "view_reports",
  ],
  CASHIER: ["view_dashboard", "collect_fee", "print_receipt", "online_payments", "view_dues"],
  CLASS_TEACHER: ["view_dashboard", "view_dues", "view_reports"],
  PARENT: ["view_dashboard"],
};

const DEFAULT_CUSTOM_PERMISSIONS: FeeCustomPermission[] = [
  { id: "CP_CONCESSION", name: "Approve Concession", module: "Concessions", description: "Approve student fee concessions", isActive: true },
  { id: "CP_REFUND", name: "Approve Refund", module: "Refunds", description: "Approve and process fee refunds", isActive: true },
  { id: "CP_EDIT_RECEIPT", name: "Edit Paid Receipt", module: "Receipts", description: "Edit receipt details (with approval)", isActive: true },
];

const DEFAULT_INSTALLMENT_PLANS: FeeInstallmentPlanConfig[] = [
  {
    id: "PLAN_TERM",
    name: "Term-wise Plan",
    installmentsCount: 3,
    frequency: "Term-wise",
    applicableFor: "All Classes",
    isActive: true,
    schedule: [
      { id: "T1", name: "1st Installment", dueDate: "15 Apr 2025", percentage: 33.33, lateFeeRule: "General Late Fee (2%)", isActive: true },
      { id: "T2", name: "2nd Installment", dueDate: "15 Aug 2025", percentage: 33.33, lateFeeRule: "General Late Fee (2%)", isActive: true },
      { id: "T3", name: "3rd Installment", dueDate: "15 Dec 2025", percentage: 33.34, lateFeeRule: "General Late Fee (2%)", isActive: true },
    ],
  },
  {
    id: "PLAN_QUARTERLY",
    name: "Quarterly Plan",
    installmentsCount: 4,
    frequency: "Quarterly",
    applicableFor: "Classes I – X",
    isActive: true,
    schedule: [
      { id: "Q1", name: "Q1 Installment", dueDate: "15 Apr 2025", percentage: 25, lateFeeRule: "General Late Fee (2%)", isActive: true },
      { id: "Q2", name: "Q2 Installment", dueDate: "15 Jul 2025", percentage: 25, lateFeeRule: "General Late Fee (2%)", isActive: true },
      { id: "Q3", name: "Q3 Installment", dueDate: "15 Oct 2025", percentage: 25, lateFeeRule: "General Late Fee (2%)", isActive: true },
      { id: "Q4", name: "Q4 Installment", dueDate: "15 Jan 2026", percentage: 25, lateFeeRule: "General Late Fee (2%)", isActive: true },
    ],
  },
  {
    id: "PLAN_MONTHLY",
    name: "Monthly Plan",
    installmentsCount: 10,
    frequency: "Monthly",
    applicableFor: "Classes XI – XII",
    isActive: true,
    schedule: [
      { id: "M1", name: "Apr Installment", dueDate: "10 Apr 2025", percentage: 10, lateFeeRule: "General Late Fee (2%)", isActive: true },
    ],
  },
  {
    id: "PLAN_CUSTOM_PRIMARY",
    name: "Custom Plan – Primary",
    installmentsCount: 2,
    frequency: "Custom",
    applicableFor: "Classes I – V",
    isActive: false,
    schedule: [
      { id: "C1", name: "1st Half", dueDate: "15 Apr 2025", percentage: 50, lateFeeRule: "General Late Fee (2%)", isActive: true },
      { id: "C2", name: "2nd Half", dueDate: "15 Oct 2025", percentage: 50, lateFeeRule: "General Late Fee (2%)", isActive: true },
    ],
  },
];

function ToggleSwitch({
  id,
  checked,
  disabled,
  onChange,
  labelYes = "Yes",
  labelNo = "No",
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  labelYes?: string;
  labelNo?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 disabled:opacity-60"
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
          checked ? "bg-[#7A38E5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
            checked ? "translate-x-4" : "translate-x-1"
          }`}
        />
      </span>
      <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
        {checked ? labelYes : labelNo}
      </span>
    </button>
  );
}

export function FeeSettingsPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
}: FeeSettingsPanelProps) {
  const initial: FeeSettingsConfig = workspace.feeSettings ?? {
    receiptPrefix: "SNX/RC/",
    defaultDueDays: 15,
    allowPartialPayments: true,
    allowAdvancePayments: true,
    autoGenerateReceipts: true,
    lateFeeEnabled: true,
    lateFeeAmountPaise: 0,
  };

  const [subTab, setSubTab] = useState<SettingsSubTab>("general");

  // General Settings
  const [feeModuleEnabled, setFeeModuleEnabled] = useState(initial.feeModuleEnabled ?? true);
  const [defaultAcademicYear, setDefaultAcademicYear] = useState(
    initial.defaultAcademicYear ?? workspace.currentAcademicYear,
  );
  const [feeCalculationBasis, setFeeCalculationBasis] = useState<
    "CLASS_WISE" | "STUDENT_WISE" | "HYBRID"
  >(initial.feeCalculationBasis ?? "CLASS_WISE");
  const [allowPartialPayments, setAllowPartialPayments] = useState(initial.allowPartialPayments);
  const [allowAdvancePayments, setAllowAdvancePayments] = useState(initial.allowAdvancePayments);
  const [showOutstandingOnParentLogin, setShowOutstandingOnParentLogin] = useState(
    initial.showOutstandingOnParentLogin ?? true,
  );

  // Payment Methods & School UPI Receiver Configuration
  const initReceiver =
    workspace.paymentReceiverConfig ??
    initial.paymentReceiverConfig ?? {
      receiverType: "UPI_ID" as const,
      upiId: null,
      merchantPhone: null,
      upiHandle: "@ybl",
      payeeName: workspace.schoolName,
      settlementMode: "DIRECT_UPI_UTR" as const,
      pspProvider: "DIRECT_UPI" as const,
      isUpiActive: false,
    };
  const [receiverType, setReceiverType] = useState<FeePaymentReceiverType>(
    initReceiver.receiverType ?? "UPI_ID",
  );
  const [receiverUpiId, setReceiverUpiId] = useState<string>(initReceiver.upiId ?? "");
  const [receiverPhone, setReceiverPhone] = useState<string>(initReceiver.merchantPhone ?? "");
  const [receiverHandle, setReceiverHandle] = useState<string>(initReceiver.upiHandle ?? "@ybl");
  const [receiverPayeeName, setReceiverPayeeName] = useState<string>(
    initReceiver.payeeName || workspace.schoolName,
  );
  const [settlementMode, setSettlementMode] = useState<FeePaymentSettlementMode>(
    initReceiver.settlementMode ?? "DIRECT_UPI_UTR",
  );
  const [pspProvider, setPspProvider] = useState<FeePaymentPspProvider>(
    initReceiver.pspProvider ?? "DIRECT_UPI",
  );
  const [isUpiActive, setIsUpiActive] = useState<boolean>(Boolean(initReceiver.isUpiActive));
  const [upiExplicitlyDisabled, setUpiExplicitlyDisabled] = useState<boolean>(false);
  const [upiConfigError, setUpiConfigError] = useState<string | null>(null);

  const [enabledMethods, setEnabledMethods] = useState<string[]>(
    initial.enabledPaymentMethods ?? ["UPI", "CASH", "CHEQUE"],
  );
  const [methodConfigs, setMethodConfigs] = useState<FeePaymentMethodConfig[]>(() => {
    const base =
      initial.paymentMethodConfigs && initial.paymentMethodConfigs.length > 0
        ? initial.paymentMethodConfigs.filter((m) => m.id !== "CARD" && m.id !== "NETBANKING")
        : DEFAULT_PAYMENT_METHOD_CONFIGS;
    return base.length > 0 ? base : DEFAULT_PAYMENT_METHOD_CONFIGS;
  });
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    (initial.paymentMethodConfigs?.[0]?.id ?? DEFAULT_PAYMENT_METHOD_CONFIGS[0]!.id),
  );
  const [addMethodModalOpen, setAddMethodModalOpen] = useState(false);
  const [newMethodName, setNewMethodName] = useState("");
  const [newMethodType, setNewMethodType] = useState<"ONLINE" | "OFFLINE">("ONLINE");
  const [newMethodProvider, setNewMethodProvider] = useState("");
  const [configuringMethod, setConfiguringMethod] = useState<string | null>(null);

  // Receipt & Numbering
  const [receiptPrefix, setReceiptPrefix] = useState(initial.receiptPrefix || "SNX/RC/");
  const [startingNumber, setStartingNumber] = useState(
    String(initial.receiptStartingNumber ?? 1001),
  );
  const [numberFormat, setNumberFormat] = useState(
    initial.receiptNumberFormat ?? "SNX/RC/YYYY/#####",
  );
  const [numberLength, setNumberLength] = useState(initial.receiptNumberLength ?? 5);
  const [resetRule, setResetRule] = useState<"ACADEMIC_YEAR" | "FINANCIAL_YEAR" | "NEVER">(
    initial.receiptResetRule ?? "ACADEMIC_YEAR",
  );
  const [autoGenerateReceipts, setAutoGenerateReceipts] = useState(initial.autoGenerateReceipts);
  const [allowReceiptReprint, setAllowReceiptReprint] = useState(
    initial.allowReceiptReprint ?? true,
  );
  const [showQrOnReceipt, setShowQrOnReceipt] = useState(initial.showQrOnReceipt ?? true);
  const [includeSchoolSeal, setIncludeSchoolSeal] = useState(initial.includeSchoolSeal ?? true);
  const [receiptTemplateId, setReceiptTemplateId] = useState<
    "TEMPLATE_1" | "TEMPLATE_2" | "TEMPLATE_3"
  >(initial.receiptTemplateId ?? "TEMPLATE_1");
  const [editingSchoolDetails, setEditingSchoolDetails] = useState(false);
  const [schoolAddress, setSchoolAddress] = useState(
    initial.receiptSchoolAddress ?? "123, School Road, Kolkata – 700001",
  );
  const [schoolPhone, setSchoolPhone] = useState(initial.receiptSchoolPhone ?? "+91 98765 43210");
  const [schoolEmail, setSchoolEmail] = useState(initial.receiptSchoolEmail ?? "info@school.edu");
  const [schoolWebsite, setSchoolWebsite] = useState(
    initial.receiptSchoolWebsite ?? "www.demopublicschool.edu",
  );
  const [displayOutstandingOnReceipt, setDisplayOutstandingOnReceipt] = useState(
    initial.displayOutstandingOnReceipt ?? true,
  );
  const [displayConcessionOnReceipt, setDisplayConcessionOnReceipt] = useState(
    initial.displayConcessionOnReceipt ?? true,
  );
  const [displayPreviousDuesOnReceipt, setDisplayPreviousDuesOnReceipt] = useState(
    initial.displayPreviousDuesOnReceipt ?? false,
  );
  const [showPaymentReferenceOnReceipt, setShowPaymentReferenceOnReceipt] = useState(
    initial.showPaymentReferenceOnReceipt ?? true,
  );
  const [sendReceiptToParent, setSendReceiptToParent] = useState(
    initial.sendReceiptToParent ?? true,
  );

  // Reminders & Notifications
  const [paymentReminderEnabled, setPaymentReminderEnabled] = useState(
    initial.paymentReminderEnabled ?? true,
  );
  const [dueDateReminderEnabled, setDueDateReminderEnabled] = useState(
    initial.dueDateReminderEnabled ?? true,
  );
  const [overdueReminderEnabled, setOverdueReminderEnabled] = useState(
    initial.overdueReminderEnabled ?? true,
  );
  const [reminderChannels, setReminderChannels] = useState<string[]>(
    initial.reminderChannels ?? ["EMAIL", "SMS", "PARENT_APP"],
  );
  const [reminderSchedule, setReminderSchedule] = useState(
    initial.reminderSchedule ?? "3 days before due date",
  );
  const [reminderRules, setReminderRules] = useState<FeeReminderRuleConfig[]>(
    initial.reminderRules && initial.reminderRules.length > 0
      ? initial.reminderRules
      : DEFAULT_REMINDER_RULES,
  );
  const [reminderDefaultTime, setReminderDefaultTime] = useState(
    initial.reminderDefaultTime ?? "10:00 AM",
  );
  const [reminderRetryFrequency, setReminderRetryFrequency] = useState(
    initial.reminderRetryFrequency ?? "Every 3 Days",
  );
  const [reminderMaxRetries, setReminderMaxRetries] = useState(
    String(initial.reminderMaxRetries ?? 3),
  );
  const [reminderAllowedDays, setReminderAllowedDays] = useState<string[]>(
    initial.reminderAllowedDays ?? ["Mon", "Tue", "Wed", "Thu", "Fri"],
  );
  const [reminderTemplates, setReminderTemplates] = useState<Record<string, string>>(
    initial.reminderTemplates ?? DEFAULT_REMINDER_TEMPLATES,
  );
  const [activeTemplateKey, setActiveTemplateKey] = useState<string>("PAYMENT");

  // Late Fee
  const [lateFeeEnabled, setLateFeeEnabled] = useState(initial.lateFeeEnabled);
  const [lateFeeType, setLateFeeType] = useState<"PERCENTAGE" | "FLAT">(
    initial.lateFeeType ?? "PERCENTAGE",
  );
  const [lateFeeValue, setLateFeeValue] = useState(
    initial.lateFeeType === "FLAT"
      ? String(Math.round((initial.lateFeeAmountPaise ?? 0) / 100))
      : String(initial.lateFeePercent ?? 2),
  );
  const [lateFeeGraceDays, setLateFeeGraceDays] = useState(
    String(initial.lateFeeGraceDays ?? 3),
  );
  const [lateFeeApplyOn, setLateFeeApplyOn] = useState<
    "OUTSTANDING" | "TOTAL_DEMAND" | "TUITION_ONLY"
  >(initial.lateFeeApplyOn ?? "OUTSTANDING");
  const [lateFeeCompounding, setLateFeeCompounding] = useState<
    "NON_COMPOUNDING" | "DAILY" | "MONTHLY"
  >(initial.lateFeeCompounding ?? "NON_COMPOUNDING");
  const [lateFeeMaxRupees, setLateFeeMaxRupees] = useState(
    String(Math.round((initial.lateFeeMaxPaise ?? 200_000) / 100)),
  );
  const [lateFeeRules, setLateFeeRules] = useState<FeeLateFeeRuleConfig[]>(
    initial.lateFeeRules && initial.lateFeeRules.length > 0
      ? initial.lateFeeRules
      : DEFAULT_LATE_FEE_RULES,
  );
  const [lateFeeWaiverAllowed, setLateFeeWaiverAllowed] = useState(
    initial.lateFeeWaiverAllowed ?? true,
  );
  const [lateFeeWaiverRequiresApproval, setLateFeeWaiverRequiresApproval] = useState(
    initial.lateFeeWaiverRequiresApproval ?? true,
  );
  const [lateFeeWaiverLimitRupees, setLateFeeWaiverLimitRupees] = useState(
    String(Math.round((initial.lateFeeWaiverLimitPaise ?? 100_000) / 100)),
  );
  const [lateFeeWaiverApprovalRole, setLateFeeWaiverApprovalRole] = useState(
    initial.lateFeeWaiverApprovalRole ?? "Principal",
  );
  const [lateFeeAutoApply, setLateFeeAutoApply] = useState(initial.lateFeeAutoApply ?? true);
  const [lateFeeShowInLedger, setLateFeeShowInLedger] = useState(
    initial.lateFeeShowInLedger ?? true,
  );
  const [lateFeeAllowPartialWaiver, setLateFeeAllowPartialWaiver] = useState(
    initial.lateFeeAllowPartialWaiver ?? true,
  );
  const [lateFeeApplyToInstallments, setLateFeeApplyToInstallments] = useState(
    initial.lateFeeApplyToInstallments ?? true,
  );
  const [lateFeeApplyToActivities, setLateFeeApplyToActivities] = useState(
    initial.lateFeeApplyToActivities ?? true,
  );
  const [addLateRuleOpen, setAddLateRuleOpen] = useState(false);
  const [newLateRuleName, setNewLateRuleName] = useState("");
  const [newLateRuleApp, setNewLateRuleApp] = useState("All Fee Heads");
  const [newLateRuleType, setNewLateRuleType] = useState<"PERCENTAGE" | "FLAT">("PERCENTAGE");
  const [newLateRuleVal, setNewLateRuleVal] = useState("2");
  const [newLateRuleGrace, setNewLateRuleGrace] = useState("5");

  // Installments
  const [installmentsEnabled, setInstallmentsEnabled] = useState(
    initial.installmentsEnabled ?? true,
  );
  const [defaultInstallmentPlan, setDefaultInstallmentPlan] = useState<
    "QUARTERLY" | "MONTHLY" | "HALF_YEARLY"
  >(initial.defaultInstallmentPlan ?? "QUARTERLY");
  const [allowCustomInstallments, setAllowCustomInstallments] = useState(
    initial.allowCustomInstallments ?? true,
  );
  const [minInstallmentRupees, setMinInstallmentRupees] = useState(
    String(Math.round((initial.minInstallmentAmountPaise ?? 50_000) / 100)),
  );
  const [dueDateGeneration, setDueDateGeneration] = useState<"FROM_ASSIGNMENT" | "FIXED_DAY">(
    initial.dueDateGeneration ?? "FROM_ASSIGNMENT",
  );
  const [installmentCalculation, setInstallmentCalculation] = useState<"EQUAL" | "CUSTOM">(
    initial.installmentCalculation ?? "EQUAL",
  );
  const [installmentApplyLateFee, setInstallmentApplyLateFee] = useState(
    initial.installmentApplyLateFee ?? true,
  );
  const [installmentIncludeInDemand, setInstallmentIncludeInDemand] = useState(
    initial.installmentIncludeInDemand ?? true,
  );
  const [installmentShowBreakdown, setInstallmentShowBreakdown] = useState(
    initial.installmentShowBreakdown ?? true,
  );
  const [installmentAllowPartial, setInstallmentAllowPartial] = useState(
    initial.installmentAllowPartial ?? true,
  );
  const [installmentAutoUpdateOutstanding, setInstallmentAutoUpdateOutstanding] = useState(
    initial.installmentAutoUpdateOutstanding ?? true,
  );
  const [installmentSendReminders, setInstallmentSendReminders] = useState(
    initial.installmentSendReminders ?? true,
  );
  const [installmentIncludeInLedger, setInstallmentIncludeInLedger] = useState(
    initial.installmentIncludeInLedger ?? true,
  );
  const [installmentAllowReschedule, setInstallmentAllowReschedule] = useState(
    initial.installmentAllowReschedule ?? true,
  );
  const [installmentPlans, setInstallmentPlans] = useState<FeeInstallmentPlanConfig[]>(
    initial.installmentPlans && initial.installmentPlans.length > 0
      ? initial.installmentPlans
      : DEFAULT_INSTALLMENT_PLANS,
  );
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    initial.installmentPlans?.[0]?.id ?? DEFAULT_INSTALLMENT_PLANS[0]!.id,
  );
  const [assignScope, setAssignScope] = useState<"CLASS" | "SECTION" | "STUDENT">("CLASS");
  const [assignTarget, setAssignTarget] = useState(workspace.classes[0] ?? "Class I");
  const [assignPlanId, setAssignPlanId] = useState(
    initial.installmentPlans?.[0]?.id ?? DEFAULT_INSTALLMENT_PLANS[0]!.id,
  );
  const [addPlanOpen, setAddPlanOpen] = useState(false);
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanCount, setNewPlanCount] = useState("4");
  const [newPlanFreq, setNewPlanFreq] = useState("Quarterly");
  const [newPlanApp, setNewPlanApp] = useState("All Classes");

  // Permissions
  const [roleDefinitions, setRoleDefinitions] = useState<FeeRoleDefinition[]>(
    initial.roleDefinitions && initial.roleDefinitions.length > 0
      ? initial.roleDefinitions
      : DEFAULT_ROLES,
  );
  const [permissionMatrix, setPermissionMatrix] = useState<Record<string, string[]>>(
    initial.permissionMatrix ?? DEFAULT_PERMISSION_MATRIX,
  );
  const [customPermissions, setCustomPermissions] = useState<FeeCustomPermission[]>(
    initial.customPermissions && initial.customPermissions.length > 0
      ? initial.customPermissions
      : DEFAULT_CUSTOM_PERMISSIONS,
  );
  const [permGroupFilter, setPermGroupFilter] = useState("ALL");
  const [addRoleOpen, setAddRoleOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [addPermOpen, setAddPermOpen] = useState(false);
  const [newPermName, setNewPermName] = useState("");
  const [newPermModule, setNewPermModule] = useState("Concessions");
  const [newPermDesc, setNewPermDesc] = useState("");

  // Reports
  const [reportType, setReportType] = useState("Fee Collection Summary");
  const [reportClassFilter, setReportClassFilter] = useState("ALL");
  const [reportSectionFilter, setReportSectionFilter] = useState("ALL");
  const [reportHeadFilter, setReportHeadFilter] = useState("ALL");
  const [trendPeriod, setTrendPeriod] = useState<"Monthly" | "Quarterly">("Monthly");
  const [reportGenerated, setReportGenerated] = useState(false);

  const receiptPreview = useMemo(() => {
    const prefix = (receiptPrefix || "SNX/RC/").trim().replace(/\/+$/, "");
    const seq = String(Math.max(1, Number(startingNumber) || 1001)).padStart(numberLength, "0");
    return `${prefix}/2025/${seq}`;
  }, [receiptPrefix, startingNumber, numberLength]);

  function handleResetToDefaults() {
    setFeeModuleEnabled(true);
    setDefaultAcademicYear(workspace.currentAcademicYear);
    setFeeCalculationBasis("CLASS_WISE");
    setAllowPartialPayments(true);
    setAllowAdvancePayments(true);
    setShowOutstandingOnParentLogin(true);
    setEnabledMethods(["UPI", "CASH", "CHEQUE"]);
    setMethodConfigs(DEFAULT_PAYMENT_METHOD_CONFIGS);
    setSelectedMethodId(DEFAULT_PAYMENT_METHOD_CONFIGS[0]!.id);
    setReceiptPrefix("SNX/RC/");
    setStartingNumber("1001");
    setNumberFormat("SNX/RC/YYYY/#####");
    setNumberLength(5);
    setResetRule("ACADEMIC_YEAR");
    setAutoGenerateReceipts(true);
    setAllowReceiptReprint(true);
    setShowQrOnReceipt(true);
    setIncludeSchoolSeal(true);
    setReceiptTemplateId("TEMPLATE_1");
    setDisplayOutstandingOnReceipt(true);
    setDisplayConcessionOnReceipt(true);
    setDisplayPreviousDuesOnReceipt(false);
    setShowPaymentReferenceOnReceipt(true);
    setSendReceiptToParent(true);
    setPaymentReminderEnabled(true);
    setDueDateReminderEnabled(true);
    setOverdueReminderEnabled(true);
    setReminderChannels(["EMAIL", "SMS", "PARENT_APP"]);
    setReminderSchedule("3 days before due date");
    setReminderRules(DEFAULT_REMINDER_RULES);
    setReminderDefaultTime("10:00 AM");
    setReminderRetryFrequency("Every 3 Days");
    setReminderMaxRetries("3");
    setReminderAllowedDays(["Mon", "Tue", "Wed", "Thu", "Fri"]);
    setReminderTemplates(DEFAULT_REMINDER_TEMPLATES);
    setLateFeeEnabled(true);
    setLateFeeType("PERCENTAGE");
    setLateFeeValue("2");
    setLateFeeGraceDays("3");
    setLateFeeApplyOn("OUTSTANDING");
    setLateFeeCompounding("NON_COMPOUNDING");
    setLateFeeMaxRupees("2000");
    setLateFeeRules(DEFAULT_LATE_FEE_RULES);
    setLateFeeWaiverAllowed(true);
    setLateFeeWaiverRequiresApproval(true);
    setLateFeeWaiverLimitRupees("1000");
    setLateFeeWaiverApprovalRole("Principal");
    setLateFeeAutoApply(true);
    setLateFeeShowInLedger(true);
    setLateFeeAllowPartialWaiver(true);
    setLateFeeApplyToInstallments(true);
    setLateFeeApplyToActivities(true);
    setInstallmentsEnabled(true);
    setDefaultInstallmentPlan("QUARTERLY");
    setAllowCustomInstallments(true);
    setMinInstallmentRupees("500");
    setDueDateGeneration("FROM_ASSIGNMENT");
    setInstallmentCalculation("EQUAL");
    setInstallmentApplyLateFee(true);
    setInstallmentIncludeInDemand(true);
    setInstallmentShowBreakdown(true);
    setInstallmentAllowPartial(true);
    setInstallmentAutoUpdateOutstanding(true);
    setInstallmentSendReminders(true);
    setInstallmentIncludeInLedger(true);
    setInstallmentAllowReschedule(true);
    setInstallmentPlans(DEFAULT_INSTALLMENT_PLANS);
    setRoleDefinitions(DEFAULT_ROLES);
    setPermissionMatrix(DEFAULT_PERMISSION_MATRIX);
    setCustomPermissions(DEFAULT_CUSTOM_PERMISSIONS);
  }

  const effectiveReceiverVpaPreview = useMemo(() => {
    if (receiverType === "MOBILE_UPI") {
      const ph = normalizeIndianMobile(receiverPhone);
      const h = normalizeUpiHandle(receiverHandle || "@ybl");
      return ph && h ? `${ph}${h}` : null;
    }
    return normalizeUpiVpa(receiverUpiId);
  }, [receiverType, receiverPhone, receiverHandle, receiverUpiId]);

  function buildPaymentReceiverPayload() {
    setUpiConfigError(null);
    if (isUpiActive) {
      if (!effectiveReceiverVpaPreview) {
        const msg =
          receiverType === "MOBILE_UPI"
            ? "Enter a valid 10-digit Indian mobile number and UPI handle before activating UPI."
            : "Enter a valid School UPI ID (e.g. schoolname@okaxis) before activating UPI.";
        setUpiConfigError(msg);
        return null;
      }
      if (isPlaceholderUpiId(effectiveReceiverVpaPreview)) {
        setUpiConfigError(
          `Placeholder UPI ID "${effectiveReceiverVpaPreview}" cannot be enabled. Enter your real school UPI ID.`,
        );
        return null;
      }
    }
    return {
      receiverType,
      upiId: effectiveReceiverVpaPreview,
      merchantPhone: normalizeIndianMobile(receiverPhone),
      upiHandle: receiverType === "MOBILE_UPI" ? normalizeUpiHandle(receiverHandle || "@ybl") : null,
      payeeName: receiverPayeeName.trim() || workspace.schoolName,
      settlementMode,
      pspProvider,
      isUpiActive,
    };
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    const receiverPayload = buildPaymentReceiverPayload();
    if (!receiverPayload) {
      setSubTab("payment-methods");
      return;
    }
    const rawLate = Math.max(0, Number(lateFeeValue) || 0);
    const lateFeeAmountPaise = lateFeeType === "FLAT" ? Math.round(rawLate * 100) : 0;
    const lateFeePercent = lateFeeType === "PERCENTAGE" ? Math.min(100, rawLate) : 0;

    await onPostAction(
      {
        action: "UPDATE_FEE_SETTINGS",
        receiptPrefix: receiptPrefix.trim() || "SNX/RC/",
        defaultDueDays: initial.defaultDueDays || 15,
        allowPartialPayments,
        allowAdvancePayments,
        autoGenerateReceipts,
        lateFeeEnabled,
        lateFeeAmountPaise,
        feeModuleEnabled,
        defaultAcademicYear,
        feeCalculationBasis,
        showOutstandingOnParentLogin,
        enabledPaymentMethods: methodConfigs.filter((m) => m.isActive).map((m) => m.id),
        paymentMethodConfigs: methodConfigs,
        paymentReceiverConfig: receiverPayload,
        receiptStartingNumber: Math.max(1, Math.round(Number(startingNumber) || 1001)),
        receiptNumberFormat: numberFormat,
        receiptNumberLength: numberLength,
        receiptResetRule: resetRule,
        allowReceiptReprint,
        showQrOnReceipt,
        includeSchoolSeal,
        receiptTemplateId,
        receiptSchoolAddress: schoolAddress,
        receiptSchoolPhone: schoolPhone,
        receiptSchoolEmail: schoolEmail,
        receiptSchoolWebsite: schoolWebsite,
        displayOutstandingOnReceipt,
        displayConcessionOnReceipt,
        displayPreviousDuesOnReceipt,
        showPaymentReferenceOnReceipt,
        sendReceiptToParent,
        paymentReminderEnabled,
        dueDateReminderEnabled,
        overdueReminderEnabled,
        reminderChannels,
        reminderSchedule,
        reminderRules,
        reminderDefaultTime,
        reminderRetryFrequency,
        reminderMaxRetries: Math.max(0, Math.min(10, Math.round(Number(reminderMaxRetries) || 3))),
        reminderAllowedDays,
        reminderTemplates,
        lateFeeType,
        lateFeePercent,
        lateFeeGraceDays: Math.max(0, Math.round(Number(lateFeeGraceDays) || 0)),
        lateFeeApplyOn,
        lateFeeCompounding,
        lateFeeMaxPaise: Math.max(0, Math.round((Number(lateFeeMaxRupees) || 0) * 100)),
        lateFeeRules,
        lateFeeWaiverAllowed,
        lateFeeWaiverRequiresApproval,
        lateFeeWaiverLimitPaise: Math.max(0, Math.round((Number(lateFeeWaiverLimitRupees) || 0) * 100)),
        lateFeeWaiverApprovalRole,
        lateFeeAutoApply,
        lateFeeShowInLedger,
        lateFeeAllowPartialWaiver,
        lateFeeApplyToInstallments,
        lateFeeApplyToActivities,
        installmentsEnabled,
        defaultInstallmentPlan,
        allowCustomInstallments,
        minInstallmentAmountPaise: Math.max(0, Math.round((Number(minInstallmentRupees) || 0) * 100)),
        dueDateGeneration,
        installmentCalculation,
        installmentApplyLateFee,
        installmentIncludeInDemand,
        installmentShowBreakdown,
        installmentAllowPartial,
        installmentAutoUpdateOutstanding,
        installmentSendReminders,
        installmentIncludeInLedger,
        installmentAllowReschedule,
        installmentPlans,
        roleDefinitions,
        permissionMatrix,
        customPermissions,
      },
      "Fees & Payments settings saved.",
    );
  }

  const showCard = (cardId: SettingsSubTab) => subTab === "general" || subTab === cardId;

  return (
    <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4">
      {/* 7 Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Fee Settings sections"
        className="flex flex-wrap items-center gap-1.5 rounded-[14px] border border-[#E2E8F0] bg-white p-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        {[
          { id: "general" as const, label: "General", icon: Settings },
          { id: "payment-methods" as const, label: "Payment Methods", icon: CreditCard },
          { id: "receipts" as const, label: "Receipt & Numbering", icon: FileText },
          { id: "reminders" as const, label: "Reminders & Notifications", icon: Bell },
          { id: "late-fee" as const, label: "Late Fee", icon: Percent },
          { id: "installments" as const, label: "Installments", icon: Layers },
          { id: "permissions" as const, label: "Permissions", icon: Lock },
          { id: "reports" as const, label: "Reports", icon: BarChart3 },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-bold transition ${
                active
                  ? "bg-[#7A38E5] text-white shadow-2xs"
                  : "text-[#475569] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {subTab === "installments" ? (
        <div className="space-y-4">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[18px] border border-[#DCE0F4] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{installmentPlans.length}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Installment Plans</p>
            </div>
            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {installmentPlans.filter((p) => p.isActive).length}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Active Plans</p>
            </div>
            <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{workspace.students.length}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Assigned Students</p>
            </div>
            <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {(installmentPlans.find((p) => p.id === selectedPlanId) ?? installmentPlans[0])?.schedule[0]?.dueDate ?? "15 Apr 2025"}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300">Next Due</p>
            </div>
            <div className="rounded-[18px] border border-[#E9D5FF] bg-purple-50/40 p-3.5 shadow-xs dark:border-purple-900/60 dark:bg-[#0F172A]">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(workspace.totals.collectedPaise)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-300">Collected (Installments)</p>
            </div>
          </div>

          {/* Main 2-Column Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Column: Installment Configuration + Installment Assignment */}
            <div className="space-y-4 lg:col-span-5">
              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    <Settings className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Installment Configuration</h2>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Set default installment rules and behavior.</p>
                  </div>
                </div>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-tab-en" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Enable Installments *</label>
                    <ToggleSwitch id="inst-tab-en" checked={installmentsEnabled} disabled={!canWrite} onChange={setInstallmentsEnabled} labelYes="Enabled" labelNo="Disabled" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="inst-tab-plan" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Default Installment Plan *</label>
                    <select id="inst-tab-plan" disabled={!canWrite} value={defaultInstallmentPlan} onChange={(e) => setDefaultInstallmentPlan(e.target.value as "QUARTERLY" | "MONTHLY" | "HALF_YEARLY")} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <option value="QUARTERLY">Quarterly (4 Installments)</option>
                      <option value="MONTHLY">Monthly (12 Installments)</option>
                      <option value="HALF_YEARLY">Half-Yearly (2 Installments)</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="inst-tab-calc" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Installment Calculation *</label>
                    <select id="inst-tab-calc" disabled={!canWrite} value={installmentCalculation} onChange={(e) => setInstallmentCalculation(e.target.value as "EQUAL" | "CUSTOM")} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <option value="EQUAL">Equal Amount</option>
                      <option value="CUSTOM">Custom Percentage</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-tab-cust" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Allow Custom Plan</label>
                    <ToggleSwitch id="inst-tab-cust" checked={allowCustomInstallments} disabled={!canWrite} onChange={setAllowCustomInstallments} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="inst-tab-min" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Minimum Installment Amount (₹) *</label>
                    <input id="inst-tab-min" type="number" min={0} disabled={!canWrite} value={minInstallmentRupees} onChange={(e) => setMinInstallmentRupees(e.target.value)} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="inst-tab-due" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Due Date Based On *</label>
                    <select id="inst-tab-due" disabled={!canWrite} value={dueDateGeneration} onChange={(e) => setDueDateGeneration(e.target.value as "FROM_ASSIGNMENT" | "FIXED_DAY")} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <option value="FROM_ASSIGNMENT">Academic Calendar</option>
                      <option value="FIXED_DAY">Fixed Day of Month</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-tab-lf" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Apply Late Fee on Installment</label>
                    <ToggleSwitch id="inst-tab-lf" checked={installmentApplyLateFee} disabled={!canWrite} onChange={setInstallmentApplyLateFee} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-tab-dem" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Include in Fee Demand</label>
                    <ToggleSwitch id="inst-tab-dem" checked={installmentIncludeInDemand} disabled={!canWrite} onChange={setInstallmentIncludeInDemand} />
                  </div>
                </div>
              </section>

              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Installment Assignment</h2>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Assign installment plans to classes, sections or individual students.</p>
                <div className="mt-3 space-y-3 text-xs">
                  <div className="flex items-center gap-4">
                    <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Assign To</span>
                    {(["CLASS", "SECTION", "STUDENT"] as const).map((sc) => (
                      <label key={sc} className="inline-flex items-center gap-1 font-semibold">
                        <input type="radio" name="inst-assign-scope" disabled={!canWrite} checked={assignScope === sc} onChange={() => setAssignScope(sc)} className="accent-[#7A38E5]" />
                        {sc === "CLASS" ? "Class" : sc === "SECTION" ? "Section" : "Student"}
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="inst-assign-target" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Target *</label>
                    <input id="inst-assign-target" disabled={!canWrite} value={assignTarget} onChange={(e) => setAssignTarget(e.target.value)} className="w-48 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="inst-assign-plan" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Installment Plan *</label>
                    <select id="inst-assign-plan" disabled={!canWrite} value={assignPlanId} onChange={(e) => setAssignPlanId(e.target.value)} className="w-48 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      {installmentPlans.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  {canWrite && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setInstallmentPlans((prev) =>
                            prev.map((p) =>
                              p.id === assignPlanId
                                ? { ...p, applicableFor: assignTarget || p.applicableFor, assignedClassOrStudent: assignTarget }
                                : p,
                            ),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-[#DCE0F4] px-3 py-1.5 text-xs font-bold text-[#7A38E5] dark:border-[#334155] dark:text-[#C4B5FD]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Assign Plan
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Right Column: Installment Plans + Schedule + Additional Options */}
            <div className="space-y-4 lg:col-span-7">
              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                      Installment Plans
                    </h2>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Create and manage installment plans for fee collection.</p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => setAddPlanOpen(true)}
                      className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#5E28C6] px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Installment Plan
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-2 pr-2">#</th>
                        <th className="py-2 pr-3">Plan Name</th>
                        <th className="py-2 pr-3 text-center">No. of Installments</th>
                        <th className="py-2 pr-3">Frequency</th>
                        <th className="py-2 pr-3">Applicable To</th>
                        <th className="py-2 pr-3">Status</th>
                        {canWrite && <th className="py-2 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {installmentPlans.map((plan, idx) => (
                        <tr key={plan.id} className={plan.id === selectedPlanId ? "bg-[#F8F6FF] dark:bg-[#131730]" : ""}>
                          <td className="py-2.5 pr-2 text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                          <td className="py-2.5 pr-3">
                            <button type="button" onClick={() => setSelectedPlanId(plan.id)} className="font-bold text-[#0F172A] hover:text-[#7A38E5] dark:text-[#F8FAFC] dark:hover:text-[#C4B5FD]">
                              {plan.name}
                            </button>
                          </td>
                          <td className="py-2.5 pr-3 text-center font-semibold">{plan.installmentsCount}</td>
                          <td className="py-2.5 pr-3">{plan.frequency}</td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{plan.applicableFor}</td>
                          <td className="py-2.5 pr-3">
                            <ToggleSwitch
                              id={`ip-st-${plan.id}`}
                              checked={plan.isActive}
                              disabled={!canWrite}
                              labelYes="Active"
                              labelNo="Inactive"
                              onChange={(next) =>
                                setInstallmentPlans((prev) =>
                                  prev.map((p) => (p.id === plan.id ? { ...p, isActive: next } : p)),
                                )
                              }
                            />
                          </td>
                          {canWrite && (
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                disabled={installmentPlans.length <= 1}
                                onClick={() => setInstallmentPlans((prev) => prev.filter((p) => p.id !== plan.id))}
                                aria-label={`Delete ${plan.name}`}
                                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {(() => {
                const activePlan = installmentPlans.find((p) => p.id === selectedPlanId) ?? installmentPlans[0];
                if (!activePlan) return null;
                return (
                  <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Installment Schedule – {activePlan.name}
                        </h3>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Define installment details, due dates and amounts.</p>
                      </div>
                      <select
                        aria-label="Select installment schedule plan"
                        value={activePlan.id}
                        onChange={(e) => setSelectedPlanId(e.target.value)}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                      >
                        {installmentPlans.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                            <th className="py-2 pr-2">#</th>
                            <th className="py-2 pr-3">Installment Name</th>
                            <th className="py-2 pr-3">Due Date</th>
                            <th className="py-2 pr-3">Amount / %</th>
                            <th className="py-2 pr-3">Late Fee Rule</th>
                            <th className="py-2 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                          {activePlan.schedule.map((item, idx) => (
                            <tr key={item.id}>
                              <td className="py-2 pr-2 text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                              <td className="py-2 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{item.name}</td>
                              <td className="py-2 pr-3">{item.dueDate}</td>
                              <td className="py-2 pr-3 font-semibold">{item.percentage}%</td>
                              <td className="py-2 pr-3 text-[#475569] dark:text-[#94A3B8]">{item.lateFeeRule}</td>
                              <td className="py-2 text-right">
                                <ToggleSwitch
                                  id={`sch-st-${item.id}`}
                                  checked={item.isActive}
                                  disabled={!canWrite}
                                  labelYes="Active"
                                  labelNo="Inactive"
                                  onChange={(next) =>
                                    setInstallmentPlans((prev) =>
                                      prev.map((p) =>
                                        p.id === activePlan.id
                                          ? {
                                              ...p,
                                              schedule: p.schedule.map((s) =>
                                                s.id === item.id ? { ...s, isActive: next } : s,
                                              ),
                                            }
                                          : p,
                                      ),
                                    )
                                  }
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })()}

              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <h3 className="mb-3 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Additional Options</h3>
                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-opt-brk" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Show Installment Breakdown in Fee Demand</label>
                    <ToggleSwitch id="inst-opt-brk" checked={installmentShowBreakdown} disabled={!canWrite} onChange={setInstallmentShowBreakdown} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-opt-rem" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Send Installment Due Reminders</label>
                    <ToggleSwitch id="inst-opt-rem" checked={installmentSendReminders} disabled={!canWrite} onChange={setInstallmentSendReminders} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-opt-part" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Allow Partial Installment Payment</label>
                    <ToggleSwitch id="inst-opt-part" checked={installmentAllowPartial} disabled={!canWrite} onChange={setInstallmentAllowPartial} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-opt-led" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Include in Student Fee Ledger</label>
                    <ToggleSwitch id="inst-opt-led" checked={installmentIncludeInLedger} disabled={!canWrite} onChange={setInstallmentIncludeInLedger} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-opt-out" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Auto-Update Outstanding After Payment</label>
                    <ToggleSwitch id="inst-opt-out" checked={installmentAutoUpdateOutstanding} disabled={!canWrite} onChange={setInstallmentAutoUpdateOutstanding} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="inst-opt-res" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Allow Installment Reschedule (with approval)</label>
                    <ToggleSwitch id="inst-opt-res" checked={installmentAllowReschedule} disabled={!canWrite} onChange={setInstallmentAllowReschedule} />
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Notes */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Info className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              Notes
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <li>Installment plans can be assigned by class, section or individual student.</li>
              <li>Changes to an active plan will affect only future installments.</li>
              <li>Each installment creates a separate due entry in the student fee ledger.</li>
            </ul>
          </section>
        </div>
      ) : subTab === "late-fee" ? (
        <div className="space-y-4">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[18px] border border-[#DCE0F4] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Late Fee Rules</p>
              <p className="mt-1 text-[11px] font-semibold text-[#7A38E5] dark:text-[#C4B5FD]">
                {lateFeeRules.filter((r) => r.isActive).length} Active Rules
              </p>
            </div>
            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Grace Period</p>
              <p className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {lateFeeGraceDays} Days (Default)
              </p>
            </div>
            <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Charge Type</p>
              <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {lateFeeType === "PERCENTAGE" ? "Percentage (%)" : "Flat Amount (₹)"}
              </p>
            </div>
            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Auto Application</p>
              <p className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {lateFeeAutoApply ? "Enabled" : "Disabled"}
              </p>
            </div>
            <div className="rounded-[18px] border border-[#E9D5FF] bg-purple-50/40 p-3.5 shadow-xs dark:border-purple-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">₹ 0</p>
              <p className="mt-1 text-[11px] font-semibold text-purple-700 dark:text-purple-300">Late Fee Collected (YTD)</p>
            </div>
          </div>

          {/* Top 2-Column Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Late Fee Configuration */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-5">
              <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Late Fee Configuration</h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Set default late fee policy for overdue fee payments.</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="lf-tab-en" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Enable Late Fee *</label>
                  <ToggleSwitch id="lf-tab-en" checked={lateFeeEnabled} disabled={!canWrite} onChange={setLateFeeEnabled} labelYes="Enabled" labelNo="Disabled" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lf-tab-type" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Charge Type *</label>
                  <select id="lf-tab-type" disabled={!canWrite} value={lateFeeType} onChange={(e) => setLateFeeType(e.target.value as "PERCENTAGE" | "FLAT")} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FLAT">Flat Amount (₹)</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lf-tab-val" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Late Fee Value *</label>
                  <input id="lf-tab-val" type="number" min={0} step="0.5" disabled={!canWrite} value={lateFeeValue} onChange={(e) => setLateFeeValue(e.target.value)} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lf-tab-grace" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Grace Period (Days) *</label>
                  <input id="lf-tab-grace" type="number" min={0} max={90} disabled={!canWrite} value={lateFeeGraceDays} onChange={(e) => setLateFeeGraceDays(e.target.value)} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lf-tab-method" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Application Method *</label>
                  <select id="lf-tab-method" disabled={!canWrite} value={lateFeeApplyOn} onChange={(e) => setLateFeeApplyOn(e.target.value as "OUTSTANDING" | "TOTAL_DEMAND" | "TUITION_ONLY")} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="OUTSTANDING">On Outstanding Amount</option>
                    <option value="TOTAL_DEMAND">Total Demand</option>
                    <option value="TUITION_ONLY">Tuition Fee Only</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lf-tab-comp" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Compounding *</label>
                  <select id="lf-tab-comp" disabled={!canWrite} value={lateFeeCompounding} onChange={(e) => setLateFeeCompounding(e.target.value as "NON_COMPOUNDING" | "DAILY" | "MONTHLY")} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="NON_COMPOUNDING">Non-Compounding</option>
                    <option value="DAILY">Daily</option>
                    <option value="MONTHLY">Monthly</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lf-tab-max" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Maximum Late Fee (₹)</label>
                  <input id="lf-tab-max" type="number" min={0} disabled={!canWrite} value={lateFeeMaxRupees} onChange={(e) => setLateFeeMaxRupees(e.target.value)} className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
              </div>
            </section>

            {/* Right: Late Fee Rules Table */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                    Late Fee Rules
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Create and manage multiple late fee rules for different fee heads, classes or categories.</p>
                </div>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => setAddLateRuleOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#5E28C6] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Late Fee Rule
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-3">Rule Name</th>
                      <th className="py-2 pr-3">Applicability</th>
                      <th className="py-2 pr-3">Charge Type</th>
                      <th className="py-2 pr-3">Value</th>
                      <th className="py-2 pr-3">Grace Period</th>
                      <th className="py-2 pr-3">Status</th>
                      {canWrite && <th className="py-2 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {lateFeeRules.map((rule, idx) => (
                      <tr key={rule.id}>
                        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{rule.name}</td>
                        <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{rule.applicability}</td>
                        <td className="py-2.5 pr-3">{rule.chargeType === "PERCENTAGE" ? "Percentage" : "Fixed Amount"}</td>
                        <td className="py-2.5 pr-3 font-bold">{rule.chargeType === "PERCENTAGE" ? `${rule.value.toFixed(2)}%` : `₹ ${rule.value}`}</td>
                        <td className="py-2.5 pr-3">{rule.graceDays} Days</td>
                        <td className="py-2.5 pr-3">
                          <ToggleSwitch
                            id={`lf-rule-${rule.id}`}
                            checked={rule.isActive}
                            disabled={!canWrite}
                            labelYes="Active"
                            labelNo="Inactive"
                            onChange={(next) =>
                              setLateFeeRules((prev) =>
                                prev.map((r) => (r.id === rule.id ? { ...r, isActive: next } : r)),
                              )
                            }
                          />
                        </td>
                        {canWrite && (
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              disabled={lateFeeRules.length <= 1}
                              onClick={() => setLateFeeRules((prev) => prev.filter((r) => r.id !== rule.id))}
                              aria-label={`Delete ${rule.name}`}
                              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 rounded-xl border border-[#DCE0F4] bg-[#F8F6FF] p-3 text-[11px] dark:border-[#312E81] dark:bg-[#131730]">
                <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Rule Application Order</p>
                <p className="mt-0.5 text-[#475569] dark:text-[#94A3B8]">
                  If multiple rules are applicable, the most specific rule (e.g., fee head or class) will be applied first, otherwise the general rule will be used.
                </p>
              </div>
            </section>
          </div>

          {/* Bottom 2-Column Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Waiver / Exemption Rules */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-5">
              <div className="mb-3 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Waiver / Exemption Rules</h2>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Configure cases where late fee can be waived or exempted.</p>
              </div>
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="lf-waive-allow" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Allow Late Fee Waiver</label>
                  <ToggleSwitch id="lf-waive-allow" checked={lateFeeWaiverAllowed} disabled={!canWrite} onChange={setLateFeeWaiverAllowed} />
                </div>
                <div className="flex items-center justify-between">
                  <label htmlFor="lf-waive-appr" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Require Approval for Waiver</label>
                  <ToggleSwitch id="lf-waive-appr" checked={lateFeeWaiverRequiresApproval} disabled={!canWrite} onChange={setLateFeeWaiverRequiresApproval} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lf-waive-lim" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Waiver Limit (Per Student ₹)</label>
                  <input id="lf-waive-lim" type="number" min={0} disabled={!canWrite} value={lateFeeWaiverLimitRupees} onChange={(e) => setLateFeeWaiverLimitRupees(e.target.value)} className="w-36 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="lf-waive-role" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Approval Role</label>
                  <select id="lf-waive-role" disabled={!canWrite} value={lateFeeWaiverApprovalRole} onChange={(e) => setLateFeeWaiverApprovalRole(e.target.value)} className="w-36 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="Principal">Principal</option>
                    <option value="School Admin">School Admin</option>
                    <option value="Accountant">Accountant</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Right: Additional Options */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-7">
              <div className="mb-3 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Additional Options</h2>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Other late fee related settings.</p>
              </div>
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="lf-opt-auto" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Auto-apply Late Fee</label>
                  <ToggleSwitch id="lf-opt-auto" checked={lateFeeAutoApply} disabled={!canWrite} onChange={setLateFeeAutoApply} />
                </div>
                <div className="flex items-center justify-between">
                  <label htmlFor="lf-opt-ledger" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Show Late Fee in Student Ledger</label>
                  <ToggleSwitch id="lf-opt-ledger" checked={lateFeeShowInLedger} disabled={!canWrite} onChange={setLateFeeShowInLedger} />
                </div>
                <div className="flex items-center justify-between">
                  <label htmlFor="lf-opt-part" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Allow Partial Waiver</label>
                  <ToggleSwitch id="lf-opt-part" checked={lateFeeAllowPartialWaiver} disabled={!canWrite} onChange={setLateFeeAllowPartialWaiver} />
                </div>
                <div className="flex items-center justify-between">
                  <label htmlFor="lf-opt-inst" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Apply to Installment Payments</label>
                  <ToggleSwitch id="lf-opt-inst" checked={lateFeeApplyToInstallments} disabled={!canWrite} onChange={setLateFeeApplyToInstallments} />
                </div>
                <div className="flex items-center justify-between">
                  <label htmlFor="lf-opt-act" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Apply to Activity Fees</label>
                  <ToggleSwitch id="lf-opt-act" checked={lateFeeApplyToActivities} disabled={!canWrite} onChange={setLateFeeApplyToActivities} />
                </div>
              </div>
            </section>
          </div>

          {/* Notes */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Info className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              Notes
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <li>Late fee is calculated automatically after the due date and added to the student&apos;s outstanding balance.</li>
              <li>Grace period extends the due date without any additional charge.</li>
              <li>Waivers and exemptions are recorded with approval details for audit and reporting.</li>
            </ul>
          </section>
        </div>
      ) : subTab === "reminders" ? (
        <div className="space-y-4">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[18px] border border-[#DCE0F4] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Bell className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{reminderRules.length}</p>
                  <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Reminder Types</p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Email</p>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {reminderChannels.includes("EMAIL") ? "Enabled" : "Disabled"}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">SMS</p>
                  <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                    {reminderChannels.includes("SMS") ? "Enabled" : "Disabled"}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Parent App</p>
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    {reminderChannels.includes("PARENT_APP") ? "Enabled" : "Disabled"}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#E9D5FF] bg-purple-50/40 p-3.5 shadow-xs dark:border-purple-900/60 dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300">
                  <Calendar className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {reminderRules.filter((r) => r.isActive).length}
                  </p>
                  <p className="text-[11px] font-semibold text-purple-700 dark:text-purple-300">Active Schedules</p>
                </div>
              </div>
            </div>
          </div>

          {/* Top 2-Column Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Reminder Configuration Table */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
              <div className="mb-3 flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Bell className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Reminder Configuration</h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Set up automated fee reminders and notifications for students and parents.</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-3">Reminder Type</th>
                      <th className="py-2 pr-3">Trigger / When to Send</th>
                      <th className="py-2 pr-3">Channels</th>
                      <th className="py-2 pr-3">Status</th>
                      {canWrite && <th className="py-2 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {reminderRules.map((rule, idx) => (
                      <tr key={rule.id}>
                        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{rule.label}</td>
                        <td className="py-2.5 pr-3 text-[11px] text-[#475569] dark:text-[#94A3B8]">{rule.triggerText}</td>
                        <td className="py-2.5 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {rule.channels.map((ch) => (
                              <span key={ch} className="rounded-md bg-[#F3EEFF] px-1.5 py-0.5 text-[10px] font-bold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                                {ch === "PARENT_APP" ? "App" : ch}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <ToggleSwitch
                            id={`rem-rule-${rule.id}`}
                            checked={rule.isActive}
                            disabled={!canWrite}
                            labelYes="Enabled"
                            labelNo="Disabled"
                            onChange={(next) =>
                              setReminderRules((prev) =>
                                prev.map((r) => (r.id === rule.id ? { ...r, isActive: next } : r)),
                              )
                            }
                          />
                        </td>
                        {canWrite && (
                          <td className="py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setActiveTemplateKey(rule.id)}
                                aria-label={`Edit ${rule.label}`}
                                className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={reminderRules.length <= 1}
                                onClick={() =>
                                  setReminderRules((prev) => prev.filter((r) => r.id !== rule.id))
                                }
                                aria-label={`Delete ${rule.label}`}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Right: Notification Channels */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4">
              <div className="mb-3 flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Send className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Notification Channels</h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Configure and manage notification channels.</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                {[
                  { id: "EMAIL", label: "Email", desc: "Send fee reminders and receipts via email." },
                  { id: "SMS", label: "SMS", desc: "Send short reminders and alerts via SMS." },
                  { id: "PARENT_APP", label: "Parent App", desc: "Send in-app notifications to parents." },
                ].map((ch) => {
                  const enabled = reminderChannels.includes(ch.id);
                  return (
                    <div key={ch.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#F1F5F9] p-3 dark:border-[#1E293B]">
                      <div>
                        <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{ch.label}</p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{ch.desc}</p>
                      </div>
                      <ToggleSwitch
                        id={`nc-tog-${ch.id}`}
                        checked={enabled}
                        disabled={!canWrite}
                        labelYes="Enabled"
                        labelNo="Disabled"
                        onChange={(next) =>
                          setReminderChannels((prev) =>
                            next ? Array.from(new Set([...prev, ch.id])) : prev.filter((x) => x !== ch.id),
                          )
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Bottom 2-Column Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Reminder Schedule */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4">
              <div className="mb-3 flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Reminder Schedule</h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Set default schedule and frequency for automated reminders.</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rem-time" className="mb-1 block font-semibold text-[#334155] dark:text-[#CBD5E1]">Default Reminder Time *</label>
                    <select id="rem-time" disabled={!canWrite} value={reminderDefaultTime} onChange={(e) => setReminderDefaultTime(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <option value="09:00 AM">09:00 AM</option>
                      <option value="10:00 AM">10:00 AM</option>
                      <option value="04:00 PM">04:00 PM</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="rem-freq" className="mb-1 block font-semibold text-[#334155] dark:text-[#CBD5E1]">Retry Frequency *</label>
                    <select id="rem-freq" disabled={!canWrite} value={reminderRetryFrequency} onChange={(e) => setReminderRetryFrequency(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <option value="Every 3 Days">Every 3 Days</option>
                      <option value="Daily">Daily</option>
                      <option value="Every 5 Days">Every 5 Days</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="rem-retries" className="mb-1 block font-semibold text-[#334155] dark:text-[#CBD5E1]">Maximum Retries *</label>
                  <select id="rem-retries" disabled={!canWrite} value={reminderMaxRetries} onChange={(e) => setReminderMaxRetries(e.target.value)} className="w-32 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="1">1</option>
                    <option value="2">2</option>
                    <option value="3">3</option>
                    <option value="5">5</option>
                  </select>
                </div>

                <div>
                  <p className="mb-1.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">Allowed Days</p>
                  <div className="flex flex-wrap gap-2">
                    {ALLOWED_DAYS.map((day) => (
                      <label key={day} className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={reminderAllowedDays.includes(day)}
                          onChange={(e) =>
                            setReminderAllowedDays((prev) =>
                              e.target.checked ? [...prev, day] : prev.filter((d) => d !== day),
                            )
                          }
                          className="h-3.5 w-3.5 accent-[#7A38E5]"
                        />
                        {day}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Right: Message Template */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
              <div className="mb-3 flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Message Template</h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Customize the message templates for reminders.</p>
                </div>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                {[
                  { id: "PAYMENT", label: "Payment Reminder" },
                  { id: "DUE_DATE", label: "Due Date" },
                  { id: "OVERDUE", label: "Overdue" },
                  { id: "INSTALLMENT", label: "Installment" },
                ].map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setActiveTemplateKey(tpl.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      activeTemplateKey === tpl.id
                        ? "bg-[#7A38E5] text-white"
                        : "border border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                <div className="md:col-span-8">
                  <textarea
                    rows={6}
                    aria-label="Reminder message template"
                    disabled={!canWrite}
                    value={reminderTemplates[activeTemplateKey] ?? ""}
                    onChange={(e) =>
                      setReminderTemplates((prev) => ({
                        ...prev,
                        [activeTemplateKey]: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs font-medium text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] dark:border-[#1E293B] dark:bg-[#0B1222] md:col-span-4">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{"{ }"} Variables</p>
                  <ul className="mt-2 space-y-1 font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                    <li>{"{{parent_name}}"} – Parent&apos;s name</li>
                    <li>{"{{student_name}}"} – Student&apos;s name</li>
                    <li>{"{{class_section}}"} – Class &amp; section</li>
                    <li>{"{{amount}}"} – Fee amount</li>
                    <li>{"{{due_date}}"} – Fee due date</li>
                    <li>{"{{school_name}}"} – School name</li>
                  </ul>
                </div>
              </div>
            </section>
          </div>

          {/* Notes */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Info className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              Notes
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <li>Reminders are sent automatically based on the configured schedule and active fee dues.</li>
              <li>You can customize message templates for each reminder type.</li>
              <li>Ensure email and SMS providers are configured for successful delivery.</li>
            </ul>
          </section>
        </div>
      ) : subTab === "receipts" ? (
        <div className="space-y-4">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[18px] border border-[#DCE0F4] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <p className="truncate font-mono text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{receiptPreview}</p>
              <p className="mt-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Next Receipt Number</p>
            </div>
            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{receiptPrefix}</p>
              <p className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Current Prefix</p>
            </div>
            <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{startingNumber} – 9999</p>
              <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Number Range</p>
            </div>
            <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{defaultAcademicYear}</p>
              <p className="mt-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300">Academic Year</p>
            </div>
            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                {autoGenerateReceipts ? "Enabled" : "Disabled"}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Auto Numbering</p>
            </div>
          </div>

          {/* 3-Column Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Receipt Configuration */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4">
              <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Receipt Configuration</h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Configure receipt format, school details and receipt options.</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rc-tab-prefix" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Receipt Prefix *</label>
                  <input id="rc-tab-prefix" disabled={!canWrite} value={receiptPrefix} onChange={(e) => setReceiptPrefix(e.target.value.toUpperCase())} className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rc-tab-fmt" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Number Format *</label>
                  <select id="rc-tab-fmt" disabled={!canWrite} value={numberFormat} onChange={(e) => setNumberFormat(e.target.value)} className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="SNX/RC/YYYY/#####">SNX/RC/YYYY/#####</option>
                    <option value="PREFIX-YYYY-####">PREFIX-YYYY-####</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rc-tab-start" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Starting Number *</label>
                  <input id="rc-tab-start" type="number" min={1} disabled={!canWrite} value={startingNumber} onChange={(e) => setStartingNumber(e.target.value)} className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rc-tab-len" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Number Length *</label>
                  <select id="rc-tab-len" disabled={!canWrite} value={numberLength} onChange={(e) => setNumberLength(Number(e.target.value))} className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value={4}>4 Digits (0001)</option>
                    <option value={5}>5 Digits (00001)</option>
                    <option value={6}>6 Digits (000001)</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rc-tab-reset" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Reset Number</label>
                  <select id="rc-tab-reset" disabled={!canWrite} value={resetRule} onChange={(e) => setResetRule(e.target.value as "ACADEMIC_YEAR" | "FINANCIAL_YEAR" | "NEVER")} className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="ACADEMIC_YEAR">Every Academic Year</option>
                    <option value="FINANCIAL_YEAR">Every Financial Year</option>
                    <option value="NEVER">Never</option>
                  </select>
                </div>

                <div className="space-y-2.5 border-t border-[#F1F5F9] pt-3 dark:border-[#1E293B]">
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-tog-auto" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Auto-generate Receipt Number</label>
                    <ToggleSwitch id="rc-tog-auto" checked={autoGenerateReceipts} disabled={!canWrite} onChange={setAutoGenerateReceipts} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-tog-rep" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Allow Receipt Reprint</label>
                    <ToggleSwitch id="rc-tog-rep" checked={allowReceiptReprint} disabled={!canWrite} onChange={setAllowReceiptReprint} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-tog-qr" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Show QR Code on Receipt</label>
                    <ToggleSwitch id="rc-tog-qr" checked={showQrOnReceipt} disabled={!canWrite} onChange={setShowQrOnReceipt} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-tog-seal" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Include School Seal &amp; Signature</label>
                    <ToggleSwitch id="rc-tog-seal" checked={includeSchoolSeal} disabled={!canWrite} onChange={setIncludeSchoolSeal} />
                  </div>
                </div>
              </div>
            </section>

            {/* Middle: Receipt Template Live Preview */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4">
              <div className="mb-3 flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Receipt Template</h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Choose and customize the fee receipt format.</p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#DCE0F4] bg-[#F8FAFC] p-4 text-[11px] dark:border-[#334155] dark:bg-[#0B1222]">
                <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-2 dark:border-[#1E293B]">
                  <div>
                    <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{workspace.schoolName}</p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{schoolAddress}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">Fee Receipt</p>
                    <p className="font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">{receiptPreview}</p>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1 text-[10px] text-[#475569] dark:text-[#94A3B8]">
                  <span>Student: <strong className="text-[#0F172A] dark:text-[#F8FAFC]">Aarav Sharma</strong></span>
                  <span>Class: <strong className="text-[#0F172A] dark:text-[#F8FAFC]">V – A</strong></span>
                </div>
                <div className="mt-2 border-t border-b border-[#E2E8F0] py-1.5 text-[10px] dark:border-[#1E293B]">
                  <div className="flex justify-between"><span>1. Tuition Fee</span><span>₹ 15,000</span></div>
                  <div className="flex justify-between"><span>2. Library Fee</span><span>₹ 1,200</span></div>
                  <div className="mt-1 flex justify-between font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    <span>Total Paid</span><span>₹ 16,200</span>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  <span>{showQrOnReceipt ? "QR Enabled" : "QR Hidden"}</span>
                  <span>{includeSchoolSeal ? "Authorized Signatory" : "No Seal"}</span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {([
                  { id: "TEMPLATE_1", label: "Template 1" },
                  { id: "TEMPLATE_2", label: "Template 2" },
                  { id: "TEMPLATE_3", label: "Template 3" },
                ] as const).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => setReceiptTemplateId(tpl.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                      receiptTemplateId === tpl.id
                        ? "bg-[#7A38E5] text-white"
                        : "border border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Right: School Details + Additional Options */}
            <div className="space-y-4 lg:col-span-4">
              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    <Building2 className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                    School Details on Receipt
                  </h2>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => setEditingSchoolDetails((v) => !v)}
                      className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] dark:border-[#334155] dark:text-[#C4B5FD]"
                    >
                      {editingSchoolDetails ? "Done" : "Edit"}
                    </button>
                  )}
                </div>
                {editingSchoolDetails && canWrite ? (
                  <div className="space-y-2 text-xs">
                    <input value={schoolAddress} onChange={(e) => setSchoolAddress(e.target.value)} aria-label="School address" className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]" />
                    <input value={schoolPhone} onChange={(e) => setSchoolPhone(e.target.value)} aria-label="School phone" className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]" />
                    <input value={schoolEmail} onChange={(e) => setSchoolEmail(e.target.value)} aria-label="School email" className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]" />
                    <input value={schoolWebsite} onChange={(e) => setSchoolWebsite(e.target.value)} aria-label="School website" className="w-full rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]" />
                  </div>
                ) : (
                  <dl className="space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">School Name</dt><dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{workspace.schoolName}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">Address</dt><dd className="text-right text-[#334155] dark:text-[#CBD5E1]">{schoolAddress}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">Phone</dt><dd className="text-[#334155] dark:text-[#CBD5E1]">{schoolPhone}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">Email</dt><dd className="text-[#4666E5] dark:text-[#93C5FD]">{schoolEmail}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-[#64748B] dark:text-[#94A3B8]">Website</dt><dd className="text-[#4666E5] dark:text-[#93C5FD]">{schoolWebsite}</dd></div>
                  </dl>
                )}
              </section>

              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  Additional Options
                </h2>
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-opt-out" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Display Outstanding Balance</label>
                    <ToggleSwitch id="rc-opt-out" checked={displayOutstandingOnReceipt} disabled={!canWrite} onChange={setDisplayOutstandingOnReceipt} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-opt-conc" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Display Concession Details</label>
                    <ToggleSwitch id="rc-opt-conc" checked={displayConcessionOnReceipt} disabled={!canWrite} onChange={setDisplayConcessionOnReceipt} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-opt-prev" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Display Previous Dues</label>
                    <ToggleSwitch id="rc-opt-prev" checked={displayPreviousDuesOnReceipt} disabled={!canWrite} onChange={setDisplayPreviousDuesOnReceipt} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-opt-ref" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Show Payment Reference</label>
                    <ToggleSwitch id="rc-opt-ref" checked={showPaymentReferenceOnReceipt} disabled={!canWrite} onChange={setShowPaymentReferenceOnReceipt} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="rc-opt-send" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Send Receipt to Parent (Email / App)</label>
                    <ToggleSwitch id="rc-opt-send" checked={sendReceiptToParent} disabled={!canWrite} onChange={setSendReceiptToParent} />
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Notes */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Info className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              Notes
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <li>Receipt numbers are generated automatically based on the selected format.</li>
              <li>The number will reset as per the chosen reset rule (e.g., every academic year).</li>
              <li>Reprinted receipts will have the same receipt number and marked as &ldquo;Reprint&rdquo;.</li>
            </ul>
          </section>
        </div>
      ) : subTab === "payment-methods" ? (
        <div className="space-y-4">
          {/* School Fee Receiver Integration (UPI ID / Mobile Number + Handle) */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#4666E5] to-[#7A38E5] text-white">
                  <QrCode className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    School UPI &amp; Payment Receiver Integration
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                    Students &amp; parents paying fees from the mobile app will pay directly to this saved School UPI ID or registered Mobile UPI handle.
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                  isUpiActive && effectiveReceiverVpaPreview
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {isUpiActive && effectiveReceiverVpaPreview
                  ? `Active · ${effectiveReceiverVpaPreview}`
                  : "Inactive / Not Configured"}
              </span>
            </div>

            {upiConfigError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
              >
                {upiConfigError}
              </div>
            )}

            <div className="mt-4 grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-8">
                {/* Receiver Type Selector */}
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: "UPI_ID" as const, label: "School UPI ID (VPA)" },
                    { id: "MOBILE_UPI" as const, label: "Phone Number + UPI Handle" },
                  ].map((modeOpt) => {
                    const active = receiverType === modeOpt.id;
                    return (
                      <button
                        key={modeOpt.id}
                        type="button"
                        disabled={!canWrite}
                        onClick={() => {
                          setReceiverType(modeOpt.id);
                          setUpiConfigError(null);
                        }}
                        className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                          active
                            ? "bg-[#7A38E5] text-white shadow-xs"
                            : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                        }`}
                      >
                        {modeOpt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {receiverType === "UPI_ID" ? (
                    <div>
                      <label
                        htmlFor="school-upi-vpa"
                        className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        School UPI ID (VPA) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="school-upi-vpa"
                        type="text"
                        disabled={!canWrite}
                        value={receiverUpiId}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setReceiverUpiId(nextVal);
                          setUpiConfigError(null);
                          const validVpa = normalizeUpiVpa(nextVal);
                          if (validVpa && !isPlaceholderUpiId(validVpa) && !upiExplicitlyDisabled) {
                            setIsUpiActive(true);
                            setMethodConfigs((prev) =>
                              prev.map((m) =>
                                m.id === "UPI" ? { ...m, upiId: validVpa, isActive: true } : m,
                              ),
                            );
                          }
                        }}
                        placeholder="e.g. sunriseschool@okaxis"
                        className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="school-upi-phone"
                          className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                        >
                          10-Digit Mobile Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="school-upi-phone"
                          type="tel"
                          disabled={!canWrite}
                          value={receiverPhone}
                          onChange={(e) => {
                            const nextPhone = e.target.value;
                            setReceiverPhone(nextPhone);
                            setUpiConfigError(null);
                            const ph = normalizeIndianMobile(nextPhone);
                            const h = normalizeUpiHandle(receiverHandle || "@ybl");
                            const derived = ph && h ? `${ph}${h}` : null;
                            if (derived && !isPlaceholderUpiId(derived) && !upiExplicitlyDisabled) {
                              setIsUpiActive(true);
                              setMethodConfigs((prev) =>
                                prev.map((m) =>
                                  m.id === "UPI" ? { ...m, upiId: derived, isActive: true } : m,
                                ),
                              );
                            }
                          }}
                          placeholder="e.g. 9876543210"
                          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="school-upi-handle"
                          className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                        >
                          UPI App Handle <span className="text-rose-500">*</span>
                        </label>
                        <select
                          id="school-upi-handle"
                          disabled={!canWrite}
                          value={receiverHandle}
                          onChange={(e) => setReceiverHandle(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        >
                          {COMMON_UPI_HANDLES.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  <div>
                    <label
                      htmlFor="school-upi-payee"
                      className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      Payee Display Name (Shown in UPI App) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="school-upi-payee"
                      type="text"
                      disabled={!canWrite}
                      value={receiverPayeeName}
                      onChange={(e) => setReceiverPayeeName(e.target.value)}
                      placeholder={workspace.schoolName}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="school-settlement-mode"
                      className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      Verification &amp; Settlement Mode
                    </label>
                    <select
                      id="school-settlement-mode"
                      disabled={!canWrite}
                      value={settlementMode}
                      onChange={(e) => {
                        const nextMode = e.target.value as FeePaymentSettlementMode;
                        setSettlementMode(nextMode);
                        if (nextMode === "DIRECT_UPI_UTR") {
                          setPspProvider("DIRECT_UPI");
                        } else if (pspProvider === "DIRECT_UPI") {
                          setPspProvider("PHONEPE");
                        }
                      }}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      <option value="DIRECT_UPI_UTR">
                        Direct UPI + Student UTR + Accountant Approval (Recommended)
                      </option>
                      <option value="PSP_WEBHOOK">Automated Gateway Webhook (PhonePe/Paytm)</option>
                    </select>
                  </div>

                  {settlementMode === "PSP_WEBHOOK" && (
                    <div>
                      <label
                        htmlFor="school-psp-provider"
                        className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        PSP Gateway Provider
                      </label>
                      <select
                        id="school-psp-provider"
                        disabled={!canWrite}
                        value={pspProvider}
                        onChange={(e) => setPspProvider(e.target.value as FeePaymentPspProvider)}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                      >
                        <option value="PHONEPE">PhonePe PG</option>
                        <option value="PAYTM">Paytm Business</option>
                        <option value="RAZORPAY">Razorpay UPI</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <div className="flex items-center gap-3">
                    <ToggleSwitch
                      id="school-upi-active-toggle"
                      checked={isUpiActive}
                      disabled={!canWrite}
                      labelYes="Enabled for Student App"
                      labelNo="Disabled"
                      onChange={(next) => {
                        setIsUpiActive(next);
                        setUpiExplicitlyDisabled(!next);
                        setUpiConfigError(null);
                        setMethodConfigs((prev) =>
                          prev.map((m) => (m.id === "UPI" ? { ...m, isActive: next } : m)),
                        );
                      }}
                    />
                    <span className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                      Students can scan QR &amp; submit 12-digit UTR in Campus App
                    </span>
                  </div>

                  {canWrite && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const receiverPayload = buildPaymentReceiverPayload();
                        if (!receiverPayload) return;
                        await onPostAction(
                          {
                            action: "UPDATE_FEE_SETTINGS",
                            receiptPrefix: receiptPrefix.trim() || "SNX/RC/",
                            defaultDueDays: initial.defaultDueDays || 15,
                            allowPartialPayments,
                            allowAdvancePayments,
                            autoGenerateReceipts,
                            lateFeeEnabled,
                            lateFeeAmountPaise: initial.lateFeeAmountPaise || 0,
                            enabledPaymentMethods: methodConfigs
                              .filter((m) => m.isActive)
                              .map((m) => m.id),
                            paymentMethodConfigs: methodConfigs,
                            paymentReceiverConfig: receiverPayload,
                          },
                          "School UPI & payment receiver settings saved to database.",
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4666E5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save UPI Configuration</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[#DDD6FE] bg-[#F8F6FF] p-3.5 space-y-2 dark:border-[#312E81] dark:bg-[#131730] lg:col-span-4">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6D28D9] dark:text-[#C4B5FD]">
                  Resolved UPI Receiver Preview
                </p>
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {receiverPayeeName.trim() || workspace.schoolName}
                </p>
                <p className="rounded-lg bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#4666E5] dark:bg-[#0B1222] dark:text-[#C4B5FD]">
                  {effectiveReceiverVpaPreview || "Not configured yet"}
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {effectiveReceiverVpaPreview
                    ? `upi://pay?pa=${effectiveReceiverVpaPreview}&pn=${encodeURIComponent(receiverPayeeName.trim() || workspace.schoolName)}&cu=INR`
                    : "Enter a valid UPI ID or 10-digit mobile number to preview the live NPCI intent."}
                </p>
              </div>
            </div>
          </section>

          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[18px] border border-[#DCE0F4] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <CreditCard className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{methodConfigs.length}</p>
                  <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Payment Methods</p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {methodConfigs.filter((m) => m.isActive).length}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Active Methods</p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                  <Landmark className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {methodConfigs.filter((m) => m.type === "ONLINE").length}
                  </p>
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Online Methods</p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
                  <Wallet className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {methodConfigs.filter((m) => m.type === "OFFLINE").length}
                  </p>
                  <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">Offline Methods</p>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#E9D5FF] bg-purple-50/40 p-3.5 shadow-xs dark:border-purple-900/60 dark:bg-[#0F172A]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {methodConfigs.filter((m) => m.isDefault).length}
                  </p>
                  <p className="text-[11px] font-semibold text-purple-700 dark:text-purple-300">Default Method</p>
                </div>
              </div>
            </div>
          </div>

          {/* Main 2-Column Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Column: Payment Methods Table + Notes */}
            <div className="space-y-4 lg:col-span-7">
              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      <CreditCard className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                      Payment Methods
                    </h2>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      Manage the payment options available for fee collection.
                    </p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => setAddMethodModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#5E28C6] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Payment Method
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-2 pr-2">#</th>
                        <th className="py-2 pr-3">Payment Method</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Provider / Details</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3 text-center">Default</th>
                        {canWrite && <th className="py-2 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {methodConfigs.map((pm, idx) => {
                        const selected = pm.id === selectedMethodId;
                        return (
                          <tr
                            key={pm.id}
                            className={
                              selected
                                ? "bg-[#F8F6FF] dark:bg-[#131730]"
                                : "hover:bg-[#F8FAFC] dark:hover:bg-[#111A2E]"
                            }
                          >
                            <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                            <td className="py-2.5 pr-3">
                              <button
                                type="button"
                                onClick={() => setSelectedMethodId(pm.id)}
                                className="text-left font-bold text-[#0F172A] hover:text-[#7A38E5] dark:text-[#F8FAFC] dark:hover:text-[#C4B5FD]"
                              >
                                {pm.name}
                              </button>
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                  pm.type === "ONLINE"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                                }`}
                              >
                                {pm.type === "ONLINE" ? "Online" : "Offline"}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                              {pm.providerDetails}
                            </td>
                            <td className="py-2.5 pr-3">
                              <ToggleSwitch
                                id={`pm-status-${pm.id}`}
                                checked={pm.isActive}
                                disabled={!canWrite}
                                labelYes="Active"
                                labelNo="Inactive"
                                onChange={(next) => {
                                  setMethodConfigs((prev) =>
                                    prev.map((m) => (m.id === pm.id ? { ...m, isActive: next } : m)),
                                  );
                                  if (pm.id === "UPI") {
                                    setIsUpiActive(next);
                                    setUpiExplicitlyDisabled(!next);
                                  }
                                }}
                              />
                            </td>
                            <td className="py-2.5 pr-3 text-center">
                              <input
                                type="radio"
                                name="default-payment-method"
                                aria-label={`Set ${pm.name} as default`}
                                disabled={!canWrite}
                                checked={pm.isDefault}
                                onChange={() =>
                                  setMethodConfigs((prev) =>
                                    prev.map((m) => ({ ...m, isDefault: m.id === pm.id })),
                                  )
                                }
                                className="h-4 w-4 accent-[#7A38E5]"
                              />
                            </td>
                            {canWrite && (
                              <td className="py-2.5 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedMethodId(pm.id)}
                                    aria-label={`Edit ${pm.name}`}
                                    className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={methodConfigs.length <= 1}
                                    onClick={() => {
                                      setMethodConfigs((prev) => prev.filter((m) => m.id !== pm.id));
                                      if (selectedMethodId === pm.id) {
                                        const fallback = methodConfigs.find((m) => m.id !== pm.id);
                                        if (fallback) setSelectedMethodId(fallback.id);
                                      }
                                    }}
                                    aria-label={`Delete ${pm.name}`}
                                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Notes Card */}
              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Info className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  Notes
                </h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  <li>Enable only the payment methods you want to offer to students and parents.</li>
                  <li>Set a default payment method that will be pre-selected on the fee payment page.</li>
                  <li>Configure provider details (UPI ID, bank account, etc.) for online and offline methods.</li>
                </ul>
              </section>
            </div>

            {/* Right Column: Method Configuration */}
            <div className="space-y-4 lg:col-span-5">
              {(() => {
                const activeMethod =
                  methodConfigs.find((m) => m.id === selectedMethodId) ?? methodConfigs[0];
                if (!activeMethod) return null;
                return (
                  <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                        <Settings className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Method Configuration
                        </h2>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          Configure the selected payment method.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="cfg-method-sel" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                          Payment Method *
                        </label>
                        <select
                          id="cfg-method-sel"
                          value={activeMethod.id}
                          onChange={(e) => setSelectedMethodId(e.target.value)}
                          className="w-48 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        >
                          {methodConfigs.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="cfg-display-name" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                          Display Name *
                        </label>
                        <input
                          id="cfg-display-name"
                          disabled={!canWrite}
                          value={activeMethod.name}
                          onChange={(e) =>
                            setMethodConfigs((prev) =>
                              prev.map((m) =>
                                m.id === activeMethod.id ? { ...m, name: e.target.value } : m,
                              ),
                            )
                          }
                          className="w-48 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        />
                      </div>

                      <div className="flex items-start justify-between gap-3">
                        <label htmlFor="cfg-desc" className="pt-1.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                          Description
                        </label>
                        <textarea
                          id="cfg-desc"
                          rows={2}
                          disabled={!canWrite}
                          value={activeMethod.description ?? activeMethod.providerDetails}
                          onChange={(e) =>
                            setMethodConfigs((prev) =>
                              prev.map((m) =>
                                m.id === activeMethod.id
                                  ? { ...m, description: e.target.value }
                                  : m,
                              ),
                            )
                          }
                          className="w-48 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <label htmlFor="cfg-active" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                          Status
                        </label>
                        <ToggleSwitch
                          id="cfg-active"
                          checked={activeMethod.isActive}
                          disabled={!canWrite}
                          labelYes="Active"
                          labelNo="Inactive"
                          onChange={(next) => {
                            setMethodConfigs((prev) =>
                              prev.map((m) =>
                                m.id === activeMethod.id ? { ...m, isActive: next } : m,
                              ),
                            );
                            if (activeMethod.id === "UPI") {
                              setIsUpiActive(next);
                              setUpiExplicitlyDisabled(!next);
                            }
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <label htmlFor="cfg-default" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                          Set as Default Method
                        </label>
                        <ToggleSwitch
                          id="cfg-default"
                          checked={activeMethod.isDefault}
                          disabled={!canWrite}
                          labelYes="Yes"
                          labelNo="No"
                          onChange={(next) =>
                            setMethodConfigs((prev) =>
                              prev.map((m) => ({
                                ...m,
                                isDefault: m.id === activeMethod.id ? next : false,
                              })),
                            )
                          }
                        />
                      </div>

                      {activeMethod.id === "UPI" && (
                        <div className="mt-2 space-y-2.5 rounded-xl border border-[#DCE0F4] bg-[#F8F6FF] p-3.5 dark:border-[#312E81] dark:bg-[#131730]">
                          <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            <QrCode className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                            UPI Configuration
                          </p>
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor="cfg-upi-id" className="text-[11px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                              UPI ID / VPA *
                            </label>
                            <input
                              id="cfg-upi-id"
                              disabled={!canWrite}
                              value={activeMethod.upiId ?? "school@upi"}
                              onChange={(e) =>
                                setMethodConfigs((prev) =>
                                  prev.map((m) =>
                                    m.id === activeMethod.id ? { ...m, upiId: e.target.value } : m,
                                  ),
                                )
                              }
                              className="w-44 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor="cfg-qr-name" className="text-[11px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                              QR Code (Optional)
                            </label>
                            <input
                              id="cfg-qr-name"
                              disabled={!canWrite}
                              value={activeMethod.qrFileName ?? "school-upi-qr.png"}
                              onChange={(e) =>
                                setMethodConfigs((prev) =>
                                  prev.map((m) =>
                                    m.id === activeMethod.id
                                      ? { ...m, qrFileName: e.target.value }
                                      : m,
                                  ),
                                )
                              }
                              className="w-44 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </section>
                );
              })()}
            </div>
          </div>
        </div>
      ) : subTab === "reports" ? (
        <div className="space-y-4">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[18px] border border-[#DCE0F4] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{workspace.students.length}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Students</p>
            </div>
            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(workspace.totals.grossBilledPaise)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Total Fee Demand</p>
            </div>
            <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(workspace.totals.collectedPaise)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">Amount Collected</p>
            </div>
            <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.totals.collectionRatePct}%
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Collection Rate</p>
            </div>
            <div className="rounded-[18px] border border-[#FCE7F3] bg-rose-50/40 p-3.5 shadow-xs dark:border-rose-900/60 dark:bg-[#0F172A]">
              <p className="truncate text-base font-extrabold text-rose-600 dark:text-rose-400">
                {formatInrFromPaise(workspace.totals.outstandingPaise)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">Outstanding Dues</p>
            </div>
          </div>

          {/* Top 2-Column Layout: Generate Report + Fee Collection Trend */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Generate Report */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-5">
              <div className="mb-3 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Generate Report</h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Select report type and filters to view or download.</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label htmlFor="rep-type" className="mb-1 block font-bold text-[#334155] dark:text-[#CBD5E1]">Report Type *</label>
                  <select
                    id="rep-type"
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    {[
                      "Fee Collection Summary",
                      "Class-wise Collection",
                      "Student Dues Report",
                      "Concession Report",
                      "Receipt Register",
                      "Activity Fee Report",
                      "Late Fee Report",
                      "Installment Report",
                    ].map((rt) => (
                      <option key={rt} value={rt}>{rt}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="rep-year" className="mb-1 block font-bold text-[#334155] dark:text-[#CBD5E1]">Academic Year *</label>
                    <select id="rep-year" value={defaultAcademicYear} onChange={(e) => setDefaultAcademicYear(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <option value={workspace.currentAcademicYear}>{workspace.currentAcademicYear}</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="rep-class" className="mb-1 block font-bold text-[#334155] dark:text-[#CBD5E1]">Class</label>
                    <select id="rep-class" value={reportClassFilter} onChange={(e) => setReportClassFilter(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <option value="ALL">All Classes</option>
                      {workspace.classes.map((cls) => (
                        <option key={cls} value={cls}>{cls}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="rep-sec" className="mb-1 block font-bold text-[#334155] dark:text-[#CBD5E1]">Section</label>
                    <select id="rep-sec" value={reportSectionFilter} onChange={(e) => setReportSectionFilter(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <option value="ALL">All Sections</option>
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="rep-head" className="mb-1 block font-bold text-[#334155] dark:text-[#CBD5E1]">Fee Head</label>
                  <select id="rep-head" value={reportHeadFilter} onChange={(e) => setReportHeadFilter(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="ALL">All Fee Heads</option>
                    {workspace.feeHeads.map((fh) => (
                      <option key={fh.id} value={fh.id}>{fh.name}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setReportGenerated(true)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#5E28C6] px-4 py-2 text-xs font-extrabold text-white shadow-xs"
                  >
                    <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Generate Report
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportClassFilter("ALL");
                      setReportSectionFilter("ALL");
                      setReportHeadFilter("ALL");
                      setReportGenerated(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </button>
                </div>
              </div>
            </section>

            {/* Right: Fee Collection Trend */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <TrendingUp className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  Fee Collection Trend
                </h2>
                <select
                  aria-label="Trend period"
                  value={trendPeriod}
                  onChange={(e) => setTrendPeriod(e.target.value as "Monthly" | "Quarterly")}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                </select>
              </div>

              <div className="flex h-44 items-end gap-4 border-b border-[#E2E8F0] pb-2 pt-4 dark:border-[#1E293B]">
                {(workspace.classReport.length > 0
                  ? workspace.classReport.slice(0, 6).map((c) => ({
                      label: c.className,
                      demand: c.grossBilledPaise,
                      collected: c.collectedPaise,
                      outstanding: c.outstandingPaise,
                    }))
                  : [
                      { label: "Apr", demand: Math.max(100, workspace.totals.grossBilledPaise), collected: workspace.totals.collectedPaise, outstanding: workspace.totals.outstandingPaise },
                      { label: "May", demand: Math.round(workspace.totals.grossBilledPaise * 0.8), collected: Math.round(workspace.totals.collectedPaise * 0.8), outstanding: Math.round(workspace.totals.outstandingPaise * 0.8) },
                      { label: "Jun", demand: Math.round(workspace.totals.grossBilledPaise * 0.7), collected: Math.round(workspace.totals.collectedPaise * 0.7), outstanding: Math.round(workspace.totals.outstandingPaise * 0.7) },
                    ]
                ).map((bar) => {
                  const maxVal = Math.max(1, bar.demand, workspace.totals.grossBilledPaise);
                  const dH = Math.max(8, Math.round((bar.demand / maxVal) * 100));
                  const cH = Math.max(6, Math.round((bar.collected / maxVal) * 100));
                  const oH = Math.max(4, Math.round((bar.outstanding / maxVal) * 100));
                  return (
                    <div key={bar.label} className="flex flex-1 flex-col items-center gap-1">
                      <div className="flex h-32 w-full items-end justify-center gap-1">
                        <span style={{ height: `${dH}%` }} className="w-2.5 rounded-t bg-[#7A38E5]" title={`Demand: ${formatInrFromPaise(bar.demand)}`} />
                        <span style={{ height: `${cH}%` }} className="w-2.5 rounded-t bg-emerald-500" title={`Collected: ${formatInrFromPaise(bar.collected)}`} />
                        <span style={{ height: `${oH}%` }} className="w-2.5 rounded-t bg-purple-300 dark:bg-purple-800" title={`Outstanding: ${formatInrFromPaise(bar.outstanding)}`} />
                      </div>
                      <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">{bar.label}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2.5 flex items-center justify-end gap-4 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-xs bg-[#7A38E5]" /> Fee Demand</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" /> Collected</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-xs bg-purple-300 dark:bg-purple-800" /> Outstanding</span>
              </div>
            </section>
          </div>

          {/* Available Reports Grid */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Available Reports</h2>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Quick access to commonly used fee and payment reports.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const csv = [
                    "Class,Students,Demand,Collected,Outstanding",
                    ...workspace.classReport.map((r) => `${r.className},${r.studentsCount},${Math.round(r.grossBilledPaise / 100)},${Math.round(r.collectedPaise / 100)},${Math.round(r.outstandingPaise / 100)}`),
                  ].join("\n");
                  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "fees-reports.csv";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export All
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { title: "Fee Collection Summary", desc: "Total demand, collected and outstanding.", icon: BarChart3 },
                { title: "Class-wise Collection", desc: "Collection and dues by class and section.", icon: Layers },
                { title: "Student Dues Report", desc: "List of students with outstanding fees.", icon: Users },
                { title: "Concession Report", desc: "Fee concessions and waivers details.", icon: Percent },
                { title: "Receipt Register", desc: "All fee receipts with payment details.", icon: FileText },
                { title: "Activity Fee Report", desc: "Activity-wise fee collection and status.", icon: Trophy },
                { title: "Late Fee Report", desc: "Late fee charged and collection details.", icon: Clock },
                { title: "Installment Report", desc: "Installment-wise collection and balance.", icon: Calendar },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => {
                      setReportType(card.title);
                      setReportGenerated(true);
                    }}
                    className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-left transition hover:border-[#7A38E5]/60 hover:bg-[#F3EEFF] dark:border-[#1E293B] dark:bg-[#0B1222] dark:hover:bg-[#1D1538]"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{card.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">{card.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {reportGenerated && (
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Preview: {reportType}
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Class</th>
                      <th className="py-2 pr-3 text-right">Students</th>
                      <th className="py-2 pr-3 text-right">Demand</th>
                      <th className="py-2 pr-3 text-right">Collected</th>
                      <th className="py-2 text-right">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {workspace.classReport
                      .filter((r) => reportClassFilter === "ALL" || r.className === reportClassFilter)
                      .map((r) => (
                        <tr key={r.className}>
                          <td className="py-2 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{r.className}</td>
                          <td className="py-2 pr-3 text-right">{r.studentsCount}</td>
                          <td className="py-2 pr-3 text-right">{formatInrFromPaise(r.grossBilledPaise)}</td>
                          <td className="py-2 pr-3 text-right font-bold text-emerald-700 dark:text-emerald-300">{formatInrFromPaise(r.collectedPaise)}</td>
                          <td className="py-2 text-right font-bold text-rose-600 dark:text-rose-400">{formatInrFromPaise(r.outstandingPaise)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      ) : subTab === "permissions" ? (
        <div className="space-y-4">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[18px] border border-[#DCE0F4] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{roleDefinitions.length}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Roles</p>
            </div>
            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {PERMISSION_GROUPS.reduce((s, g) => s + g.items.length, 0) + customPermissions.length}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Permissions</p>
            </div>
            <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{PERMISSION_GROUPS.length}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Permission Groups</p>
            </div>
            <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Role-Based Access</p>
              <p className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Enabled</p>
            </div>
            <div className="rounded-[18px] border border-[#E9D5FF] bg-purple-50/40 p-3.5 shadow-xs dark:border-purple-900/60 dark:bg-[#0F172A]">
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {roleDefinitions.filter((r) => r.isCustom).length}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-300">Custom Roles</p>
            </div>
          </div>

          {/* 2-Column Layout */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Role & Permissions Matrix */}
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Role &amp; Permissions</h2>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      Manage which roles can access and perform actions in the Fees &amp; Payments module.
                    </p>
                  </div>
                </div>
                <select
                  aria-label="Filter permission groups"
                  value={permGroupFilter}
                  onChange={(e) => setPermGroupFilter(e.target.value)}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Permissions</option>
                  {PERMISSION_GROUPS.map((g) => (
                    <option key={g.group} value={g.group}>{g.group}</option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Module / Permission</th>
                      {roleDefinitions.map((r) => (
                        <th key={r.id} className="py-2 px-2 text-center whitespace-nowrap">{r.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {PERMISSION_GROUPS.filter(
                      (g) => permGroupFilter === "ALL" || g.group === permGroupFilter,
                    ).map((g) => (
                      <React.Fragment key={g.group}>
                        <tr className="bg-[#F8F6FF] dark:bg-[#131730]">
                          <td colSpan={roleDefinitions.length + 1} className="py-2 px-2 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {g.group}
                          </td>
                        </tr>
                        {g.items.map((item) => (
                          <tr key={item.id}>
                            <td className="py-2 pr-3 pl-3 font-semibold text-[#334155] dark:text-[#CBD5E1]">{item.label}</td>
                            {roleDefinitions.map((role) => {
                              const checked = (permissionMatrix[role.id] ?? []).includes(item.id);
                              return (
                                <td key={role.id} className="py-2 px-2 text-center">
                                  <input
                                    type="checkbox"
                                    aria-label={`${item.label} for ${role.name}`}
                                    disabled={!canWrite}
                                    checked={checked}
                                    onChange={(e) => {
                                      setPermissionMatrix((prev) => {
                                        const cur = prev[role.id] ?? [];
                                        const next = e.target.checked
                                          ? Array.from(new Set([...cur, item.id]))
                                          : cur.filter((x) => x !== item.id);
                                        return { ...prev, [role.id]: next };
                                      });
                                    }}
                                    className="h-4 w-4 accent-[#7A38E5]"
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Right: Manage Roles + Custom Permission */}
            <div className="space-y-4 lg:col-span-5">
              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                      Manage Roles
                    </h2>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Create, edit and manage user roles for fee operations.</p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => setAddRoleOpen(true)}
                      className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#5E28C6] px-3 py-1.5 text-xs font-extrabold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Role
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-2 pr-2">#</th>
                        <th className="py-2 pr-2">Role Name</th>
                        <th className="py-2 pr-2">Users</th>
                        <th className="py-2 pr-2">Status</th>
                        {canWrite && <th className="py-2 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {roleDefinitions.map((r, idx) => (
                        <tr key={r.id}>
                          <td className="py-2 pr-2 text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                          <td className="py-2 pr-2">
                            <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{r.name}</p>
                            <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{r.description}</p>
                          </td>
                          <td className="py-2 pr-2 font-semibold">{r.usersCount}</td>
                          <td className="py-2 pr-2">
                            <ToggleSwitch
                              id={`role-st-${r.id}`}
                              checked={r.isActive}
                              disabled={!canWrite}
                              labelYes="Active"
                              labelNo="Inactive"
                              onChange={(next) =>
                                setRoleDefinitions((prev) =>
                                  prev.map((x) => (x.id === r.id ? { ...x, isActive: next } : x)),
                                )
                              }
                            />
                          </td>
                          {canWrite && (
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                disabled={!r.isCustom}
                                onClick={() => setRoleDefinitions((prev) => prev.filter((x) => x.id !== r.id))}
                                aria-label={`Delete ${r.name}`}
                                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-30 dark:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Custom Permission</h2>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Create fine-grained permissions for advanced control.</p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => setAddPermOpen(true)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCE0F4] px-3 py-1.5 text-xs font-bold text-[#7A38E5] dark:border-[#334155] dark:text-[#C4B5FD]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Permission
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-2 pr-2">#</th>
                        <th className="py-2 pr-2">Permission Name</th>
                        <th className="py-2 pr-2">Module</th>
                        <th className="py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {customPermissions.map((cp, idx) => (
                        <tr key={cp.id}>
                          <td className="py-2 pr-2 text-[#64748B] dark:text-[#94A3B8]">{idx + 1}</td>
                          <td className="py-2 pr-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{cp.name}</td>
                          <td className="py-2 pr-2 text-[#475569] dark:text-[#94A3B8]">{cp.module}</td>
                          <td className="py-2 text-right">
                            <ToggleSwitch
                              id={`cp-st-${cp.id}`}
                              checked={cp.isActive}
                              disabled={!canWrite}
                              labelYes="Active"
                              labelNo="Inactive"
                              onChange={(next) =>
                                setCustomPermissions((prev) =>
                                  prev.map((x) => (x.id === cp.id ? { ...x, isActive: next } : x)),
                                )
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>

          {/* Notes */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Info className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              Notes
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <li>Permissions are role-based and apply only to the Fees &amp; Payments module.</li>
              <li>You can customize or create new roles as per your school&apos;s policy.</li>
              <li>Changes in permissions take effect immediately for the selected roles.</li>
            </ul>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {/* Card 1: General Settings */}
          {showCard("general") && (
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    General Settings
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Basic configuration for fee and payment management.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="set-mod-status" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Fee Module Status
                  </label>
                  <ToggleSwitch
                    id="set-mod-status"
                    checked={feeModuleEnabled}
                    disabled={!canWrite}
                    onChange={setFeeModuleEnabled}
                    labelYes="Enabled"
                    labelNo="Disabled"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-acad-year" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Default Academic Year *
                  </label>
                  <select
                    id="set-acad-year"
                    disabled={!canWrite}
                    value={defaultAcademicYear}
                    onChange={(e) => setDefaultAcademicYear(e.target.value)}
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value={workspace.currentAcademicYear}>{workspace.currentAcademicYear}</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Default Currency *
                  </span>
                  <span className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    ₹ INR (₹)
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-calc-basis" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Fee Calculation Basis
                  </label>
                  <select
                    id="set-calc-basis"
                    disabled={!canWrite}
                    value={feeCalculationBasis}
                    onChange={(e) =>
                      setFeeCalculationBasis(
                        e.target.value as "CLASS_WISE" | "STUDENT_WISE" | "HYBRID",
                      )
                    }
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="CLASS_WISE">Class-wise Fee Structure</option>
                    <option value="STUDENT_WISE">Student-wise Assignment</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="set-partial" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Allow Partial Payment
                  </label>
                  <ToggleSwitch
                    id="set-partial"
                    checked={allowPartialPayments}
                    disabled={!canWrite}
                    onChange={setAllowPartialPayments}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="set-advance" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Allow Advance Payment
                  </label>
                  <ToggleSwitch
                    id="set-advance"
                    checked={allowAdvancePayments}
                    disabled={!canWrite}
                    onChange={setAllowAdvancePayments}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="set-parent-login" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Show Outstanding on Login (Parent)
                  </label>
                  <ToggleSwitch
                    id="set-parent-login"
                    checked={showOutstandingOnParentLogin}
                    disabled={!canWrite}
                    onChange={setShowOutstandingOnParentLogin}
                  />
                </div>
              </div>
            </section>
          )}

          {/* Card 2: Payment Methods */}
          {showCard("payment-methods") && (
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4666E5] dark:bg-[#1E293B] dark:text-[#93C5FD]">
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Payment Methods
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Select and configure accepted payment methods.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                {PAYMENT_METHOD_OPTIONS.map((pm) => {
                  const checked = enabledMethods.includes(pm.id);
                  return (
                    <div key={pm.id} className="flex items-center justify-between gap-2 py-1">
                      <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={checked}
                          onChange={(e) => {
                            setEnabledMethods((prev) =>
                              e.target.checked
                                ? [...prev, pm.id]
                                : prev.filter((id) => id !== pm.id),
                            );
                          }}
                          className="h-4 w-4 accent-[#7A38E5]"
                        />
                        <span>{pm.label}</span>
                      </label>
                      {pm.configurable && canWrite && (
                        <button
                          type="button"
                          onClick={() => setConfiguringMethod(pm.label)}
                          className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#475569] hover:border-[#7A38E5]/50 hover:text-[#7A38E5] dark:border-[#334155] dark:text-[#CBD5E1]"
                        >
                          Configure
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Card 3: Receipt & Numbering */}
          {showCard("receipts") && (
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Receipt &amp; Numbering
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Configure receipt format and auto-numbering.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-rc-prefix" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Receipt Prefix *
                  </label>
                  <input
                    id="set-rc-prefix"
                    disabled={!canWrite}
                    required
                    value={receiptPrefix}
                    onChange={(e) => setReceiptPrefix(e.target.value.toUpperCase())}
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-rc-start" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Starting Number *
                  </label>
                  <input
                    id="set-rc-start"
                    type="number"
                    min={1}
                    disabled={!canWrite}
                    value={startingNumber}
                    onChange={(e) => setStartingNumber(e.target.value)}
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-rc-fmt" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Number Format
                  </label>
                  <select
                    id="set-rc-fmt"
                    disabled={!canWrite}
                    value={numberFormat}
                    onChange={(e) => setNumberFormat(e.target.value)}
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="SNX/RC/YYYY/#####">SNX/RC/YYYY/#####</option>
                    <option value="PREFIX-YYYY-####">PREFIX-YYYY-####</option>
                  </select>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8F6FF] px-3 py-2 dark:border-[#312E81] dark:bg-[#131730]">
                  <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Preview
                  </span>
                  <span className="font-mono text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {receiptPreview}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="set-rc-auto" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Auto-generate Receipt
                  </label>
                  <ToggleSwitch
                    id="set-rc-auto"
                    checked={autoGenerateReceipts}
                    disabled={!canWrite}
                    onChange={setAutoGenerateReceipts}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="set-rc-reprint" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Allow Reprint
                  </label>
                  <ToggleSwitch
                    id="set-rc-reprint"
                    checked={allowReceiptReprint}
                    disabled={!canWrite}
                    onChange={setAllowReceiptReprint}
                  />
                </div>
              </div>
            </section>
          )}

          {/* Card 4: Reminders & Notifications */}
          {showCard("reminders") && (
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Bell className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Reminders &amp; Notifications
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Automate fee reminders for students and parents.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="set-rem-pay" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Payment Reminder
                  </label>
                  <ToggleSwitch
                    id="set-rem-pay"
                    checked={paymentReminderEnabled}
                    disabled={!canWrite}
                    onChange={setPaymentReminderEnabled}
                    labelYes="Enabled"
                    labelNo="Disabled"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="set-rem-due" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Due Date Reminder
                  </label>
                  <ToggleSwitch
                    id="set-rem-due"
                    checked={dueDateReminderEnabled}
                    disabled={!canWrite}
                    onChange={setDueDateReminderEnabled}
                    labelYes="Enabled"
                    labelNo="Disabled"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="set-rem-over" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Overdue Reminder
                  </label>
                  <ToggleSwitch
                    id="set-rem-over"
                    checked={overdueReminderEnabled}
                    disabled={!canWrite}
                    onChange={setOverdueReminderEnabled}
                    labelYes="Enabled"
                    labelNo="Disabled"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Reminder Channels
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {REMINDER_CHANNELS.map((ch) => (
                      <label key={ch.id} className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={reminderChannels.includes(ch.id)}
                          onChange={(e) => {
                            setReminderChannels((prev) =>
                              e.target.checked
                                ? [...prev, ch.id]
                                : prev.filter((id) => id !== ch.id),
                            );
                          }}
                          className="h-3.5 w-3.5 accent-[#7A38E5]"
                        />
                        {ch.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-rem-sched" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Reminder Schedule
                  </label>
                  <select
                    id="set-rem-sched"
                    disabled={!canWrite}
                    value={reminderSchedule}
                    onChange={(e) => setReminderSchedule(e.target.value)}
                    className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="3 days before due date">3 days before due date</option>
                    <option value="5 days before due date">5 days before due date</option>
                    <option value="7 days before due date">7 days before due date</option>
                    <option value="On due date">On due date</option>
                  </select>
                </div>
              </div>
            </section>
          )}

          {/* Card 5: Late Fee */}
          {showCard("late-fee") && (
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Percent className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Late Fee
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Configure late fee rules for overdue payments.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="set-late-on" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Apply Late Fee
                  </label>
                  <ToggleSwitch
                    id="set-late-on"
                    checked={lateFeeEnabled}
                    disabled={!canWrite}
                    onChange={setLateFeeEnabled}
                    labelYes="Enabled"
                    labelNo="Disabled"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-late-type" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Late Fee Type
                  </label>
                  <select
                    id="set-late-type"
                    disabled={!canWrite}
                    value={lateFeeType}
                    onChange={(e) => setLateFeeType(e.target.value as "PERCENTAGE" | "FLAT")}
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FLAT">Flat Amount (₹)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-late-val" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Late Fee Value *
                  </label>
                  <input
                    id="set-late-val"
                    type="number"
                    min={0}
                    step="0.5"
                    disabled={!canWrite}
                    value={lateFeeValue}
                    onChange={(e) => setLateFeeValue(e.target.value)}
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-late-grace" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Grace Period (Days)
                  </label>
                  <input
                    id="set-late-grace"
                    type="number"
                    min={0}
                    max={90}
                    disabled={!canWrite}
                    value={lateFeeGraceDays}
                    onChange={(e) => setLateFeeGraceDays(e.target.value)}
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-late-apply" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Apply On
                  </label>
                  <select
                    id="set-late-apply"
                    disabled={!canWrite}
                    value={lateFeeApplyOn}
                    onChange={(e) =>
                      setLateFeeApplyOn(
                        e.target.value as "OUTSTANDING" | "TOTAL_DEMAND" | "TUITION_ONLY",
                      )
                    }
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="OUTSTANDING">Outstanding Amount</option>
                    <option value="TOTAL_DEMAND">Total Demand</option>
                    <option value="TUITION_ONLY">Tuition Fee Only</option>
                  </select>
                </div>
              </div>
            </section>
          )}

          {/* Card 6: Installments */}
          {showCard("installments") && (
            <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="mb-4 flex items-start gap-2.5 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Installments
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Set rules for fee installment plans.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="set-inst-on" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Enable Installments
                  </label>
                  <ToggleSwitch
                    id="set-inst-on"
                    checked={installmentsEnabled}
                    disabled={!canWrite}
                    onChange={setInstallmentsEnabled}
                    labelYes="Enabled"
                    labelNo="Disabled"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-inst-plan" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Default Installment Plan
                  </label>
                  <select
                    id="set-inst-plan"
                    disabled={!canWrite}
                    value={defaultInstallmentPlan}
                    onChange={(e) =>
                      setDefaultInstallmentPlan(
                        e.target.value as "QUARTERLY" | "MONTHLY" | "HALF_YEARLY",
                      )
                    }
                    className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="QUARTERLY">Quarterly (4 Installments)</option>
                    <option value="MONTHLY">Monthly (12 Installments)</option>
                    <option value="HALF_YEARLY">Half-Yearly (2 Installments)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="set-inst-custom" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Allow Custom Installments
                  </label>
                  <ToggleSwitch
                    id="set-inst-custom"
                    checked={allowCustomInstallments}
                    disabled={!canWrite}
                    onChange={setAllowCustomInstallments}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-inst-min" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Minimum Installment Amount (₹)
                  </label>
                  <input
                    id="set-inst-min"
                    type="number"
                    min={0}
                    disabled={!canWrite}
                    value={minInstallmentRupees}
                    onChange={(e) => setMinInstallmentRupees(e.target.value)}
                    className="w-40 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="set-inst-due" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Due Date Generation
                  </label>
                  <select
                    id="set-inst-due"
                    disabled={!canWrite}
                    value={dueDateGeneration}
                    onChange={(e) =>
                      setDueDateGeneration(e.target.value as "FROM_ASSIGNMENT" | "FIXED_DAY")
                    }
                    className="w-44 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="FROM_ASSIGNMENT">From Assignment Date</option>
                    <option value="FIXED_DAY">Fixed Day of Month</option>
                  </select>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Footer Action Bar (Write Roles Only) */}
      {canWrite && (
        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleResetToDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to Default
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#5E28C6] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Settings
          </button>
        </div>
      )}

      {/* Add Installment Plan Modal (Write Roles Only) */}
      {addPlanOpen && canWrite && (
        <div role="dialog" aria-modal="true" aria-labelledby="add-plan-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="add-plan-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Add Installment Plan</h3>
              <button type="button" onClick={() => setAddPlanOpen(false)} aria-label="Close add plan" className="p-1 text-[#64748B]"><X className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label htmlFor="new-plan-name" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Plan Name *</label>
                <input id="new-plan-name" value={newPlanName} onChange={(e) => setNewPlanName(e.target.value)} placeholder="e.g., Bi-Monthly Plan" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="new-plan-cnt" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Installments *</label>
                  <input id="new-plan-cnt" type="number" min={1} max={12} value={newPlanCount} onChange={(e) => setNewPlanCount(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div>
                  <label htmlFor="new-plan-freq" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Frequency</label>
                  <input id="new-plan-freq" value={newPlanFreq} onChange={(e) => setNewPlanFreq(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
              </div>
              <div>
                <label htmlFor="new-plan-app" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Applicable To</label>
                <input id="new-plan-app" value={newPlanApp} onChange={(e) => setNewPlanApp(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddPlanOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">Cancel</button>
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newPlanName.trim();
                    if (!trimmed) return;
                    const count = Math.max(1, Math.min(12, Math.round(Number(newPlanCount) || 4)));
                    const id = `PLAN_${Date.now()}`;
                    setInstallmentPlans((prev) => [
                      ...prev,
                      {
                        id,
                        name: trimmed,
                        installmentsCount: count,
                        frequency: newPlanFreq.trim() || "Custom",
                        applicableFor: newPlanApp.trim() || "All Classes",
                        isActive: true,
                        schedule: [
                          { id: `${id}-1`, name: "1st Installment", dueDate: "15 Apr 2025", percentage: Math.round(100 / count), lateFeeRule: "General Late Fee (2%)", isActive: true },
                        ],
                      },
                    ]);
                    setSelectedPlanId(id);
                    setNewPlanName("");
                    setAddPlanOpen(false);
                  }}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 font-extrabold text-white"
                >
                  Save Plan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Role Modal (Write Roles Only) */}
      {addRoleOpen && canWrite && (
        <div role="dialog" aria-modal="true" aria-labelledby="add-role-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="add-role-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Add Custom Role</h3>
              <button type="button" onClick={() => setAddRoleOpen(false)} aria-label="Close add role" className="p-1 text-[#64748B]"><X className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label htmlFor="new-role-name" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Role Name *</label>
                <input id="new-role-name" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} placeholder="e.g., Audit Officer" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div>
                <label htmlFor="new-role-desc" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Description</label>
                <input id="new-role-desc" value={newRoleDesc} onChange={(e) => setNewRoleDesc(e.target.value)} placeholder="e.g., Review receipts and ledgers" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddRoleOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">Cancel</button>
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newRoleName.trim();
                    if (!trimmed) return;
                    const id = trimmed.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
                    setRoleDefinitions((prev) => [
                      ...prev,
                      { id, name: trimmed, usersCount: 0, description: newRoleDesc.trim() || trimmed, isCustom: true, isActive: true },
                    ]);
                    setNewRoleName("");
                    setNewRoleDesc("");
                    setAddRoleOpen(false);
                  }}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 font-extrabold text-white"
                >
                  Save Role
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Custom Permission Modal (Write Roles Only) */}
      {addPermOpen && canWrite && (
        <div role="dialog" aria-modal="true" aria-labelledby="add-perm-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="add-perm-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Add Custom Permission</h3>
              <button type="button" onClick={() => setAddPermOpen(false)} aria-label="Close add permission" className="p-1 text-[#64748B]"><X className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label htmlFor="new-perm-name" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Permission Name *</label>
                <input id="new-perm-name" value={newPermName} onChange={(e) => setNewPermName(e.target.value)} placeholder="e.g., Export Ledger" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div>
                <label htmlFor="new-perm-mod" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Module</label>
                <input id="new-perm-mod" value={newPermModule} onChange={(e) => setNewPermModule(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div>
                <label htmlFor="new-perm-desc" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Description</label>
                <input id="new-perm-desc" value={newPermDesc} onChange={(e) => setNewPermDesc(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddPermOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">Cancel</button>
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newPermName.trim();
                    if (!trimmed) return;
                    setCustomPermissions((prev) => [
                      ...prev,
                      { id: `CP_${Date.now()}`, name: trimmed, module: newPermModule.trim() || "Fees", description: newPermDesc.trim() || trimmed, isActive: true },
                    ]);
                    setNewPermName("");
                    setNewPermDesc("");
                    setAddPermOpen(false);
                  }}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 font-extrabold text-white"
                >
                  Save Permission
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Late Fee Rule Modal (Write Roles Only) */}
      {addLateRuleOpen && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-lf-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="add-lf-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Add Late Fee Rule</h3>
              <button type="button" onClick={() => setAddLateRuleOpen(false)} aria-label="Close late fee rule" className="p-1 text-[#64748B]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label htmlFor="new-lf-name" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Rule Name *</label>
                <input id="new-lf-name" value={newLateRuleName} onChange={(e) => setNewLateRuleName(e.target.value)} placeholder="e.g., Library Late Fee" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div>
                <label htmlFor="new-lf-app" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Applicability</label>
                <input id="new-lf-app" value={newLateRuleApp} onChange={(e) => setNewLateRuleApp(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="new-lf-type" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Type</label>
                  <select id="new-lf-type" value={newLateRuleType} onChange={(e) => setNewLateRuleType(e.target.value as "PERCENTAGE" | "FLAT")} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-2 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                    <option value="PERCENTAGE">%</option>
                    <option value="FLAT">₹</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="new-lf-val" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Value</label>
                  <input id="new-lf-val" type="number" min={0} value={newLateRuleVal} onChange={(e) => setNewLateRuleVal(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-2 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
                <div>
                  <label htmlFor="new-lf-grace" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Grace (Days)</label>
                  <input id="new-lf-grace" type="number" min={0} value={newLateRuleGrace} onChange={(e) => setNewLateRuleGrace(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-2 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddLateRuleOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">Cancel</button>
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newLateRuleName.trim();
                    if (!trimmed) return;
                    setLateFeeRules((prev) => [
                      ...prev,
                      {
                        id: `LF_${Date.now()}`,
                        name: trimmed,
                        applicability: newLateRuleApp.trim() || "All Fee Heads",
                        chargeType: newLateRuleType,
                        value: Math.max(0, Number(newLateRuleVal) || 0),
                        graceDays: Math.max(0, Math.round(Number(newLateRuleGrace) || 0)),
                        isActive: true,
                      },
                    ]);
                    setNewLateRuleName("");
                    setAddLateRuleOpen(false);
                  }}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 font-extrabold text-white"
                >
                  Add Rule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Payment Method Modal (Write Roles Only) */}
      {addMethodModalOpen && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-pm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="add-pm-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Add Payment Method
              </h3>
              <button type="button" onClick={() => setAddMethodModalOpen(false)} aria-label="Close add payment method" className="p-1 text-[#64748B] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label htmlFor="new-pm-name" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Method Name *</label>
                <input
                  id="new-pm-name"
                  value={newMethodName}
                  onChange={(e) => setNewMethodName(e.target.value)}
                  placeholder="e.g., Razorpay Wallet"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
              <div>
                <label htmlFor="new-pm-type" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Type</label>
                <select
                  id="new-pm-type"
                  value={newMethodType}
                  onChange={(e) => setNewMethodType(e.target.value as "ONLINE" | "OFFLINE")}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ONLINE">Online</option>
                  <option value="OFFLINE">Offline</option>
                </select>
              </div>
              <div>
                <label htmlFor="new-pm-provider" className="mb-1 block font-bold text-[#0F172A] dark:text-[#F8FAFC]">Provider / Details</label>
                <input
                  id="new-pm-provider"
                  value={newMethodProvider}
                  onChange={(e) => setNewMethodProvider(e.target.value)}
                  placeholder="e.g., Wallet / Gateway"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddMethodModalOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newMethodName.trim();
                    if (!trimmed) return;
                    const id = trimmed.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
                    const added: FeePaymentMethodConfig = {
                      id,
                      name: trimmed,
                      type: newMethodType,
                      providerDetails: newMethodProvider.trim() || trimmed,
                      isActive: true,
                      isDefault: false,
                    };
                    setMethodConfigs((prev) => [...prev, added]);
                    setSelectedMethodId(id);
                    setNewMethodName("");
                    setNewMethodProvider("");
                    setAddMethodModalOpen(false);
                  }}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 font-extrabold text-white"
                >
                  Add Method
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Method Configure Modal */}
      {configuringMethod && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pm-config-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="pm-config-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Configure {configuringMethod}
              </h3>
              <button type="button" onClick={() => setConfiguringMethod(null)} aria-label="Close configuration" className="p-1 text-[#64748B] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-xs text-[#475569] dark:text-[#94A3B8]">
              {configuringMethod} is enabled for counter and online fee collection in {workspace.schoolName}. Gateway credentials are managed securely via tenant environment secrets.
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setConfiguringMethod(null)}
                className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
