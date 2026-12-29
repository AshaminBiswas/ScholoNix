import React, { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, Share, StyleSheet, Text } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useIsFocused, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  buildFeePdf,
  isModuleEnabled,
  MobileApiError,
  TYPOGRAPHY,
  type BuildFeePdfInput,
  type MobileFeePayResponse,
  type PortalFeePaymentOrderItem,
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
  const baseUrl = useCampusSessionStore((s) => s.baseUrl);
  const authToken = useCampusSessionStore((s) => s.token);
  const getClient = useCampusSessionStore((s) => s.getClient);
  const payAttemptNonceRef = useRef(0);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);

  const openUpiIntentUrl = React.useCallback(async (upiUri: string): Promise<boolean> => {
    if (!upiUri || !upiUri.trim()) return false;
    if (Platform.OS === "web") {
      const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
      const isMobileWeb = /Android|iPhone|iPad|iPod/i.test(ua);
      if (!isMobileWeb) return false;
      try {
        await Linking.openURL(upiUri);
        return true;
      } catch {
        return false;
      }
    }
    try {
      // Do not gate behind Linking.canOpenURL on Android 11+, where package visibility
      // filters custom schemes like upi:// even when UPI apps are installed.
      await Linking.openURL(upiUri);
      return true;
    } catch {
      return false;
    }
  }, []);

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
    mutationFn: async (request: FeesPayRequest): Promise<MobileFeePayResponse> => {
      payAttemptNonceRef.current += 1;
      const attemptKey = `mob_fee_${activeStudentId || "self"}_${request.amountPaise}_${Date.now()}_${payAttemptNonceRef.current}`;
      try {
        return await getClient().initiateFeePayment({
          studentId: activeStudentId,
          feeLabels: request.feeLabels,
          assignmentIds: request.assignmentIds,
          categories: request.categories,
          amountPaise: request.amountPaise,
          amount: Math.max(1, Math.round(request.amountPaise / 100)),
          paymentMethod: "UPI",
          idempotencyKey: attemptKey,
        });
      } catch (err) {
        if (err instanceof MobileApiError && err.code === "ORDER_ALREADY_PENDING") {
          const existing = (err.details as { existingOrder?: PortalFeePaymentOrderItem } | undefined)
            ?.existingOrder;
          if (existing) {
            const statusRes = await getClient()
              .getFeeOrderStatus(existing.orderId)
              .catch(() => null);
            const resolvedOrder = statusRes?.order ?? existing;
            if (
              resolvedOrder.status === "INITIATED" ||
              resolvedOrder.status === "AWAITING_VERIFICATION"
            ) {
              return {
                success: true,
                status: "PENDING_GATEWAY_CONFIRMATION",
                orderId: resolvedOrder.orderId,
                order: resolvedOrder,
                amountPaise: resolvedOrder.amountPaise,
                studentId: resolvedOrder.studentId,
                paymentMethod: "UPI",
                checkout:
                  resolvedOrder.upiUri && resolvedOrder.receiverUpiId
                    ? {
                        orderId: resolvedOrder.orderId,
                        amountPaise: resolvedOrder.amountPaise,
                        amountRupees: Math.max(1, Math.round(resolvedOrder.amountPaise / 100)),
                        upiUri: resolvedOrder.upiUri,
                        vpa: resolvedOrder.receiverUpiId,
                        merchantName: resolvedOrder.receiverName || school?.name || "ScholoNix",
                      }
                    : undefined,
                feeSummary: statusRes?.feeSummary,
                message:
                  resolvedOrder.status === "AWAITING_VERIFICATION"
                    ? "UTR already submitted and awaiting school verification."
                    : "Resumed your in-progress UPI payment order.",
              };
            }
          }
        }
        throw err;
      }
    },
    onSuccess: async (payRes) => {
      applyFreshFeeSummary(payRes.feeSummary);
      if (payRes.order?.orderId) {
        setTrackedOrderId(payRes.order.orderId);
      }
      if (payRes.status === "PENDING_GATEWAY_CONFIRMATION" && payRes.checkout?.upiUri) {
        await openUpiIntentUrl(payRes.checkout.upiUri);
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
      if (res.settled || res.order.status === "PAID") {
        setTrackedOrderId(null);
      }
      void invalidateCampusPortalQueries(queryClient);
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: async (params: { orderId: string; reason?: string }) => {
      return getClient().cancelFeeOrder(params.orderId, params.reason);
    },
    onSuccess: (res) => {
      applyFreshFeeSummary(res.feeSummary);
      setTrackedOrderId(null);
      void invalidateCampusPortalQueries(queryClient);
    },
  });

  const syncOrderAndPortalNow = React.useCallback(
    async (orderIdToCheck: string | null) => {
      if (!orderIdToCheck) return;
      try {
        const statusRes = await getClient().getFeeOrderStatus(orderIdToCheck);
        const currentOrder = feeSummary?.pendingOrders?.find(
          (o) => o.orderId === orderIdToCheck,
        );
        const hasChanged =
          !currentOrder ||
          currentOrder.status !== statusRes.order.status ||
          currentOrder.submittedUtr !== statusRes.order.submittedUtr ||
          currentOrder.receiptNumber !== statusRes.order.receiptNumber ||
          currentOrder.failureReason !== statusRes.order.failureReason;

        if (hasChanged) {
          applyFreshFeeSummary(statusRes.feeSummary);
          if (statusRes.order.status === "PAID") {
            setTrackedOrderId(null);
            void invalidateCampusPortalQueries(queryClient);
          } else if (
            statusRes.order.status === "CANCELLED" ||
            statusRes.order.status === "EXPIRED"
          ) {
            setTrackedOrderId(null);
          }
        }
      } catch {
        // Ignore transient offline sync checks
      }
    },
    [applyFreshFeeSummary, feeSummary?.pendingOrders, getClient, queryClient],
  );

  // Auto-check active order once when returning to foreground from external UPI app (GPay / PhonePe / Paytm)
  useEffect(() => {
    if (!isFocused || !trackedOrderId) return;
    let lastState = AppState.currentState;
    let resumeTimer: ReturnType<typeof setTimeout> | null = null;
    const sub = AppState.addEventListener("change", (nextState) => {
      const returnedToForeground =
        (lastState === "background" || lastState === "inactive") && nextState === "active";
      lastState = nextState;
      if (returnedToForeground) {
        if (resumeTimer) clearTimeout(resumeTimer);
        resumeTimer = setTimeout(() => {
          resumeTimer = null;
          void syncOrderAndPortalNow(trackedOrderId);
        }, 0);
      }
    });
    return () => {
      sub.remove();
      if (resumeTimer) clearTimeout(resumeTimer);
    };
  }, [isFocused, syncOrderAndPortalNow, trackedOrderId]);

  // Poll only while user actively has a payment order modal open
  useEffect(() => {
    if (!isFocused || !trackedOrderId) return;
    const timer = setInterval(() => {
      void syncOrderAndPortalNow(trackedOrderId);
    }, 5000);
    return () => clearInterval(timer);
  }, [isFocused, syncOrderAndPortalNow, trackedOrderId]);

  const handleManualRefresh = React.useCallback(async () => {
    setManualRefreshing(true);
    try {
      await portalQuery.refetch();
    } finally {
      setManualRefreshing(false);
    }
  }, [portalQuery]);

  const handleDownloadPdf = async (input: BuildFeePdfInput, suggestedFileName: string) => {
    const filename = suggestedFileName.replace(/[^a-zA-Z0-9._-]+/g, "_");
    const receiptMatch = /Receipt:\s*([A-Za-z0-9_-]+)/i.exec(input.summaryRightTop || "");
    const receiptNumber = receiptMatch?.[1]?.trim() || "";

    // Prefer the authoritative pre-generated server/R2-cached Official Receipt PDF
    if (receiptNumber && authToken && baseUrl) {
      try {
        const cleanBase = baseUrl.replace(/\/+$/, "");
        const metaRes = await fetch(
          `${cleanBase}/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(receiptNumber)}&format=json&disposition=attachment`,
          {
            headers: { Authorization: `Bearer ${authToken}` },
          },
        );
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as {
            signedUrl?: string | null;
            downloadUrl?: string;
            filename?: string;
          };
          const targetUrl =
            meta.signedUrl ||
            (meta.downloadUrl
              ? `${cleanBase}${meta.downloadUrl.startsWith("/") ? "" : "/"}${meta.downloadUrl}`
              : "");
          const safeFile = (meta.filename || filename).replace(/[^a-zA-Z0-9._-]+/g, "_");

          if (targetUrl) {
            if (Platform.OS === "web" && typeof document !== "undefined") {
              if (meta.signedUrl) {
                const anchor = document.createElement("a");
                anchor.href = meta.signedUrl;
                anchor.download = safeFile;
                anchor.rel = "noopener noreferrer";
                document.body.appendChild(anchor);
                anchor.click();
                document.body.removeChild(anchor);
                return;
              }
              const pdfRes = await fetch(targetUrl, {
                headers: { Authorization: `Bearer ${authToken}` },
              });
              if (pdfRes.ok) {
                const blob = await pdfRes.blob();
                const objUrl = URL.createObjectURL(blob);
                const anchor = document.createElement("a");
                anchor.href = objUrl;
                anchor.download = safeFile;
                document.body.appendChild(anchor);
                anchor.click();
                document.body.removeChild(anchor);
                setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
                return;
              }
            } else {
              const pdfRes = await fetch(
                targetUrl,
                meta.signedUrl ? undefined : { headers: { Authorization: `Bearer ${authToken}` } },
              );
              if (pdfRes.ok) {
                const bytes = new Uint8Array(await pdfRes.arrayBuffer());
                const file = new File(Paths.cache, safeFile);
                if (!file.exists) {
                  file.create({ intermediates: true, overwrite: true });
                }
                file.writeSync(bytes);
                const canShare = await Sharing.isAvailableAsync();
                if (canShare) {
                  await Sharing.shareAsync(file.uri, {
                    mimeType: "application/pdf",
                    dialogTitle: safeFile,
                    UTI: "com.adobe.pdf",
                  });
                  return;
                }
              }
            }
          }
        }
      } catch {
        // Offline or transient network error — fall back cleanly to local PDF below
      }
    }

    const pdfContent = buildFeePdf(input);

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
      refreshing={manualRefreshing}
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
      onRefresh={() => void handleManualRefresh()}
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
        return openUpiIntentUrl(upiUri);
      }}
      onResetPaymentError={() => {
        payMutation.reset();
        confirmUtrMutation.reset();
        cancelOrderMutation.reset();
      }}
      onActiveOrderChange={(orderId) => setTrackedOrderId(orderId)}
      onFetchOrderCheckout={async (orderId) => {
        const res = await getClient().getFeeOrderStatus(orderId);
        return res.checkout ?? null;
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
