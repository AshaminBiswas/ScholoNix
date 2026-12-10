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
    const tuitionShare = totals.total > 0 ? Math.round(totals.total * 0.625) : 0;
    const transportShare = totals.total > 0 ? Math.round(totals.total * 0.25) : 0;
    const otherShare = Math.max(0, totals.total - tuitionShare - transportShare);
    const nextDueLabel = totals.due > 0 ? "Due Soon" : "All Clear";

    return (
      <View style={{ gap: 16 }}>
        {/* Apple-style Segmented Control */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            flexDirection: "row",
            borderRadius: 9999,
            padding: 4,
            gap: 4,
          }}
        >
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "history", label: "History" },
            ] as const
          ).map((item) => {
            const active = hubTab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setHubTab(item.id)}
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 8,
                  paddingHorizontal: 12,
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
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {hubTab === "overview" ? (
          <View style={{ gap: 16 }}>
            {/* Glowing Gradient Total Fees Hero Card */}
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
                <Text style={{ fontSize: 12, color: "rgba(255, 255, 255, 0.9)", fontWeight: "600" }}>
                  Total Fees (Annual)
                </Text>
                <Text
                  style={{
                    fontSize: 24,
                    fontWeight: "800",
                    color: "#FFFFFF",
                    fontVariant: ["tabular-nums"],
                    marginTop: 2,
                  }}
                >
                  ₹ {totals.total.toLocaleString()}
                </Text>
              </View>
            </LinearGradient>

            {/* Payment Summary Card */}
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
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 14,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <MaterialIcons name="check-circle" size={22} color={STITCH_COLORS.emeraldAccent} />
                  <Text style={{ fontSize: 13, color: "#334155", fontWeight: "600" }}>Paid</Text>
                </View>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  ₹ {totals.paid.toLocaleString()}
                </Text>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 14,
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <MaterialIcons name="schedule" size={22} color={STITCH_COLORS.amberAccent} />
                  <Text style={{ fontSize: 13, color: "#334155", fontWeight: "600" }}>Due</Text>
                </View>
                <View
                  style={{
                    backgroundColor: totals.due > 0 ? STITCH_COLORS.amberContainer : STITCH_COLORS.emeraldContainer,
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: totals.due > 0 ? STITCH_COLORS.amberAccent : STITCH_COLORS.emeraldAccent,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    ₹ {totals.due.toLocaleString()}
                  </Text>
                </View>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 14,
                  borderTopWidth: 1,
                  borderTopColor: "rgba(148, 163, 184, 0.4)",
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <MaterialIcons name="calendar-today" size={20} color={STITCH_COLORS.gradientStart} />
                  <Text style={{ fontSize: 13, color: "#334155", fontWeight: "600" }}>Next Due Date</Text>
                </View>
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {nextDueLabel}
                </Text>
              </View>
            </LinearGradient>

            {/* Pay Now CTA */}
            <Pressable onPress={() => setSubScreen("pay")}>
              <LinearGradient
                colors={STITCH_GRADIENTS.cta}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={{
                  height: 48,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.5)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "700" }}>
                  Pay Now
                </Text>
              </LinearGradient>
            </Pressable>

            {/* Fee Breakdown */}
            <View style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>Fee Breakdown</Text>
                <Pressable onPress={() => setSubScreen("details")}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: STITCH_COLORS.neonCyan }}>
                    Full Details ›
                  </Text>
                </Pressable>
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
                <Pressable
                  onPress={() => setSubScreen("details")}
                  style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14 }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <MaterialIcons name="school" size={22} color={STITCH_COLORS.gradientStart} />
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>Tuition Fee</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                    ₹ {tuitionShare.toLocaleString()}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setSubScreen("details")}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: 14,
                    borderTopWidth: 1,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <MaterialIcons name="directions-bus" size={22} color={STITCH_COLORS.skyAccent} />
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>Transport Fee</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                    ₹ {transportShare.toLocaleString()}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setSubScreen("details")}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: 14,
                    borderTopWidth: 1,
                    borderTopColor: "rgba(148, 163, 184, 0.4)",
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <MaterialIcons name="layers" size={22} color={STITCH_COLORS.emeraldAccent} />
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>Other Fee</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                    ₹ {otherShare.toLocaleString()}
                  </Text>
                </Pressable>
              </LinearGradient>
            </View>
          </View>
        ) : (
          /* History Tab */
          <View style={{ gap: 12 }}>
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
              {allReceipts.length > 0 ? (
                allReceipts.map((r, idx) => (
                  <Pressable
                    key={`${r.receiptNumber}-${idx}`}
                    onPress={() => {
                      setActiveReceipt(r);
                      setSubScreen("receipt");
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: 14,
                      borderTopWidth: idx > 0 ? 1 : 0,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }} numberOfLines={1}>
                        {r.feeType || r.receiptNumber}
                      </Text>
                      <Text style={{ fontSize: 12, color: "#334155", fontVariant: ["tabular-nums"] }} numberOfLines={1}>
                        {r.paidAt} • #{r.transactionId}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "700",
                        color: STITCH_COLORS.emeraldAccent,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      ₹ {r.amount.toLocaleString()}
                    </Text>
                  </Pressable>
                ))
              ) : (
                <View style={{ padding: 16 }}>
                  <Text style={{ fontSize: 12, color: "#334155" }}>No payment receipts recorded yet.</Text>
                </View>
              )}
            </LinearGradient>

            <Pressable onPress={() => setSubScreen("history")} style={{ alignSelf: "flex-end" }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.neonCyan }}>
                Filter All Transactions ›
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 2: Fee Details
  if (subScreen === "details") {
    const filtered = feeItems.filter((i) =>
      detailsTab === "ALL" ? true : i.status === detailsTab,
    );
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Fee Details</Text>
        </Pressable>

        <View style={styles.segmentRow}>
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
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filtered.length > 0 ? (
          filtered.map((item) => (
            <View
              key={item.id}
              style={[styles.feeCard, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 18 }}>{item.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{item.label}</Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  ₹ {item.amount.toLocaleString()}
                </Text>
              </View>
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor:
                      item.status === "PAID"
                        ? isDark
                          ? "#064E3B"
                          : "#DCFCE7"
                        : isDark
                          ? "#451A03"
                          : "#FEF3C7",
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "800",
                    color: item.status === "PAID" ? "#10B981" : "#D97706",
                  }}
                >
                  {item.status === "PAID" ? "Paid" : "Pending"}
                </Text>
              </View>
            </View>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>No fee items in this category.</Text>
          </View>
        )}

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Total Fee</Text>
            <Text style={[styles.sectionTitle, { color: "#6366F1" }]}>
              ₹ {totals.total.toLocaleString()}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  // SCREEN 3: Pay Fees
  if (subScreen === "pay") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Pay Fees</Text>
        </Pressable>

        <View style={styles.heroCard}>
          <Text style={{ fontSize: 28 }}>🪙</Text>
          <View>
            <Text style={styles.heroSub}>Outstanding Amount</Text>
            <Text style={{ color: "#FFFFFF", fontSize: 24, fontWeight: "900" }}>
              ₹ {totals.due.toLocaleString()}
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Select Fee(s) to Pay</Text>
          {pendingItems.length > 0 ? (
            pendingItems.map((item) => {
              const checked = selectedFeeIds[item.id] ?? true;
              return (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    setSelectedFeeIds((prev) => ({ ...prev, [item.id]: !checked }))
                  }
                  style={[styles.listRow, { borderTopColor: border }]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: checked ? "#6366F1" : border,
                        backgroundColor: checked ? "#6366F1" : "transparent",
                      },
                    ]}
                  >
                    {checked ? <Text style={{ color: "#FFFFFF", fontSize: 10 }}>✓</Text> : null}
                  </View>
                  <Text style={[styles.itemTitle, { color: textPrimary, flex: 1 }]}>
                    {item.label}
                  </Text>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    ₹ {item.amount.toLocaleString()}
                  </Text>
                </Pressable>
              );
            })
          ) : (
            <Text style={[styles.itemSub, { color: "#10B981", fontWeight: "700" }]}>
              All fees are paid! No outstanding dues.
            </Text>
          )}
          <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: border, paddingTop: 8 }]}>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>Amount to Pay</Text>
            <Text style={[styles.sectionTitle, { color: "#6366F1" }]}>
              ₹ {selectedPayAmount.toLocaleString()}
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>Choose Payment Method</Text>
          {(
            [
              { id: "UPI" as const, icon: "📱", title: "UPI", sub: "Google Pay, PhonePe, Paytm" },
              { id: "CARD" as const, icon: "💳", title: "Debit / Credit Card", sub: "Visa, Mastercard, RuPay" },
              { id: "NET_BANKING" as const, icon: "🏦", title: "Net Banking", sub: "All major banks" },
              { id: "WALLET" as const, icon: "👛", title: "Wallet", sub: "Paytm, Amazon Pay" },
            ] as const
          ).map((m) => {
            const active = paymentMethod === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => setPaymentMethod(m.id)}
                style={[
                  styles.methodCard,
                  {
                    backgroundColor: subCard,
                    borderColor: active ? "#6366F1" : border,
                    borderWidth: active ? 1.5 : 1,
                  },
                ]}
              >
                <Text style={{ fontSize: 20 }}>{m.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>{m.title}</Text>
                  <Text style={[styles.itemSub, { color: textMuted }]}>{m.sub}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {payError ? <Text style={styles.errorText}>{payError}</Text> : null}

        <Pressable
          onPress={() => void handlePayNow()}
          disabled={paying || selectedPayAmount <= 0}
          style={[styles.primaryBtn, { opacity: selectedPayAmount <= 0 ? 0.5 : 1 }]}
        >
          {paying ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>
              🔒  Pay Securely ₹ {selectedPayAmount.toLocaleString()}
            </Text>
          )}
        </Pressable>
      </View>
    );
  }

  // SCREEN 4: Payment History
  if (subScreen === "history") {
    const filteredReceipts = allReceipts.filter((r) =>
      historyTab === "ALL"
        ? true
        : historyTab === "SUCCESS"
          ? r.status !== "FAILED" && r.status !== "PENDING"
          : historyTab === "PENDING"
            ? r.status === "PENDING"
            : r.status === "FAILED",
    );
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Payment History</Text>
        </Pressable>

        <View style={styles.segmentRow}>
          {(
            [
              { id: "ALL", label: "All" },
              { id: "SUCCESS", label: "Successful" },
              { id: "PENDING", label: "Pending" },
              { id: "FAILED", label: "Failed" },
            ] as const
          ).map((t) => {
            const active = historyTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setHistoryTab(t.id)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filteredReceipts.length > 0 ? (
          filteredReceipts.map((r) => (
            <Pressable
              key={r.receiptNumber}
              onPress={() => {
                setActiveReceipt(r);
                setSubScreen("receipt");
              }}
              style={[styles.feeCard, { backgroundColor: card, borderColor: border }]}
            >
              <Text style={{ fontSize: 20 }}>✅</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{r.feeType}</Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>{r.paidAt.slice(0, 10)}</Text>
              </View>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                ₹ {r.amount.toLocaleString()}
              </Text>
              <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
            </Pressable>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>No payment transactions found.</Text>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 5: Payment Receipt
  const rec = activeReceipt || allReceipts[0];
  return (
    <View style={{ gap: 12 }}>
      <Pressable onPress={() => setSubScreen("history")} style={styles.backRow}>
        <Text style={[styles.backText, { color: textPrimary }]}>← Payment Receipt</Text>
      </Pressable>

      <View style={[styles.card, { backgroundColor: card, borderColor: border, alignItems: "center" }]}>
        <Text style={[styles.sectionTitle, { color: "#6366F1" }]}>{session.school.name}</Text>
        <View style={styles.successCircle}>
          <Text style={{ fontSize: 26, color: "#FFFFFF" }}>✓</Text>
        </View>
        <Text style={[styles.sectionTitle, { color: "#10B981", fontSize: 17 }]}>
          Payment Successful
        </Text>
        <Text style={[styles.itemSub, { color: textMuted }]}>
          Your fee has been paid successfully.
        </Text>

        {rec ? (
          <View style={{ width: "100%", gap: 8, marginTop: 8 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Receipt No.</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{rec.receiptNumber}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Student Name</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                {child?.studentName || session.user.name}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Fee Type</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{rec.feeType}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Amount Paid</Text>
              <Text style={[styles.itemTitle, { color: "#10B981" }]}>
                ₹ {rec.amount.toLocaleString()}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Payment Mode</Text>
              <Text style={[styles.itemTitle, { color: textPrimary }]}>{rec.paymentMode}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.itemSub, { color: textMuted }]}>Transaction ID</Text>
              <Text style={[styles.itemSub, { color: textPrimary, fontWeight: "700" }]}>
                {rec.transactionId}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={[styles.segmentRow, { width: "100%", marginTop: 8 }]}>
          <Pressable
            onPress={() => {
              const root = apiBaseUrl.replace(/\/+$/, "");
              void Linking.openURL(`${root}/api/school/fees/receipt/pdf`).catch(() => {});
            }}
            style={styles.primaryBtnFlex}
          >
            <Text style={styles.primaryBtnText}>⬇️ Download Receipt (PDF)</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              void Share.share({
                message: `Fee Receipt ${rec?.receiptNumber || ""} — ₹${rec?.amount || 0} (${session.school.name})`,
              }).catch(() => {})
            }
            style={[styles.secondaryBtnSmall, { borderColor: border, backgroundColor: subCard }]}
          >
            <Text style={{ fontSize: 16 }}>🔗</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => setSubScreen("history")}
          style={[
            styles.segmentBtn,
            { width: "100%", borderColor: border, backgroundColor: subCard, marginTop: 4 },
          ]}
        >
          <Text style={{ fontSize: 13, fontWeight: "700", color: textPrimary }}>
            🕒 View Payment History
          </Text>
        </Pressable>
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
