import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { feesService } from "@/server/school/fees-service";

export const dynamic = "force-dynamic";

const mobileFeePaySchema = z
  .object({
    studentId: z.string().trim().min(1).optional(),
    feeLabels: z.array(z.string().trim().min(1)).min(1),
    assignmentIds: z.array(z.string().trim().min(1)).max(50).optional(),
    categories: z.array(z.string().trim().min(1)).max(50).optional(),
    amount: z.number().positive().optional(),
    amountPaise: z.number().int().positive().optional(),
    paymentMethod: z.enum(["UPI", "CARD", "NET_BANKING"]),
    idempotencyKey: z.string().trim().min(8).max(120).optional(),
    referenceNo: z.string().trim().min(4).max(80).optional(),
  })
  .refine((v) => v.amountPaise !== undefined || v.amount !== undefined, {
    message: "Either amountPaise or amount is required.",
  });

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "feeLedgers",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = mobileFeePaySchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);

    const feesActor = {
      userId: resolved.ctx.userId,
      userName: resolved.ctx.userName,
      userEmail: session?.user?.email ?? null,
      userPhone: session?.user?.phone ?? null,
      role: resolved.ctx.role,
      schoolId: resolved.ctx.schoolId,
      schoolSlug: resolved.ctx.schoolSlug,
      schoolName: resolved.ctx.schoolName,
      ipAddress: resolved.ctx.ipAddress,
      userAgent: resolved.ctx.userAgent,
    };

    const amountPaise =
      parsed.amountPaise !== undefined
        ? parsed.amountPaise
        : Math.round((parsed.amount ?? 0) * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      throw new ValidationError("Fee payment amount must be a positive integer paise value.");
    }

    let targetStudentId = parsed.studentId?.trim() || "";
    if (!targetStudentId) {
      const ws = await feesService.getWorkspace(feesActor);
      if (ws.students.length === 1) {
        targetStudentId = ws.students[0]!.id;
      } else if (ws.students.length === 0) {
        throw new ValidationError("No linked student profile found for this account.");
      } else {
        throw new ValidationError("studentId is required when multiple wards are linked.");
      }
    }

    const idempotencyKey =
      parsed.idempotencyKey || `mob_${resolved.ctx.userId}_${randomUUID().slice(0, 12)}`;
    const paymentMode =
      parsed.paymentMethod === "NET_BANKING" ? "NETBANKING" : parsed.paymentMethod;

    // School Admin with explicit reference settles immediately via authoritative ledger
    const upperRole = resolved.ctx.role.trim().toUpperCase();
    const isAdminActor =
      upperRole === "SCHOOL_ADMIN" ||
      upperRole === "PRINCIPAL" ||
      upperRole === "ACCOUNTANT" ||
      upperRole === "PLATFORM_SUPER_ADMIN";

    if (!isAdminActor && parsed.paymentMethod !== "UPI") {
      throw new ValidationError("Online fee payment in the mobile app is supported via UPI only.");
    }

    if (isAdminActor && parsed.referenceNo) {
      const settled = await feesService.recordPortalOnlinePayment({
        actor: feesActor,
        studentId: targetStudentId,
        feeLabels: parsed.feeLabels,
        assignmentIds: parsed.assignmentIds,
        categories: parsed.categories,
        amountPaise,
        paymentMode,
        idempotencyKey,
        referenceNo: parsed.referenceNo,
      });

      return NextResponse.json(
        {
          success: true,
          status: "SUCCESS",
          orderId: settled.payment.receiptNumber,
          amountPaise,
          studentId: targetStudentId,
          paymentMethod: parsed.paymentMethod,
          receipt: settled.payment,
          feeSummary: settled.feeSummary,
          message: `Payment recorded. Receipt ${settled.payment.receiptNumber} issued.`,
        },
        { status: 201 },
      );
    }

    // Create persisted FeePaymentOrder in DB + dynamic school-specific UPI QR / Intent links
    const created = await feesService.createOrResumePortalPaymentOrder({
      actor: feesActor,
      studentId: targetStudentId,
      feeLabels: parsed.feeLabels,
      assignmentIds: parsed.assignmentIds,
      categories: parsed.categories,
      amountPaise,
      paymentMethod: parsed.paymentMethod,
      idempotencyKey,
      origin: req.nextUrl.origin,
    });

    return NextResponse.json(
      {
        success: true,
        status: "PENDING_GATEWAY_CONFIRMATION",
        orderId: created.order.orderId,
        order: created.order,
        amountPaise: created.order.amountPaise,
        studentId: created.order.studentId,
        paymentMethod: parsed.paymentMethod,
        checkout: created.checkout,
        feeSummary: created.feeSummary,
        message:
          parsed.paymentMethod === "UPI"
            ? `Pay ₹${Math.round(created.order.amountPaise / 100).toLocaleString("en-IN")} to ${created.order.receiverUpiId} and submit the 12-digit UTR to confirm.`
            : "Payment order initialized. Complete verification to issue your fee receipt.",
      },
      { status: 202 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
