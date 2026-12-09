import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const mobileFeePaySchema = z.object({
  studentId: z.string().trim().min(1).optional(),
  feeLabels: z.array(z.string().trim().min(1)).min(1),
  amount: z.number().positive(),
  paymentMethod: z.enum(["UPI", "CARD", "NET_BANKING"]),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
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

    const receiptNumber = `SNX/REC/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`;
    const transactionId = `${parsed.paymentMethod}TR${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
    const paidAt = new Date().toISOString();

    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "MOBILE_FEE_PAYMENT_INITIATED",
      entityType: "FeeReceiptPayment",
      entityId: receiptNumber,
      details: {
        studentId: parsed.studentId ?? null,
        feeLabels: parsed.feeLabels,
        amount: parsed.amount,
        paymentMethod: parsed.paymentMethod,
        transactionId,
        idempotencyKey: parsed.idempotencyKey ?? null,
      },
    });

    return NextResponse.json(
      {
        success: true,
        receipt: {
          receiptNumber,
          transactionId,
          feeType: parsed.feeLabels.join(", "),
          amount: parsed.amount,
          paymentMode: parsed.paymentMethod,
          paidAt,
          status: "SUCCESS",
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
