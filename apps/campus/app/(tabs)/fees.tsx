import React, { useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CreditCard, Receipt } from "lucide-react-native";
import {
  formatInrFromPaise,
  isModuleEnabled,
  RADII,
  SPACING,
  TYPOGRAPHY,
} from "@scholonix/mobile-shared";
import {
  AppCard,
  ErrorBanner,
  LoadingSkeleton,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StatusBadge,
  TopHeaderBar,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusFeesScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const entitlements = useCampusSessionStore((s) => s.entitlements);
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const feeQuery = useQuery({
    queryKey: ["campus-fees", activeRole, selectedChildId],
    enabled: activeRole === "PARENT" || activeRole === "STUDENT",
    queryFn: async () => {
      const client = getClient();
      if (activeRole === "PARENT") {
        const res = await client.getParentPortal(selectedChildId ?? undefined);
        return {
          studentId: res.selectedChild?.id ?? selectedChildId ?? undefined,
          feeSummary: res.feeSummary,
        };
      }
      const res = await client.getStudentPortal();
      return {
        studentId: res.student?.id,
        feeSummary: res.feeSummary,
      };
    },
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      const outstandingPaise = feeQuery.data?.feeSummary.outstandingPaise ?? 0;
      const amountRupees = Math.round(outstandingPaise / 100);
      return getClient().initiateFeePayment({
        studentId: feeQuery.data?.studentId,
        feeLabels: ["School Fee Dues"],
        amount: amountRupees,
        paymentMethod: "UPI",
        idempotencyKey: `mob_upi_${feeQuery.data?.studentId || "self"}_${outstandingPaise}_${Math.floor(Date.now() / 60000)}`,
      });
    },
    onSuccess: async (res) => {
      setStatusMessage(res.message ?? t("campus.paymentPendingTitle"));
      if (res.checkout?.upiUri) {
        const supported = await Linking.canOpenURL(res.checkout.upiUri).catch(() => false);
        if (supported) {
          await Linking.openURL(res.checkout.upiUri);
        }
      }
    },
  });

  if (activeRole === "TEACHER") {
    return (
      <ScreenScaffold>
        <TopHeaderBar title={t("tabs.fees")} />
        <AppCard>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {t("campus.teachersHiddenFees")}
          </Text>
        </AppCard>
      </ScreenScaffold>
    );
  }

  if (!isModuleEnabled(entitlements, "feeLedgers")) {
    return (
      <ScreenScaffold>
        <TopHeaderBar title={t("tabs.fees")} />
        <AppCard>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {t("campus.moduleLocked", { plan: entitlements?.planName ?? "ESSENTIAL" })}
          </Text>
        </AppCard>
      </ScreenScaffold>
    );
  }

  const summary = feeQuery.data?.feeSummary;

  return (
    <ScreenScaffold>
      <TopHeaderBar title={t("campus.feesTitle")} />
      <OfflineBanner />

      {feeQuery.isLoading ? <LoadingSkeleton /> : null}
      {feeQuery.isError ? (
        <ErrorBanner
          message={feeQuery.error instanceof Error ? feeQuery.error.message : t("common.retry")}
          onRetry={() => void feeQuery.refetch()}
        />
      ) : null}

      {summary ? (
        <View style={styles.stack}>
          <AppCard style={{ backgroundColor: colors.brandSoftBg, borderColor: colors.brandSoftBorder }}>
            <View style={styles.rowBetween}>
              <View style={styles.iconRow}>
                <CreditCard size={18} color={colors.brandAccent} />
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  {t("campus.outstanding")}
                </Text>
              </View>
              <StatusBadge
                label={summary.outstandingPaise === 0 ? "PAID" : "DUE"}
                tone={summary.outstandingPaise === 0 ? "success" : "warning"}
              />
            </View>
            <Text style={[styles.amountHero, { color: colors.textPrimary }]}>
              {formatInrFromPaise(summary.outstandingPaise)}
            </Text>
            <Text style={[styles.caption, { color: colors.textMuted }]}>
              {t("campus.totalPaid")}: {formatInrFromPaise(summary.paidPaise)}
            </Text>

            {summary.outstandingPaise > 0 ? (
              <PrimaryButton
                label={t("campus.payWithUpi")}
                onPress={() => payMutation.mutate()}
                loading={payMutation.isPending}
              />
            ) : null}

            {statusMessage ? (
              <View style={[styles.infoBox, { backgroundColor: colors.infoBg }]}>
                <Text style={[styles.caption, { color: colors.infoText }]}>{statusMessage}</Text>
              </View>
            ) : null}

            {payMutation.isError ? (
              <Text style={[styles.caption, { color: colors.dangerText }]}>
                {payMutation.error instanceof Error
                  ? payMutation.error.message
                  : t("common.retry")}
              </Text>
            ) : null}
          </AppCard>

          <AppCard>
            <View style={styles.iconRow}>
              <Receipt size={17} color={colors.successText} />
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t("campus.recentReceipts")} ({summary.recentReceipts.length})
              </Text>
            </View>
            {summary.recentReceipts.length === 0 ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                {t("common.noData")}
              </Text>
            ) : (
              summary.recentReceipts.map((r) => (
                <View
                  key={r.id}
                  style={[
                    styles.receiptRow,
                    { backgroundColor: colors.backgroundSecondary, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.receiptTitle, { color: colors.textPrimary }]}>
                      {r.receiptNumber} · {r.feeHead}
                    </Text>
                    <Text style={[styles.caption, { color: colors.textMuted }]}>
                      {r.paymentDate.slice(0, 10)} · {r.paymentMode}
                    </Text>
                  </View>
                  <Text style={[styles.receiptAmount, { color: colors.successText }]}>
                    {formatInrFromPaise(r.amountPaise)}
                  </Text>
                </View>
              ))
            )}
          </AppCard>
        </View>
      ) : null}
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  label: { fontSize: TYPOGRAPHY.captionSize, fontWeight: "700" },
  amountHero: { fontSize: 28, fontWeight: "900" },
  title: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  body: { fontSize: TYPOGRAPHY.bodySize },
  caption: { fontSize: TYPOGRAPHY.captionSize },
  infoBox: { borderRadius: RADII.input, padding: SPACING.md },
  receiptRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: RADII.input,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  receiptTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  receiptAmount: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "800" },
});
