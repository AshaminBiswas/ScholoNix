import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import {
  AuthorizationError,
  NotFoundError,
  ValidationError,
  toErrorResponse,
} from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { logAuditEvent } from "@/server/security/audit-logger";
import { feesRepository } from "@/server/school/fees-repository";
import {
  feesService,
  resolveOwnedStudentIdsForPortalActor,
} from "@/server/school/fees-service";
import { studentRepository } from "@/server/school/student-repository";
import { computeStudentFeeLedgerSummary } from "@/modules/fees/calculator";
import { createUpiPayCheckout, getUpiPayPublicConfig } from "@/server/payments/upipay-gateway";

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

    const ownedIds = await resolveOwnedStudentIdsForPortalActor({
      schoolId: resolved.ctx.schoolId,
      actor: feesActor,
    });

    let targetStudentId = parsed.studentId?.trim() || "";
    if (ownedIds !== null) {
      if (ownedIds.size === 0) {
        throw new AuthorizationError("No linked student profile found for this account.");
      }
      if (targetStudentId) {
        if (!ownedIds.has(targetStudentId)) {
          throw new AuthorizationError(
            "You are not authorized to initiate fee payment for another student.",
          );
        }
      } else if (ownedIds.size === 1) {
        targetStudentId = Array.from(ownedIds)[0]!;
      } else {
        throw new ValidationError("studentId is required when multiple wards are linked.");
      }
    } else if (!targetStudentId) {
      throw new ValidationError("studentId is required.");
    }

    const studentSnap = await studentRepository.getSnapshot(resolved.ctx.schoolId);
    const student = studentSnap.students.find((s) => s.id === targetStudentId);
    if (!student) {
      throw new NotFoundError("Student not found in school tenant.");
    }

    const amountPaise =
      parsed.amountPaise !== undefined
        ? parsed.amountPaise
        : Math.round((parsed.amount ?? 0) * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      throw new ValidationError("Fee payment amount must be a positive integer paise value.");
    }

    const state = await feesRepository.read(resolved.ctx.schoolId);
    const todayIso = new Date().toISOString().slice(0, 10);
    const ledger = computeStudentFeeLedgerSummary({
      student: {
        id: student.id,
        studentName: student.studentName,
        admissionNumber: student.admissionNumber,
        className: student.currentGrade,
        sectionName: student.currentSection || "A",
        academicYear: student.currentAcademicYear,
      },
      assignments: state.assignments,
      concessions: state.concessions,
      payments: state.payments,
      todayIso,
    });

    if (ledger.outstandingPaise > 0 && amountPaise > ledger.outstandingPaise) {
      throw new ValidationError(
        "Payment amount exceeds the student's current outstanding fee balance.",
      );
    }

    const idempotencyKey =
      parsed.idempotencyKey || `mob_${resolved.ctx.userId}_${randomUUID().slice(0, 12)}`;
    const orderId = `FEE${Date.now()}${Math.floor(100 + Math.random() * 900)}`;
    const paymentMode =
      parsed.paymentMethod === "NET_BANKING" ? "NETBANKING" : parsed.paymentMethod;
    const { hasLivePspCredentials } = getUpiPayPublicConfig();

    const origin = req.nextUrl.origin;
    const checkout =
      parsed.paymentMethod === "UPI"
        ? await createUpiPayCheckout({
            orderId,
            amountPaise,
            note: `${parsed.feeLabels[0]} (${student.admissionNumber})`,
            callbackUrl: `${origin}/api/webhooks/upipay`,
            redirectUrl: `${origin}/${resolved.ctx.schoolSlug}/fees`,
          }).catch(() => null)
        : null;

    // Live PSP gateway configured for Student/Parent without a settled reference -> pending checkout
    const upperRole = resolved.ctx.role.trim().toUpperCase();
    const isAdminActor =
      upperRole === "SCHOOL_ADMIN" ||
      upperRole === "PRINCIPAL" ||
      upperRole === "ACCOUNTANT" ||
      upperRole === "PLATFORM_SUPER_ADMIN";

    if (hasLivePspCredentials && !isAdminActor && !parsed.referenceNo) {
      await logAuditEvent({
        schoolId: resolved.ctx.schoolId,
        actorId: resolved.ctx.userId,
        action: "MOBILE_FEE_PAYMENT_INITIATED",
        entityType: "FeePaymentOrder",
        entityId: orderId,
        details: {
          studentId: student.id,
          feeLabels: parsed.feeLabels,
          assignmentIds: parsed.assignmentIds,
          amountPaise,
          paymentMethod: parsed.paymentMethod,
          idempotencyKey,
          status: "PENDING_GATEWAY_CONFIRMATION",
        },
      });

      return NextResponse.json(
        {
          success: true,
          status: "PENDING_GATEWAY_CONFIRMATION",
          orderId,
          amountPaise,
          studentId: student.id,
          paymentMethod: parsed.paymentMethod,
          checkout,
          message:
            "Payment intent initialized. Receipt will be issued once gateway settlement is verified.",
        },
        { status: 202 },
      );
    }

    // Direct self-service portal checkout (or admin settlement) -> record authoritative ledger payment & return fresh feeSummary
    const settled = await feesService.recordPortalOnlinePayment({
      actor: feesActor,
      studentId: student.id,
      feeLabels: parsed.feeLabels,
      assignmentIds: parsed.assignmentIds,
      categories: parsed.categories,
      amountPaise,
      paymentMode,
      idempotencyKey,
      referenceNo: parsed.referenceNo || orderId,
    });

    return NextResponse.json(
      {
        success: true,
        status: "SUCCESS",
        orderId,
        amountPaise,
        studentId: student.id,
        paymentMethod: parsed.paymentMethod,
        checkout,
        receipt: settled.payment,
        feeSummary: settled.feeSummary,
        message: `Payment of ₹${Math.round(amountPaise / 100).toLocaleString("en-IN")} successful! Receipt ${settled.payment.receiptNumber} issued.`,
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
