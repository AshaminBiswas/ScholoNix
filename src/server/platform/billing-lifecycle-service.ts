import "server-only";
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { AuthenticationError, AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformRepository } from "./platform-repository";
import { billingLifecycleRepository } from "./billing-lifecycle-repository";
import type {
  BillingWebhookEventRecord,
  LifecycleSweepResult,
  LifecycleTransitionItem,
} from "@/modules/platform/billing-lifecycle-types";
import type { SchoolBillingMutationInput } from "@/modules/platform/billing-lifecycle-schemas";

const DEFAULT_GRACE_PERIOD_DAYS = 7;

function safeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toLowerCase(), "utf8");
  const bufB = Buffer.from(b.trim().toLowerCase(), "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeHexEqual(expected, signatureHeader);
}

const STRIPE_WEBHOOK_TOLERANCE_SECONDS = 300;

export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = signatureHeader.split(",").map((p) => p.trim());
  const timestampPart = parts.find((p) => p.startsWith("t="));
  const v1Parts = parts.filter((p) => p.startsWith("v1="));
  if (!timestampPart || v1Parts.length === 0) return false;

  const timestamp = timestampPart.slice(2);
  const tsSeconds = Number(timestamp);
  if (!timestamp || !Number.isFinite(tsSeconds)) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > STRIPE_WEBHOOK_TOLERANCE_SECONDS) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  return v1Parts.some((v1) => safeHexEqual(expected, v1.slice(3)));
}

async function settleInvoiceAndReactivateSchool(params: {
  schoolId: string;
  invoiceId?: string | null;
  amountPaise?: number | null;
  paymentMode: string;
  paymentReference: string;
  actorId?: string | null;
}) {
  const invoices = await platformRepository.listInvoices({ schoolId: params.schoolId });
  const invoice = params.invoiceId
    ? invoices.find((inv) => inv.id === params.invoiceId)
    : invoices.find((inv) => inv.status === "PENDING" || inv.status === "OVERDUE");

  if (!invoice) {
    throw new NotFoundError("Matching subscription invoice for school");
  }

  const netExpectedPaise = Math.max(0, invoice.amountPaise);
  if (
    typeof params.amountPaise === "number" &&
    params.amountPaise > 0 &&
    params.amountPaise < netExpectedPaise
  ) {
    throw new ValidationError(
      `Amount mismatch: received ${params.amountPaise} paise, expected at least ${netExpectedPaise} paise.`,
    );
  }

  if (invoice.status !== "PAID") {
    await platformRepository.updateInvoice({
      invoiceId: invoice.id,
      status: "PAID",
      paymentMode: params.paymentMode,
      paymentReference: params.paymentReference,
    });
  }

  await billingLifecycleRepository.updateSchoolLifecycleState(params.schoolId, {
    status: "ACTIVE",
    subscriptionStatus: "ACTIVE",
    gracePeriodEndsAt: null,
    suspendedReason: null,
  });
  await entitlementService.invalidateSchoolEntitlements(params.schoolId);

  if (params.actorId) {
    await logAuditEvent({
      schoolId: params.schoolId,
      actorId: params.actorId,
      action: "SUBSCRIPTION_REACTIVATED_ON_PAYMENT",
      entityType: "School",
      entityId: params.schoolId,
      details: {
        invoiceId: invoice?.id ?? params.invoiceId ?? null,
        paymentMode: params.paymentMode,
        paymentReference: params.paymentReference,
      },
    });
  }

  return invoice ?? null;
}

