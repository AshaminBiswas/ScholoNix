import React, { useRef } from "react";
import { Linking, Platform, Share, StyleSheet, Text } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useIsFocused, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  buildFeePdf,
  isModuleEnabled,
  TYPOGRAPHY,
  type BuildFeePdfInput,
  type PortalFeeSummary,
} from "@scholonix/mobile-shared";
import { FeesView, type FeesPayRequest } from "@scholonix/mobile-ui";
import { AppCard, OfflineBanner, ScreenScaffold, TopHeaderBar } from "../../src/components/ui";
import { writeCacheJson } from "../../src/lib/storage";
import {
  getCampusPortalCacheKey,
  invalidateCampusPortalQueries,
  useCampusPortalQuery,
  type CampusPortalResult,
} from "../../src/lib/use-campus-portal";
import { useAppTheme } from "../../src/providers/app-providers";
import { useCampusSessionStore } from "../../src/stores/session-store";

export default function CampusFeesScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { colors, mode } = useAppTheme();
  const queryClient = useQueryClient();

  const userId = useCampusSessionStore((s) => s.user?.id ?? null);
  const activeRole = useCampusSessionStore((s) => s.activeCampusRole());
  const entitlements = useCampusSessionStore((s) => s.entitlements);
  const locale = useCampusSessionStore((s) => s.locale);
  const school = useCampusSessionStore((s) => s.school);
  const selectedChildId = useCampusSessionStore((s) => s.selectedChildId);
  const setSelectedChildId = useCampusSessionStore((s) => s.setSelectedChildId);
  const getClient = useCampusSessionStore((s) => s.getClient);
  const payAttemptNonceRef = useRef(0);

  const portalQuery = useCampusPortalQuery();
  const res = portalQuery.data;
  const isParent = res?.role === "PARENT";
  const selectedChild =
    res?.role === "PARENT"
      ? res.payload.selectedChild
      : res?.role === "STUDENT"
        ? res.payload.student
        : null;
  const childrenList =
    res?.role === "PARENT"
      ? res.payload.children.map((w) => ({
          studentId: w.studentId,
          studentName: w.studentName,
          grade: w.grade,
          section: w.section,
        }))
      : [];
  const feeSummary = res && res.role !== "TEACHER" ? res.payload.feeSummary : null;
  const activeStudentId = selectedChild?.id ?? selectedChildId ?? undefined;

  const applyFreshFeeSummary = React.useCallback(
    (nextSummary?: PortalFeeSummary) => {
      if (!nextSummary) return;
      const queryKey = ["campus-portal", userId, activeRole, selectedChildId] as const;
      const nextCached = queryClient.setQueryData<CampusPortalResult>(queryKey, (prev) => {
        if (!prev || prev.role === "TEACHER") return prev;
        const mergedSummary: PortalFeeSummary = {
          ...nextSummary,
          feeStructures: nextSummary.feeStructures ?? prev.payload.feeSummary.feeStructures,
          paymentConfig: nextSummary.paymentConfig ?? prev.payload.feeSummary.paymentConfig,
        };
        if (prev.role === "PARENT") {
          return {
            role: "PARENT",
            payload: {
              ...prev.payload,
              feeSummary: mergedSummary,
            },
          };
        }
        return {
          role: "STUDENT",
          payload: {
            ...prev.payload,
            feeSummary: mergedSummary,
          },
        };
      });
      if (nextCached) {
        const diskKey = getCampusPortalCacheKey({ userId, activeRole, selectedChildId });
        void writeCacheJson(diskKey, nextCached);
      }
    },
    [activeRole, queryClient, selectedChildId, userId],
  );

  const payMutation = useMutation({
    mutationFn: async (request: FeesPayRequest) => {
      payAttemptNonceRef.current += 1;
      const attemptKey = `mob_fee_${activeStudentId || "self"}_${request.amountPaise}_${Date.now()}_${payAttemptNonceRef.current}`;
      return getClient().initiateFeePayment({
        studentId: activeStudentId,
        feeLabels: request.feeLabels,
        assignmentIds: request.assignmentIds,
        categories: request.categories,
        amountPaise: request.amountPaise,
        amount: Math.max(1, Math.round(request.amountPaise / 100)),
        paymentMethod: request.paymentMethod,
        idempotencyKey: attemptKey,
      });
    },
    onSuccess: async (payRes) => {
      applyFreshFeeSummary(payRes.feeSummary);
      if (payRes.status === "PENDING_GATEWAY_CONFIRMATION" && payRes.checkout?.upiUri) {
        const supported = await Linking.canOpenURL(payRes.checkout.upiUri).catch(() => false);
        if (supported) {
          await Linking.openURL(payRes.checkout.upiUri).catch(() => undefined);
        }
      }
      void invalidateCampusPortalQueries(queryClient);
    },
  });

  const confirmUtrMutation = useMutation({
    mutationFn: async (params: { orderId: string; utr: string }) => {
      return getClient().confirmFeeOrderUtr(params.orderId, params.utr);
    },
    onSuccess: (res) => {
      applyFreshFeeSummary(res.feeSummary);
      void invalidateCampusPortalQueries(queryClient);
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: async (params: { orderId: string; reason?: string }) => {
      return getClient().cancelFeeOrder(params.orderId, params.reason);
    },
    onSuccess: (res) => {
      applyFreshFeeSummary(res.feeSummary);
      void invalidateCampusPortalQueries(queryClient);
    },
  });

  const handleDownloadPdf = async (input: BuildFeePdfInput, suggestedFileName: string) => {
    const pdfContent = buildFeePdf(input);
    const filename = suggestedFileName.replace(/[^a-zA-Z0-9._-]+/g, "_");

    if (Platform.OS === "web" && typeof document !== "undefined") {
      const blob = new Blob([pdfContent], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return;
    }

    try {
      const file = new File(Paths.cache, filename);
      if (!file.exists) {
        file.create({ intermediates: true, overwrite: true });
      }
      file.writeSync(pdfContent);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(file.uri, {
          mimeType: "application/pdf",
          dialogTitle: filename,
          UTI: "com.adobe.pdf",
        });
        return;
      }
    } catch {
      // Fall back to Share summary if native file share fails
    }

    await Share.share({
      title: input.documentTitle,
      message: `${input.schoolName || "ScholoNix"} | ${input.documentTitle} — ${input.studentName} (${input.summaryRightTop} | ${input.summaryRightBottom})`,
    });
  };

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
        <OfflineBanner />
        <AppCard>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {t("campus.moduleLocked", { plan: entitlements?.planName ?? "ESSENTIAL" })}
          </Text>
        </AppCard>
      </ScreenScaffold>
    );
  }

  return (
    <FeesView
      mode={mode}
      locale={locale}
      school={school}
      selectedChild={selectedChild}
      childrenList={childrenList}
      selectedChildId={selectedChildId}
      feeSummary={feeSummary}
      loading={portalQuery.isLoading && !portalQuery.data}
      refreshing={portalQuery.isRefetching}
      paying={payMutation.isPending}
      paymentError={
        payMutation.isError && payMutation.error instanceof Error
          ? payMutation.error.message
          : payMutation.isError
            ? t("common.retry")
            : null
      }
      errorMessage={
        portalQuery.isError && portalQuery.error instanceof Error
          ? portalQuery.error.message
          : portalQuery.isError
            ? t("common.retry")
            : null
      }
      onRefresh={() => void portalQuery.refetch()}
      onSelectChild={isParent ? (id) => setSelectedChildId(id) : undefined}
      onViewProfile={() => router.push("/(tabs)/more")}
      onPayDue={async (req) => {
        const result = await payMutation.mutateAsync(req);
        return {
          status: result.status,
          order: result.order,
          checkout: result.checkout ?? undefined,
          message: result.message,
          receipt: result.receipt,
        };
      }}
      submittingUtr={confirmUtrMutation.isPending}
      utrError={
        confirmUtrMutation.isError && confirmUtrMutation.error instanceof Error
          ? confirmUtrMutation.error.message
          : null
      }
      cancellingOrder={cancelOrderMutation.isPending}
      onConfirmUtr={async (orderId, utr) => {
        const result = await confirmUtrMutation.mutateAsync({ orderId, utr });
        return {
          settled: result.settled,
          order: result.order,
          message: result.message,
        };
      }}
      onCancelOrder={async (orderId, reason) => {
        const result = await cancelOrderMutation.mutateAsync({ orderId, reason });
        return {
          order: result.order,
          message: result.message,
        };
      }}
      onOpenUpiUrl={async (upiUri) => {
        const supported = await Linking.canOpenURL(upiUri).catch(() => false);
        if (!supported) return false;
        await Linking.openURL(upiUri).catch(() => undefined);
        return true;
      }}
      onDownloadPdf={handleDownloadPdf}
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/(tabs)");
        }
      }}
      isFocused={isFocused}
    />
  );
}

const styles = StyleSheet.create({
  body: { fontSize: TYPOGRAPHY.bodySize },
});
