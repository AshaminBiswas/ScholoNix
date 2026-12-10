import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  MobileApiError,
  type MobileParentDashboardData,
  type MobileSessionPayload,
} from "@scholonix/mobile-shared";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";

type FeesSubScreen = "hub" | "details" | "pay" | "history" | "receipt";

interface FeeLineItem {
  id: string;
  label: string;
  icon: string;
  amount: number;
  status: "PAID" | "PENDING";
}

interface ReceiptData {
  receiptNumber: string;
  transactionId: string;
  feeType: string;
  amount: number;
  paymentMode: string;
  paidAt: string;
  status: string;
}

interface FeesWorkflowProps {
  isDark: boolean;
  apiBaseUrl: string;
  session: MobileSessionPayload;
  data: MobileParentDashboardData | null;
  studentId?: string;
  onPayFees: (payload: {
    studentId?: string;
    feeLabels: string[];
    amount: number;
    paymentMethod: "UPI" | "CARD" | "NET_BANKING";
    idempotencyKey?: string;
  }) => Promise<{ success: boolean; receipt: ReceiptData }>;
}

export function FeesWorkflowView({
  isDark,
  apiBaseUrl,
  session,
  data,
  studentId,
  onPayFees,
}: FeesWorkflowProps) {
  const [subScreen, setSubScreen] = useState<FeesSubScreen>("hub");
  const [hubTab, setHubTab] = useState<"overview" | "history">("overview");
  const [detailsTab, setDetailsTab] = useState<"ALL" | "PAID" | "PENDING">("ALL");
  const [historyTab, setHistoryTab] = useState<"ALL" | "SUCCESS" | "PENDING" | "FAILED">("ALL");
  const [selectedFeeIds, setSelectedFeeIds] = useState<Record<string, boolean>>({});
  const [paymentMethod, setPaymentMethod] = useState<"UPI" | "CARD" | "NET_BANKING" | "WALLET">("UPI");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [localPaidIds, setLocalPaidIds] = useState<Record<string, boolean>>({});
  const [localReceipts, setLocalReceipts] = useState<ReceiptData[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);

  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const fee = data?.feeSummary;
  const child = data?.selectedChild;

  const feeItems = useMemo<FeeLineItem[]>(() => {
    const paidTotal = fee?.paidAmount ?? 0;
    const dueTotal = fee?.dueAmount ?? 0;
    const items: FeeLineItem[] = [];
    if (paidTotal > 0) {
      items.push({
        id: "tuition-paid",
        label: "Tuition & Academic Fee",
        icon: "🏫",
        amount: paidTotal,
        status: "PAID",
      });
    }
    if (dueTotal > 0) {
      const half = Math.round(dueTotal * 0.65);
      const rest = Math.max(0, dueTotal - half);
      items.push({
        id: "term-due-1",
        label: "Term / Tuition Installment",
        icon: "📋",
        amount: half,
        status: localPaidIds["term-due-1"] ? "PAID" : "PENDING",
      });
      if (rest > 0) {
        items.push({
          id: "term-due-2",
          label: "Activity & Exam Fee",
          icon: "🎯",
          amount: rest,
          status: localPaidIds["term-due-2"] ? "PAID" : "PENDING",
        });
      }
    }
    return items;
  }, [fee?.dueAmount, fee?.paidAmount, localPaidIds]);

  const totals = useMemo(() => {
    let paid = 0;
    let due = 0;
    for (const item of feeItems) {
      if (item.status === "PAID") paid += item.amount;
      else due += item.amount;
    }
    return { paid, due, total: paid + due };
  }, [feeItems]);

  const pendingItems = useMemo(
    () => feeItems.filter((item) => item.status === "PENDING"),
    [feeItems],
  );

  const selectedPayAmount = useMemo(() => {
    let sum = 0;
    for (const item of pendingItems) {
      if (selectedFeeIds[item.id] ?? true) {
        sum += item.amount;
      }
    }
    return sum;
  }, [pendingItems, selectedFeeIds]);

  const allReceipts = useMemo<ReceiptData[]>(() => {
    const serverReceipts: ReceiptData[] = (fee?.recentReceipts ?? []).map((r, idx) => ({
      receiptNumber: r.receiptNumber || `SNX/REC/${idx + 1}`,
      transactionId: r.receiptNumber || `TXN-${idx + 1}`,
      feeType: "School Fee",
      amount: r.amount ?? 0,
      paymentMode: "Online / School",
      paidAt: r.paidAt || "Recorded",
      status: (r.status || "SUCCESS").toUpperCase(),
    }));
    return [...localReceipts, ...serverReceipts];
  }, [fee?.recentReceipts, localReceipts]);

  const handlePayNow = async () => {
    const chosen = pendingItems.filter((i) => selectedFeeIds[i.id] ?? true);
    if (chosen.length === 0 || selectedPayAmount <= 0) {
      setPayError("Select at least one pending fee to pay.");
      return;
    }
    setPayError(null);
    setPaying(true);
    try {
      const res = await onPayFees({
        studentId,
        feeLabels: chosen.map((c) => c.label),
        amount: selectedPayAmount,
        paymentMethod: paymentMethod === "WALLET" ? "UPI" : paymentMethod,
        idempotencyKey: `mob-${studentId || "stu"}-${Date.now()}`,
      });
      const nextPaid = { ...localPaidIds };
      for (const c of chosen) {
        nextPaid[c.id] = true;
      }
      setLocalPaidIds(nextPaid);
      setLocalReceipts((prev) => [res.receipt, ...prev]);
      setActiveReceipt(res.receipt);
      setSubScreen("receipt");
    } catch (err) {
      setPayError(err instanceof MobileApiError ? err.message : "Payment failed.");
    } finally {
      setPaying(false);
    }
  };

  // SCREEN 1: Fees & Payments Hub (Stitch Gradient Design)
  if (subScreen === "hub") {
    const tiles: Array<{
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      target: FeesSubScreen;
    }> = [
      { label: "Fee Summary", icon: "receipt-long", color: STITCH_COLORS.gradientStart, target: "details" },
      { label: "Pay Fees", icon: "credit-card", color: STITCH_COLORS.skyAccent, target: "pay" },
      { label: "Payment History", icon: "history", color: STITCH_COLORS.gradientStart, target: "history" },
      { label: "Fee Structure", icon: "layers", color: STITCH_COLORS.skyAccent, target: "details" },
      { label: "Receipts", icon: "download", color: STITCH_COLORS.gradientStart, target: "history" },
      { label: "Due Reminders", icon: "notifications-active", color: STITCH_COLORS.roseAccent, target: "details" },
    ];

    const nowYear = new Date().getFullYear();
    const academicYearLabel = `Academic Year : ${nowYear} – ${String(nowYear + 1).slice(-2)}`;

    return (
      <View style={{ gap: 16 }}>
        {/* Glowing Gradient Fees Hero Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.heroTitle}>Fees &amp; Payments</Text>
            <Text style={styles.heroSub}>
              View fee details, pay online and download receipts.
            </Text>
          </View>
          <MaterialIcons name="account-balance-wallet" size={36} color={STITCH_COLORS.neonCyan} />
        </LinearGradient>

        {/* 3x2 Bento Fees Modules */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => setSubScreen(t.target)}
              style={{ width: "31%", flexGrow: 1, minWidth: 96 }}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  paddingVertical: 14,
                  paddingHorizontal: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <MaterialIcons name={t.icon} size={26} color={t.color} />
                <Text
                  style={{ fontSize: 11, fontWeight: "700", color: "#0F172A", textAlign: "center" }}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        {/* Current Dues Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A" }}>Current Dues</Text>
            <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}>
              {academicYearLabel}
            </Text>
            <View
              style={{
                alignSelf: "flex-start",
                backgroundColor: totals.due > 0 ? STITCH_COLORS.roseContainer : STITCH_COLORS.emeraldContainer,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 4,
              }}
            >
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "800",
                  color: totals.due > 0 ? STITCH_COLORS.roseAccent : STITCH_COLORS.emeraldAccent,
                  fontVariant: ["tabular-nums"],
                }}
              >
                ₹ {totals.due.toLocaleString()}
              </Text>
            </View>
          </View>

          <Pressable onPress={() => setSubScreen("pay")}>
            <LinearGradient
              colors={STITCH_GRADIENTS.cta}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{
                borderRadius: 999,
                paddingHorizontal: 20,
                paddingVertical: 11,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "700" }}>Pay Now</Text>
            </LinearGradient>
          </Pressable>
        </LinearGradient>

        {/* 3-Column Paid / Due / Total Summary */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
              gap: 5,
            }}
          >
            <MaterialIcons name="check-circle" size={22} color={STITCH_COLORS.emeraldAccent} />
            <View
              style={{
                backgroundColor: STITCH_COLORS.emeraldContainer,
                borderRadius: 999,
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: STITCH_COLORS.emeraldAccent,
                  fontVariant: ["tabular-nums"],
                }}
                numberOfLines={1}
              >
                ₹ {totals.paid.toLocaleString()}
              </Text>
            </View>
            <Text style={{ fontSize: 12, color: "#334155" }}>Paid</Text>
          </LinearGradient>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
              gap: 5,
            }}
          >
            <MaterialIcons name="schedule" size={22} color={STITCH_COLORS.amberAccent} />
            <Text
              style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}
              numberOfLines={1}
            >
              ₹ {totals.due.toLocaleString()}
            </Text>
            <Text style={{ fontSize: 12, color: "#334155" }}>Due</Text>
          </LinearGradient>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 12,
              alignItems: "center",
              gap: 5,
            }}
          >
            <MaterialIcons name="layers" size={22} color={STITCH_COLORS.gradientStart} />
            <Text
              style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}
              numberOfLines={1}
            >
              ₹ {totals.total.toLocaleString()}
            </Text>
            <Text style={{ fontSize: 12, color: "#334155" }}>Total</Text>
          </LinearGradient>
        </View>
      </View>
    );
  }

  // SCREEN 2: Fee Details (Stitch Gradient Design)
  if (subScreen === "details") {
    const filtered = feeItems.filter((i) =>
      detailsTab === "ALL" ? true : i.status === detailsTab,
    );
    const nowYear = new Date().getFullYear();
    const academicYearLabel = `Academic Year : ${nowYear} – ${String(nowYear + 1).slice(-2)}`;

    const feeIconMeta = (label: string, idx: number): {
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
    } => {
      const l = label.toLowerCase();
      if (l.includes("transport") || l.includes("bus")) return { icon: "directions-bus", color: STITCH_COLORS.skyAccent };
      if (l.includes("library")) return { icon: "menu-book", color: STITCH_COLORS.gradientStart };
      if (l.includes("exam")) return { icon: "fact-check", color: STITCH_COLORS.amberAccent };
      if (l.includes("activity")) return { icon: "palette", color: STITCH_COLORS.skyAccent };
      if (l.includes("develop")) return { icon: "domain", color: STITCH_COLORS.amberAccent };
      if (l.includes("tuition") || l.includes("academic")) return { icon: "receipt-long", color: STITCH_COLORS.gradientStart };
      const palette: Array<{ icon: keyof typeof MaterialIcons.glyphMap; color: string }> = [
        { icon: "receipt-long", color: STITCH_COLORS.gradientStart },
        { icon: "fact-check", color: STITCH_COLORS.amberAccent },
        { icon: "directions-bus", color: STITCH_COLORS.skyAccent },
      ];
      return palette[idx % palette.length];
    };

    return (
      <View style={{ gap: 12 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Fee Details</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Academic Year Selector */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 999,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            paddingHorizontal: 16,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
            {academicYearLabel}
          </Text>
          <MaterialIcons name="keyboard-arrow-down" size={20} color="#334155" />
        </LinearGradient>

        {/* 3-Tab Segmented Control */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "ALL", label: "All Fees" },
              { id: "PAID", label: "Paid" },
              { id: "PENDING", label: "Pending" },
            ] as const
          ).map((t) => {
            const active = detailsTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setDetailsTab(t.id)}
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Fee Breakdown List */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            overflow: "hidden",
          }}
        >
          {filtered.length > 0 ? (
            filtered.map((item, idx) => {
              const isPaid = item.status === "PAID";
              const meta = feeIconMeta(item.label, idx);
              return (
                <View
                  key={item.id}
                  style={{
                    padding: 12,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                    <MaterialIcons name={meta.icon} size={24} color={meta.color} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                        {item.label}
                      </Text>
                      <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }}>
                        ₹ {item.amount.toLocaleString()}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      borderRadius: 999,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      backgroundColor: isPaid ? STITCH_COLORS.emeraldContainer : STITCH_COLORS.amberContainer,
                    }}
                  >
                    <MaterialIcons
                      name={isPaid ? "check-circle" : "schedule"}
                      size={14}
                      color={isPaid ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "700",
                        color: isPaid ? STITCH_COLORS.emeraldAccent : STITCH_COLORS.amberAccent,
                      }}
                    >
                      {isPaid ? "Paid" : "Pending"}
                    </Text>
                  </View>
                </View>
              );
            })
          ) : (
            <View style={{ padding: 16 }}>
              <Text style={{ fontSize: 12, color: "#334155" }}>No fee items in this category.</Text>
            </View>
          )}
        </LinearGradient>

        {/* Total Fee Card */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            paddingHorizontal: 16,
            paddingVertical: 12,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A" }}>Total Fee</Text>
          <Text style={{ fontSize: 18, fontWeight: "800", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
            ₹ {totals.total.toLocaleString()}
          </Text>
        </LinearGradient>
      </View>
    );
  }

  // SCREEN 3: Pay Fees (Stitch Gradient Design)
  if (subScreen === "pay") {
    const allSelected =
      pendingItems.length > 0 && pendingItems.every((i) => selectedFeeIds[i.id] ?? true);

    const toggleSelectAll = () => {
      const nextVal = !allSelected;
      const nextMap: Record<string, boolean> = {};
      for (const item of pendingItems) {
        nextMap[item.id] = nextVal;
      }
      setSelectedFeeIds(nextMap);
    };

    const methods: Array<{
      id: "UPI" | "CARD" | "NET_BANKING";
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      title: string;
      sub: string;
    }> = [
      {
        id: "UPI",
        icon: "qr-code-2",
        color: STITCH_COLORS.emeraldAccent,
        title: "UPI",
        sub: "Pay using Google Pay, PhonePe, etc.",
      },
      {
        id: "CARD",
        icon: "credit-card",
        color: STITCH_COLORS.skyAccent,
        title: "Debit / Credit Card",
        sub: "Visa, Mastercard, Rupay",
      },
      {
        id: "NET_BANKING",
        icon: "account-balance",
        color: STITCH_COLORS.gradientStart,
        title: "Net Banking",
        sub: "All major banks",
      },
    ];

    return (
      <View style={{ gap: 14 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Pay Fees</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Outstanding Amount Hero */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
          }}
        >
          <MaterialIcons name="account-balance-wallet" size={34} color={STITCH_COLORS.neonCyan} />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroSub}>Outstanding Amount</Text>
            <Text style={{ color: "#FFFFFF", fontSize: 26, fontWeight: "800", fontVariant: ["tabular-nums"] }}>
              ₹ {totals.due.toLocaleString()}
            </Text>
          </View>
        </LinearGradient>

        {/* Select Fee(s) to Pay */}
        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF" }}>
              Select Fee(s) to Pay
            </Text>
            {pendingItems.length > 0 ? (
              <Pressable
                onPress={toggleSelectAll}
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <View
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 5,
                    borderWidth: 1.5,
                    borderColor: STITCH_COLORS.neonCyan,
                    backgroundColor: allSelected ? STITCH_COLORS.gradientStart : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {allSelected ? <MaterialIcons name="check" size={13} color="#FFFFFF" /> : null}
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>Select All</Text>
              </Pressable>
            ) : null}
          </View>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              overflow: "hidden",
            }}
          >
            {pendingItems.length > 0 ? (
              pendingItems.map((item, idx) => {
                const checked = selectedFeeIds[item.id] ?? true;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() =>
                      setSelectedFeeIds((prev) => ({ ...prev, [item.id]: !checked }))
                    }
                    style={{
                      padding: 13,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      borderTopWidth: idx > 0 ? 1 : 0,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 6,
                          borderWidth: 1.5,
                          borderColor: checked ? STITCH_COLORS.gradientStart : "#64748B",
                          backgroundColor: checked ? STITCH_COLORS.gradientStart : "transparent",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {checked ? <MaterialIcons name="check" size={14} color="#FFFFFF" /> : null}
                      </View>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", flex: 1 }} numberOfLines={1}>
                        {item.label}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                      ₹ {item.amount.toLocaleString()}
                    </Text>
                  </Pressable>
                );
              })
            ) : (
              <View style={{ padding: 14 }}>
                <Text style={{ fontSize: 12.5, color: STITCH_COLORS.emeraldAccent, fontWeight: "700" }}>
                  All fees are paid! No outstanding dues.
                </Text>
              </View>
            )}

            <View
              style={{
                padding: 13,
                backgroundColor: "rgba(255, 255, 255, 0.42)",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                borderTopWidth: 1,
                borderTopColor: "rgba(148, 163, 184, 0.4)",
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>Amount to Pay</Text>
              <Text style={{ fontSize: 16, fontWeight: "800", color: STITCH_COLORS.gradientStart, fontVariant: ["tabular-nums"] }}>
                ₹ {selectedPayAmount.toLocaleString()}
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* Choose Payment Method */}
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFFFFF", paddingHorizontal: 4 }}>
            Choose Payment Method
          </Text>

          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              overflow: "hidden",
            }}
          >
            {methods.map((m, idx) => {
              const active = paymentMethod === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setPaymentMethod(m.id)}
                  style={{
                    padding: 13,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: 2,
                      borderColor: active ? STITCH_COLORS.gradientStart : "#64748B",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {active ? (
                      <View
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 5,
                          backgroundColor: STITCH_COLORS.gradientStart,
                        }}
                      />
                    ) : null}
                  </View>
                  <MaterialIcons name={m.icon} size={24} color={m.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>{m.title}</Text>
                    <Text style={{ fontSize: 12, color: "#334155" }}>{m.sub}</Text>
                  </View>
                </Pressable>
              );
            })}
          </LinearGradient>
        </View>

        {payError ? <Text style={styles.errorText}>{payError}</Text> : null}

        {/* Primary Pay Securely CTA */}
        <Pressable
          onPress={() => void handlePayNow()}
          disabled={paying || selectedPayAmount <= 0}
          style={{ opacity: selectedPayAmount <= 0 ? 0.55 : 1 }}
        >
          <LinearGradient
            colors={STITCH_GRADIENTS.cta}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              height: 50,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.5)",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            {paying ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <MaterialIcons name="lock" size={20} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                  Pay Securely ₹ {selectedPayAmount.toLocaleString()}
                </Text>
              </>
            )}
          </LinearGradient>
        </Pressable>
      </View>
    );
  }

  // SCREEN 4: Payment History (Stitch Gradient Design)
  if (subScreen === "history") {
    const nowYear = new Date().getFullYear();
    const academicYearLabel = `Academic Year : ${nowYear} – ${String(nowYear + 1).slice(-2)}`;
    const filteredReceipts = allReceipts.filter((r) =>
      historyTab === "ALL"
        ? true
        : historyTab === "SUCCESS"
          ? r.status !== "FAILED" && r.status !== "PENDING"
          : historyTab === "PENDING"
            ? r.status === "PENDING"
            : r.status === "FAILED",
    );

    const formatTxDate = (raw: string) => {
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
      return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    };

    return (
      <View style={{ gap: 12 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable
            onPress={() => setSubScreen("hub")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Payment History</Text>
          <View style={{ width: 38 }} />
        </View>

        {/* Academic Year Selector */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            borderRadius: 999,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            paddingHorizontal: 16,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
            {academicYearLabel}
          </Text>
          <MaterialIcons name="keyboard-arrow-down" size={20} color="#334155" />
        </LinearGradient>

        {/* 3-Tab Segmented Control */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "ALL", label: "All" },
              { id: "SUCCESS", label: "Successful" },
              { id: "FAILED", label: "Failed" },
            ] as const
          ).map((t) => {
            const active = historyTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setHistoryTab(t.id)}
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Transactions List */}
        {filteredReceipts.length > 0 ? (
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              overflow: "hidden",
            }}
          >
            {filteredReceipts.map((r, idx) => {
              const isFailed = r.status === "FAILED";
              const isPending = r.status === "PENDING";
              const iconBg = isFailed
                ? STITCH_COLORS.roseContainer
                : isPending
                  ? STITCH_COLORS.amberContainer
                  : STITCH_COLORS.emeraldContainer;
              const iconColor = isFailed
                ? STITCH_COLORS.roseAccent
                : isPending
                  ? STITCH_COLORS.amberAccent
                  : STITCH_COLORS.emeraldAccent;
              const iconName: keyof typeof MaterialIcons.glyphMap = isFailed
                ? "error"
                : isPending
                  ? "schedule"
                  : "check-circle";

              return (
                <Pressable
                  key={r.receiptNumber}
                  onPress={() => {
                    setActiveReceipt(r);
                    setSubScreen("receipt");
                  }}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        backgroundColor: iconBg,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <MaterialIcons name={iconName} size={20} color={iconColor} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                        {r.feeType}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "500",
                          color: "#334155",
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {formatTxDate(r.paidAt)}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "700",
                        color: "#0F172A",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      ₹ {r.amount.toLocaleString()}
                    </Text>
                    <MaterialIcons name="chevron-right" size={22} color="#334155" />
                  </View>
                </Pressable>
              );
            })}
          </LinearGradient>
        ) : (
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              padding: 16,
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: "#334155" }}>
              No payment transactions found.
            </Text>
          </LinearGradient>
        )}
      </View>
    );
  }

  // SCREEN 5: Payment Receipt (Stitch Gradient Design)
  const rec = activeReceipt || allReceipts[0];
  const isFailed = rec?.status === "FAILED";
  const isPending = rec?.status === "PENDING";
  const statusCircleBg = isFailed
    ? STITCH_COLORS.roseContainer
    : isPending
      ? STITCH_COLORS.amberContainer
      : STITCH_COLORS.emeraldContainer;
  const statusAccent = isFailed
    ? STITCH_COLORS.roseAccent
    : isPending
      ? STITCH_COLORS.amberAccent
      : STITCH_COLORS.emeraldAccent;
  const statusIcon: keyof typeof MaterialIcons.glyphMap = isFailed
    ? "error"
    : isPending
      ? "schedule"
      : "check-circle";
  const statusHeading = isFailed
    ? "Payment Failed"
    : isPending
      ? "Payment Pending"
      : "Payment Successful";
  const statusSub = isFailed
    ? "Your fee payment could not be completed."
    : isPending
      ? "Your fee payment is awaiting confirmation."
      : "Your fee has been paid successfully.";

  const formatReceiptDateTime = (raw?: string) => {
    if (!raw) return "—";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
    const datePart = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    const timePart = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
    return `${datePart} | ${timePart}`;
  };

  const classSectionLabel = child?.grade
    ? `${child.grade}${child.section ? ` – ${child.section}` : ""}`
    : "—";

  return (
    <View style={{ gap: 12 }}>
      {/* Contextual Header */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable
          onPress={() => setSubScreen("history")}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            borderWidth: 1,
            borderColor: "rgba(157, 77, 255, 0.45)",
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityLabel="Go back"
        >
          <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: "700", color: "#FFFFFF" }}>Payment Receipt</Text>
        <View style={{ width: 38 }} />
      </View>

      {/* White Payment Receipt Card */}
      <View
        style={{
          borderRadius: 24,
          backgroundColor: "#FFFFFF",
          borderWidth: 1,
          borderColor: "rgba(34, 211, 238, 0.4)",
          padding: 20,
          gap: 16,
          boxShadow: "0px 10px 24px rgba(15, 12, 41, 0.25)",
        }}
      >
        {/* School Brand + Status */}
        <View style={{ alignItems: "center", gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialIcons name="school" size={26} color={STITCH_COLORS.gradientStart} />
            <Text style={{ fontSize: 16, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
              {session.school.name}
            </Text>
          </View>

          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: statusCircleBg,
              alignItems: "center",
              justifyContent: "center",
              marginTop: 4,
            }}
          >
            <MaterialIcons name={statusIcon} size={30} color={statusAccent} />
          </View>

          <Text style={{ fontSize: 18, fontWeight: "700", color: statusAccent }}>
            {statusHeading}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155", textAlign: "center" }}>
            {statusSub}
          </Text>
        </View>

        {rec ? (
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
              paddingTop: 12,
              gap: 10,
            }}
          >
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155" }}>Receipt No.</Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: "#0F172A",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {rec.receiptNumber}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155" }}>Payment Date</Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: "#0F172A",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatReceiptDateTime(rec.paidAt)}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155" }}>Student Name</Text>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#0F172A" }}>
                {child?.studentName || session.user.name}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155" }}>Class / Section</Text>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#0F172A" }}>
                {classSectionLabel}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155" }}>Fee Type</Text>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#0F172A" }}>
                {rec.feeType}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155" }}>Amount Paid</Text>
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "700",
                  color: STITCH_COLORS.gradientStart,
                  fontVariant: ["tabular-nums"],
                }}
              >
                ₹ {rec.amount.toLocaleString()}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155" }}>Payment Mode</Text>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#0F172A" }}>
                {rec.paymentMode}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: "500", color: "#334155" }}>Transaction ID</Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: "#0F172A",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {rec.transactionId}
              </Text>
            </View>
          </View>
        ) : (
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: "rgba(148, 163, 184, 0.4)",
              paddingTop: 12,
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: "#334155" }}>
              No receipt available.
            </Text>
          </View>
        )}

        {/* Download & Share Actions */}
        <View style={{ paddingTop: 4, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable
            onPress={() => {
              const root = apiBaseUrl.replace(/\/+$/, "");
              const query = rec?.receiptNumber
                ? `?receipt=${encodeURIComponent(rec.receiptNumber)}`
                : "";
              void Linking.openURL(`${root}/api/school/fees/receipt/pdf${query}`).catch(() => {});
            }}
            style={{ flex: 1 }}
          >
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{
                borderRadius: 999,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                paddingVertical: 11,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <MaterialIcons name="download" size={20} color={STITCH_COLORS.gradientStart} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                Download Receipt (PDF)
              </Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() =>
              void Share.share({
                message: `Fee Receipt ${rec?.receiptNumber || ""} — ₹${rec?.amount || 0} (${session.school.name})`,
              }).catch(() => {})
            }
            accessibilityLabel="Share receipt"
          >
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="share" size={20} color={STITCH_COLORS.gradientStart} />
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#6366F1",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  heroSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 2 },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  catTile: {
    width: "31%",
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  smallIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  payNowPill: {
    backgroundColor: "#6366F1",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  kpiRow: { flexDirection: "row", gap: 8 },
  kpiBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    gap: 2,
  },
  kpiVal: { fontSize: 15, fontWeight: "900" },
  backRow: { paddingVertical: 4 },
  backText: { fontSize: 16, fontWeight: "800" },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  feeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  statusPill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  methodCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    padding: 12,
  },
  errorText: { color: "#E11D48", fontSize: 12, fontWeight: "700" },
  primaryBtn: {
    backgroundColor: "#6366F1",
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnFlex: {
    flex: 1,
    backgroundColor: "#6366F1",
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  secondaryBtnSmall: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  successCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
  },
});