export const billingLifecycleService = {
  async processRazorpayWebhook(params: {
    rawBody: string;
    signatureHeader: string | null;
    secret: string;
    eventIdHeader?: string | null;
  }): Promise<{ duplicate: boolean; processed: boolean; event: BillingWebhookEventRecord }> {
    if (!verifyRazorpayWebhookSignature(params.rawBody, params.signatureHeader, params.secret)) {
      throw new AuthenticationError("Invalid Razorpay webhook signature.");
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(params.rawBody) as Record<string, unknown>;
    } catch {
      throw new ValidationError("Malformed JSON payload.");
    }

    const eventType = String(payload.event || "unknown");
    const paymentEntity = (
      (payload.payload as Record<string, unknown> | undefined)?.payment as
        | Record<string, unknown>
        | undefined
    )?.entity as Record<string, unknown> | undefined;
    const invoiceEntity = (
      (payload.payload as Record<string, unknown> | undefined)?.invoice as
        | Record<string, unknown>
        | undefined
    )?.entity as Record<string, unknown> | undefined;
    const subEntity = (
      (payload.payload as Record<string, unknown> | undefined)?.subscription as
        | Record<string, unknown>
        | undefined
    )?.entity as Record<string, unknown> | undefined;

    const notes = ((paymentEntity?.notes ??
      invoiceEntity?.notes ??
      subEntity?.notes ??
      {}) as Record<string, unknown>);

    const providerEventId =
      params.eventIdHeader?.trim() ||
      String(
        payload.event_id ||
          paymentEntity?.id ||
          invoiceEntity?.id ||
          subEntity?.id ||
          `${eventType}:${createHash("sha256").update(params.rawBody).digest("hex").slice(0, 32)}`,
      );

    const existing = await billingLifecycleRepository.findWebhookEvent("RAZORPAY", providerEventId);
    if (existing) {
      return { duplicate: true, processed: false, event: existing };
    }

    const schoolId = typeof notes.schoolId === "string" ? notes.schoolId : null;
    const invoiceId = typeof notes.invoiceId === "string" ? notes.invoiceId : null;
    const amountPaiseRaw = paymentEntity?.amount ?? invoiceEntity?.amount_paid;
    const amountPaise = typeof amountPaiseRaw === "number" ? amountPaiseRaw : null;
    const currency =
      typeof (paymentEntity?.currency ?? invoiceEntity?.currency) === "string"
        ? String(paymentEntity?.currency ?? invoiceEntity?.currency)
        : "INR";

    let processingStatus: BillingWebhookEventRecord["processingStatus"] = "PROCESSED";
    let errorMessage: string | null = null;

    try {
      if (
        schoolId &&
        (eventType === "payment.captured" ||
          eventType === "invoice.paid" ||
          eventType === "subscription.charged")
      ) {
        await settleInvoiceAndReactivateSchool({
          schoolId,
          invoiceId,
          amountPaise,
          paymentMode: "RAZORPAY",
          paymentReference: String(paymentEntity?.id || providerEventId),
        });
      } else if (schoolId && eventType === "payment.failed") {
        const graceEnds = new Date(Date.now() + DEFAULT_GRACE_PERIOD_DAYS * 86_400_000);
        await billingLifecycleRepository.updateSchoolLifecycleState(schoolId, {
          status: "ACTIVE",
          subscriptionStatus: "GRACE_PERIOD",
          gracePeriodEndsAt: graceEnds,
        });
        await entitlementService.invalidateSchoolEntitlements(schoolId);
      } else if (schoolId && eventType === "subscription.halted") {
        await billingLifecycleRepository.updateSchoolLifecycleState(schoolId, {
          status: "SUSPENDED",
          subscriptionStatus: "SUSPENDED",
          suspendedReason: "Razorpay subscription halted after payment retries exhausted.",
        });
        await entitlementService.invalidateSchoolEntitlements(schoolId);
      } else {
        processingStatus = "IGNORED";
      }
    } catch (err) {
      processingStatus = "FAILED";
      errorMessage = err instanceof Error ? err.message : "Webhook processing failed";
      const recorded = await billingLifecycleRepository.recordWebhookEvent({
        provider: "RAZORPAY",
        providerEventId,
        eventType,
        schoolId,
        invoiceId,
        signatureValid: true,
        processingStatus,
        amountPaise,
        currency,
        payloadJson: payload,
        errorMessage,
      });
      throw Object.assign(err instanceof Error ? err : new Error(errorMessage), {
        webhookEvent: recorded,
      });
    }

    const recorded = await billingLifecycleRepository.recordWebhookEvent({
      provider: "RAZORPAY",
      providerEventId,
      eventType,
      schoolId,
      invoiceId,
      signatureValid: true,
      processingStatus,
      amountPaise,
      currency,
      payloadJson: payload,
      errorMessage,
    });

    return { duplicate: false, processed: processingStatus === "PROCESSED", event: recorded };
  },

  async processStripeWebhook(params: {
    rawBody: string;
    signatureHeader: string | null;
    secret: string;
  }): Promise<{ duplicate: boolean; processed: boolean; event: BillingWebhookEventRecord }> {
    if (!verifyStripeWebhookSignature(params.rawBody, params.signatureHeader, params.secret)) {
      throw new AuthenticationError("Invalid Stripe webhook signature.");
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(params.rawBody) as Record<string, unknown>;
    } catch {
      throw new ValidationError("Malformed JSON payload.");
    }

    const providerEventId = String(payload.id || "");
    const eventType = String(payload.type || "unknown");
    if (!providerEventId) {
      throw new ValidationError("Missing Stripe event id.");
    }

    const existing = await billingLifecycleRepository.findWebhookEvent("STRIPE", providerEventId);
    if (existing) {
      return { duplicate: true, processed: false, event: existing };
    }

    const dataObj = ((payload.data as Record<string, unknown> | undefined)?.object ??
      {}) as Record<string, unknown>;
    const metadata = (dataObj.metadata ?? {}) as Record<string, unknown>;
    const schoolId = typeof metadata.schoolId === "string" ? metadata.schoolId : null;
    const invoiceId = typeof metadata.invoiceId === "string" ? metadata.invoiceId : null;
    const amountRaw = dataObj.amount_paid ?? dataObj.amount_total;
    const amountPaise = typeof amountRaw === "number" ? amountRaw : null;
    const currency = typeof dataObj.currency === "string" ? dataObj.currency.toUpperCase() : "INR";

    let processingStatus: BillingWebhookEventRecord["processingStatus"] = "PROCESSED";
    let errorMessage: string | null = null;

    try {
      if (
        schoolId &&
        (eventType === "invoice.payment_succeeded" ||
          eventType === "checkout.session.completed")
      ) {
        await settleInvoiceAndReactivateSchool({
          schoolId,
          invoiceId,
          amountPaise,
          paymentMode: "STRIPE",
          paymentReference: String(dataObj.payment_intent || dataObj.id || providerEventId),
        });
      } else if (schoolId && eventType === "invoice.payment_failed") {
        const graceEnds = new Date(Date.now() + DEFAULT_GRACE_PERIOD_DAYS * 86_400_000);
        await billingLifecycleRepository.updateSchoolLifecycleState(schoolId, {
          status: "ACTIVE",
          subscriptionStatus: "GRACE_PERIOD",
          gracePeriodEndsAt: graceEnds,
        });
        await entitlementService.invalidateSchoolEntitlements(schoolId);
      } else if (schoolId && eventType === "customer.subscription.deleted") {
        await billingLifecycleRepository.updateSchoolLifecycleState(schoolId, {
          status: "SUSPENDED",
          subscriptionStatus: "SUSPENDED",
          suspendedReason: "Stripe subscription deleted or expired.",
        });
        await entitlementService.invalidateSchoolEntitlements(schoolId);
      } else {
        processingStatus = "IGNORED";
      }
    } catch (err) {
      processingStatus = "FAILED";
      errorMessage = err instanceof Error ? err.message : "Webhook processing failed";
      await billingLifecycleRepository.recordWebhookEvent({
        provider: "STRIPE",
        providerEventId,
        eventType,
        schoolId,
        invoiceId,
        signatureValid: true,
        processingStatus,
        amountPaise,
        currency,
        payloadJson: payload,
        errorMessage,
      });
      throw err;
    }

    const recorded = await billingLifecycleRepository.recordWebhookEvent({
      provider: "STRIPE",
      providerEventId,
      eventType,
      schoolId,
      invoiceId,
      signatureValid: true,
      processingStatus,
      amountPaise,
      currency,
      payloadJson: payload,
      errorMessage,
    });

    return { duplicate: false, processed: processingStatus === "PROCESSED", event: recorded };
  },

  async runSubscriptionLifecycleSweep(params?: {
    now?: Date;
    actorId?: string;
    graceDays?: number;
  }): Promise<LifecycleSweepResult> {
    const now = params?.now ?? new Date();
    const graceDays = params?.graceDays ?? DEFAULT_GRACE_PERIOD_DAYS;
    const schools = await billingLifecycleRepository.listSchoolsForLifecycleSweep();

    let transitionedToGrace = 0;
    let transitionedToSuspended = 0;
    const transitions: LifecycleTransitionItem[] = [];

    for (const school of schools) {
      const sub = (school.subscriptionStatus || "TRIALING").trim().toUpperCase();
      const status = (school.status || "TRIAL").trim().toUpperCase();
      if (status === "SUSPENDED" || status === "INACTIVE" || sub === "SUSPENDED") {
        continue;
      }

      if (
        sub === "TRIALING" &&
        school.trialEndsAt &&
        new Date(school.trialEndsAt).getTime() <= now.getTime()
      ) {
        const graceEndsAt = new Date(now.getTime() + graceDays * 86_400_000);
        await billingLifecycleRepository.updateSchoolLifecycleState(school.id, {
          status: "ACTIVE",
          subscriptionStatus: "GRACE_PERIOD",
          gracePeriodEndsAt: graceEndsAt,
        });
        await entitlementService.invalidateSchoolEntitlements(school.id);
        transitionedToGrace += 1;
        transitions.push({
          schoolId: school.id,
          schoolName: school.name,
          fromSubscriptionStatus: sub,
          toSubscriptionStatus: "GRACE_PERIOD",
          reason: "Trial window expired",
        });

        if (params?.actorId) {
          await logAuditEvent({
            schoolId: school.id,
            actorId: params.actorId,
            action: "SUBSCRIPTION_ENTERED_GRACE_PERIOD",
            entityType: "School",
            entityId: school.id,
            details: { gracePeriodEndsAt: graceEndsAt.toISOString() },
          });
        }
        continue;
      }

      if (
        sub === "GRACE_PERIOD" &&
        school.gracePeriodEndsAt &&
        new Date(school.gracePeriodEndsAt).getTime() <= now.getTime()
      ) {
        const reason = "Grace period expired — unpaid subscription";
        await billingLifecycleRepository.updateSchoolLifecycleState(school.id, {
          status: "SUSPENDED",
          subscriptionStatus: "SUSPENDED",
          suspendedReason: reason,
        });
        await entitlementService.invalidateSchoolEntitlements(school.id);
        transitionedToSuspended += 1;
        transitions.push({
          schoolId: school.id,
          schoolName: school.name,
          fromSubscriptionStatus: sub,
          toSubscriptionStatus: "SUSPENDED",
          reason,
        });

        if (params?.actorId) {
          await logAuditEvent({
            schoolId: school.id,
            actorId: params.actorId,
            action: "SUBSCRIPTION_SUSPENDED_AUTO",
            entityType: "School",
            entityId: school.id,
            details: { reason },
          });
        }
      }
    }

    return {
      evaluatedCount: schools.length,
      transitionedToGrace,
      transitionedToSuspended,
      transitions,
    };
  },

  async getSchoolBillingOverview(schoolId: string) {
    const [school, entitlements, addonCatalog, activeAddons, usageCounters, invoices] =
      await Promise.all([
        authRepositoryFindSchool(schoolId),
        entitlementService.getEffectiveEntitlementsForSchool(schoolId),
        billingLifecycleRepository.listAddons(),
        billingLifecycleRepository.listSchoolAddons(schoolId),
        billingLifecycleRepository.listUsageCounters(schoolId),
        platformRepository.listInvoices({ schoolId }),
      ]);

    const lifecycle = entitlementService.getSubscriptionLifecycle(school);

    return {
      schoolId,
      lifecycle,
      entitlements,
      addonCatalog,
      activeAddons,
      usageCounters,
      invoices,
    };
  },

  async mutateSchoolBilling(
    actor: { userId: string; schoolId: string; role: string },
    input: SchoolBillingMutationInput,
  ) {
    const isPlatformAdmin = actor.role.trim().toUpperCase() === "PLATFORM_SUPER_ADMIN";

    if (input.action === "ASSIGN_ADDON") {
      const addon = await billingLifecycleRepository.findAddonByCode(input.addonCode);
      if (!addon || !addon.isActive) {
        throw new NotFoundError(`Addon '${input.addonCode}'`);
      }

      if (!isPlatformAdmin) {
        if (!input.invoiceId) {
          throw new AuthorizationError(
            "Self-serve add-on provisioning requires a verified paid invoice ID.",
          );
        }
        const invoices = await platformRepository.listInvoices({ schoolId: actor.schoolId });
        const paidInvoice = invoices.find(
          (inv) => inv.id === input.invoiceId && inv.status === "PAID",
        );
        if (!paidInvoice) {
          throw new AuthorizationError(
            "Referenced invoice is not paid or does not belong to this school.",
          );
        }
      }

      const assigned = await billingLifecycleRepository.assignSchoolAddon(
        actor.schoolId,
        addon,
        {
          quantity: input.quantity,
          expiresAt: input.expiresAt ?? null,
          invoiceId: input.invoiceId ?? null,
        },
      );
      await entitlementService.invalidateSchoolEntitlements(actor.schoolId);
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "SCHOOL_ADDON_ASSIGNED",
        entityType: "SchoolAddon",
        entityId: assigned.id,
        details: {
          addonCode: assigned.addonCode,
          quantity: assigned.quantity,
          targetKey: assigned.targetKey,
        },
      });
      return { addon: assigned };
    }

    if (input.action === "SYNC_USAGE") {
      if (!isPlatformAdmin) {
        throw new AuthorizationError(
          "Only Platform Super Admin can manually override usage counter limits.",
        );
      }
      const counter = await billingLifecycleRepository.upsertUsageCounter(actor.schoolId, {
        metricKey: input.metricKey,
        periodKey: input.periodKey,
        currentValue: input.currentValue,
        softLimit: input.softLimit ?? null,
        hardLimit: input.hardLimit ?? null,
      });
      return { counter };
    }

    // PAY_INVOICE: never allow unverified client-declared invoice settlement by school users
    if (!isPlatformAdmin) {
      throw new AuthorizationError(
        "Direct self-declared invoice settlement is disabled. Pay through the UPIPay, Razorpay, or Stripe checkout gateway.",
      );
    }

    const invoices = await platformRepository.listInvoices({ schoolId: actor.schoolId });
    const targetInvoice = invoices.find((inv) => inv.id === input.invoiceId);
    if (!targetInvoice) {
      throw new NotFoundError("Subscription invoice");
    }

    const settled = await settleInvoiceAndReactivateSchool({
      schoolId: actor.schoolId,
      invoiceId: targetInvoice.id,
      paymentMode: input.paymentMode,
      paymentReference: input.paymentReference,
      actorId: actor.userId,
    });

    return {
      invoice: settled,
      reactivated: true,
    };
  },
};

async function authRepositoryFindSchool(schoolId: string) {
  const { authRepository } = await import("@/server/auth/auth-repository");
  const school = await authRepository.findSchoolById(schoolId);
  if (!school) {
    throw new NotFoundError("School");
  }
  return school;
}
