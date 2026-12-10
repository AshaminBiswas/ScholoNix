import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { billingLifecycleService } from "@/server/platform/billing-lifecycle-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { billingLifecycleRepository } from "@/server/platform/billing-lifecycle-repository";
import {
  checkUpiPayPspStatus,
  createUpiPayCheckout,
  getUpiPayPublicConfig,
} from "@/server/payments/upipay-gateway";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_CHECKOUT"),
    planCode: z.string().trim().min(1).max(80).default("test-1-inr"),
    billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  }),
  z.object({
    action: z.literal("VERIFY_PAYMENT"),
    orderId: z.string().trim().min(3).max(80),
    invoiceId: z.string().trim().min(1).max(80),
    planCode: z.string().trim().min(1).max(80).default("test-1-inr"),
    utrReference: z.string().trim().min(6).max(60).optional(),
  }),
]);

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      allowedPortals: ["admin"],
      allowWhenSuspended: true,
      rateLimitBucket: "read",
    });
    if ("response" in resolved) return resolved.response;

    const [{ plans }, overview] = await Promise.all([
      platformPlansService.listPublicPlansAndSettings(),
      billingLifecycleService.getSchoolBillingOverview(resolved.ctx.schoolId),
    ]);

    return NextResponse.json({
      success: true,
      plans: plans.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        tagline: p.tagline,
        basePlanTier: p.basePlanTier,
        monthlyPaise: p.monthlyPaise,
        yearlyPaise: p.yearlyPaise,
        isCustomPricing: p.isCustomPricing,
        badgeText: p.badgeText,
        features: p.features,
      })),
      overview,
      upipay: getUpiPayPublicConfig(),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      allowedPortals: ["admin"],
      allowWhenSuspended: true,
      rateLimitBucket: "write",
    });
    if ("response" in resolved) return resolved.response;

    const roleUpper = resolved.ctx.role.trim().toUpperCase();
    if (
      roleUpper !== "PLATFORM_SUPER_ADMIN" &&
      roleUpper !== "SCHOOL_ADMIN" &&
      roleUpper !== "PRINCIPAL" &&
      roleUpper !== "ACCOUNTANT"
    ) {
      return NextResponse.json(
        {
          error: {
            code: "FORBIDDEN",
            message: "Only school leadership or accountant roles can manage UPIPay billing.",
          },
        },
        { status: 403 },
      );
    }

    const body = actionSchema.parse(await req.json());
    const origin = req.nextUrl.origin;

    if (body.action === "CREATE_CHECKOUT") {
      const { plans } = await platformPlansService.listPublicPlansAndSettings();
      const plan =
        plans.find((p) => p.code.toLowerCase() === body.planCode.toLowerCase()) ??
        plans.find((p) => p.code === "test-1-inr");

      if (!plan || plan.isCustomPricing) {
        throw new ValidationError("Selected subscription plan is not eligible for self-serve UPIPay checkout.");
      }

      const amountPaise =
        body.billingCycle === "ANNUAL" ? plan.yearlyPaise : plan.monthlyPaise;
      const orderId = `UPI${Date.now()}${Math.floor(100 + Math.random() * 900)}`;

      const now = new Date();
      const periodStart = now.toISOString();
      const periodEnd = new Date(
        now.getTime() + (body.billingCycle === "ANNUAL" ? 365 : 30) * 86_400_000,
      ).toISOString();

      const invoice = await platformRepository.createInvoice(resolved.ctx.userId, {
        schoolId: resolved.ctx.schoolId,
        plan: plan.basePlanTier,
        amountRupees: Math.round(amountPaise) / 100,
        billingCycle: body.billingCycle === "ANNUAL" ? "YEARLY" : "MONTHLY",
        periodStart,
        periodEnd,
        idempotencyKey: orderId,
        notes: `UPIPay Checkout (${plan.name} · ${orderId})`,
      });

      const checkout = await createUpiPayCheckout({
        orderId,
        amountPaise,
        note: `${plan.name} (${resolved.ctx.schoolName})`,
        callbackUrl: `${origin}/api/webhooks/upipay`,
        redirectUrl: `${origin}/${resolved.ctx.schoolSlug}/settings`,
      });

      await logAuditEvent({
        schoolId: resolved.ctx.schoolId,
        actorId: resolved.ctx.userId,
        action: "UPIPAY_CHECKOUT_CREATED",
        entityType: "PlatformInvoice",
        entityId: invoice.id,
        details: {
          orderId,
          planCode: plan.code,
          amountPaise,
          pspProvider: checkout.pspProvider,
        },
      });

      return NextResponse.json({
        success: true,
        invoice,
        plan: { code: plan.code, name: plan.name, amountPaise },
        checkout,
      });
    }

    // VERIFY_PAYMENT
    const invoices = await platformRepository.listInvoices({
      schoolId: resolved.ctx.schoolId,
    });
    const invoice = invoices.find((inv) => inv.id === body.invoiceId);
    if (!invoice) {
      throw new ValidationError("Invoice not found for this school.");
    }

    if (invoice.status === "PAID") {
      return NextResponse.json({
        success: true,
        alreadyPaid: true,
        status: "SUCCESS",
        invoice,
      });
    }

    const pspCheck = await checkUpiPayPspStatus(body.orderId);
    if (pspCheck.checkedWithPsp && pspCheck.status !== "SUCCESS") {
      return NextResponse.json({
        success: false,
        status: pspCheck.status,
        message: `PSP payment status is currently ${pspCheck.status}. Complete UPI payment and try verifying again.`,
      });
    }

    if (!pspCheck.checkedWithPsp && !body.utrReference) {
      throw new ValidationError(
        "Enter the 12-digit UPI UTR / Transaction Reference after completing payment in your UPI app.",
      );
    }

    const paymentRef =
      pspCheck.providerTransactionId || body.utrReference || body.orderId;

    const updatedInvoice = await platformRepository.updateInvoice({
      invoiceId: invoice.id,
      status: "PAID",
      paymentMode: "UPIPAY",
      paymentReference: paymentRef,
    });

    const { plans } = await platformPlansService.listPublicPlansAndSettings();
    const matchedPlan = plans.find(
      (p) => p.code.toLowerCase() === body.planCode.toLowerCase(),
    );

    await billingLifecycleRepository.updateSchoolLifecycleState(
      resolved.ctx.schoolId,
      {
        status: "ACTIVE",
        subscriptionStatus: "ACTIVE",
        gracePeriodEndsAt: null,
        suspendedReason: null,
      },
    );
    if (matchedPlan) {
      await platformRepository.updateSchool(resolved.ctx.schoolId, {
        plan: matchedPlan.basePlanTier,
        planCode: matchedPlan.code,
        subscriptionStatus: "ACTIVE",
      });
    }
    await entitlementService.invalidateSchoolEntitlements(resolved.ctx.schoolId);

    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "UPIPAY_PAYMENT_VERIFIED",
      entityType: "PlatformInvoice",
      entityId: invoice.id,
      details: {
        orderId: body.orderId,
        paymentReference: paymentRef,
        planCode: body.planCode,
        amountPaise: invoice.amountPaise,
      },
    });

    return NextResponse.json({
      success: true,
      status: "SUCCESS",
      invoice: updatedInvoice,
      activatedPlan: matchedPlan?.name ?? body.planCode,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
