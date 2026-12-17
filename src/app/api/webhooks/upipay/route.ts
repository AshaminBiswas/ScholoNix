import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { AuthenticationError, NotFoundError, ValidationError, toErrorResponse } from "@/lib/errors";
import { billingLifecycleRepository } from "@/server/platform/billing-lifecycle-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { verifyUpiPayWebhookSignature } from "@/server/payments/upipay-gateway";
import { feesService } from "@/server/school/fees-service";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.UPIPAY_WEBHOOK_SECRET?.trim() || "";
    if (!secret) {
      return NextResponse.json(
        {
          error: {
            code: "WEBHOOK_NOT_CONFIGURED",
            message: "UPIPay webhook secret is not configured.",
          },
        },
        { status: 503 },
      );
    }

    const rawBody = await req.text();
    const signature =
      req.headers.get("x-upipay-signature") || req.headers.get("x-verify");

    if (!verifyUpiPayWebhookSignature({ rawBody, signatureHeader: signature, secret })) {
      throw new AuthenticationError("Invalid UPIPay webhook signature.");
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      throw new ValidationError("Malformed JSON payload.");
    }

    const eventId = String(
      req.headers.get("x-upipay-event-id") ||
        payload.eventId ||
        payload.transactionId ||
        payload.orderId ||
        `upipay:${createHash("sha256").update(rawBody).digest("hex").slice(0, 32)}`,
    );

    const existing = await billingLifecycleRepository.findWebhookEvent("UPIPAY", eventId);
    if (existing) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        processed: false,
        eventId: existing.providerEventId,
      });
    }

    const schoolId = typeof payload.schoolId === "string" ? payload.schoolId : null;
    const invoiceId = typeof payload.invoiceId === "string" ? payload.invoiceId : null;
    const orderId = typeof payload.orderId === "string" ? payload.orderId : eventId;
    const statusRaw = String(payload.status || "SUCCESS").toUpperCase();
    const amountPaise = typeof payload.amountPaise === "number" ? payload.amountPaise : null;
    const providerTxnId =
      typeof payload.transactionId === "string" ? payload.transactionId : null;

    let processingStatus: "PROCESSED" | "FAILED" | "IGNORED" = "PROCESSED";
    let errorMessage: string | null = null;
    let resolvedSchoolId: string | null = schoolId;

    try {
      const feeReconciled = await feesService.reconcileWebhookFeeOrder({
        orderId,
        schoolId,
        status:
          statusRaw === "SUCCESS" || statusRaw === "COMPLETED" || statusRaw === "PAID"
            ? "SUCCESS"
            : "FAILED",
        amountPaise,
        providerTxnId,
        failureReason:
          typeof payload.failureReason === "string" ? payload.failureReason : null,
      });

      if (feeReconciled.matched) {
        resolvedSchoolId = feeReconciled.schoolId ?? schoolId;
      } else if (
        schoolId &&
        (statusRaw === "SUCCESS" || statusRaw === "COMPLETED" || statusRaw === "PAID")
      ) {
        const invoices = await platformRepository.listInvoices({ schoolId });
        const inv = invoiceId
          ? invoices.find((i) => i.id === invoiceId)
          : invoices.find(
              (i) => i.idempotencyKey === orderId || (i.notes && i.notes.includes(orderId)),
            );
        if (!inv) {
          throw new NotFoundError("Matching subscription invoice for UPIPay webhook");
        }
        if (amountPaise !== null && amountPaise < inv.amountPaise) {
          throw new ValidationError(
            `Amount mismatch: received ${amountPaise} paise, expected ${inv.amountPaise} paise.`,
          );
        }
        if (inv.status !== "PAID") {
          await platformRepository.updateInvoice({
            invoiceId: inv.id,
            status: "PAID",
            paymentMode: "UPIPAY",
            paymentReference: orderId,
          });
        }

        await billingLifecycleRepository.updateSchoolLifecycleState(schoolId, {
          status: "ACTIVE",
          subscriptionStatus: "ACTIVE",
          gracePeriodEndsAt: null,
          suspendedReason: null,
        });
        await entitlementService.invalidateSchoolEntitlements(schoolId);
        await logAuditEvent({
          schoolId,
          actorId: "system:upipay-webhook",
          action: "SUBSCRIPTION_REACTIVATED_ON_PAYMENT",
          entityType: "School",
          entityId: schoolId,
          details: { invoiceId, orderId, paymentMode: "UPIPAY" },
        });
      } else {
        processingStatus = "IGNORED";
      }
    } catch (err) {
      processingStatus = "FAILED";
      errorMessage = err instanceof Error ? err.message : "UPIPay webhook processing failed";
    }

    const recorded = await billingLifecycleRepository.recordWebhookEvent({
      provider: "UPIPAY",
      providerEventId: eventId,
      eventType: `upipay.${statusRaw.toLowerCase()}`,
      schoolId: resolvedSchoolId,
      invoiceId,
      signatureValid: true,
      processingStatus,
      amountPaise,
      currency: "INR",
      payloadJson: payload,
      errorMessage,
    });

    if (processingStatus === "FAILED") {
      throw new ValidationError(errorMessage || "UPIPay webhook failed.");
    }

    return NextResponse.json({
      success: true,
      duplicate: false,
      processed: processingStatus === "PROCESSED",
      eventId: recorded.providerEventId,
      processingStatus: recorded.processingStatus,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
