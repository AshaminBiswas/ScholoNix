import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import type { FeePaymentOrderRecord, FeePaymentOrderStatus } from "@/modules/fees/types";

const globalForOrders = globalThis as unknown as {
  __scholonixFeePaymentOrders?: Record<string, FeePaymentOrderRecord[]>;
  __scholonixFeeOrdersTableReady?: { ready: boolean; checkedAtMs: number };
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getMemoryOrders(schoolId: string): FeePaymentOrderRecord[] {
  if (!globalForOrders.__scholonixFeePaymentOrders) {
    globalForOrders.__scholonixFeePaymentOrders = {};
  }
  if (!globalForOrders.__scholonixFeePaymentOrders[schoolId]) {
    globalForOrders.__scholonixFeePaymentOrders[schoolId] = [];
  }
  return globalForOrders.__scholonixFeePaymentOrders[schoolId]!;
}

async function canUseOrdersTable(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  const cached = globalForOrders.__scholonixFeeOrdersTableReady;
  if (cached && Date.now() - cached.checkedAtMs < 60_000) {
    return cached.ready;
  }
  if (!(await authRepository.canUsePrismaForPlatform())) return false;
  try {
    const rows = await db.$queryRaw<Array<{ tbl: string | null }>>`
      SELECT to_regclass('public.fee_payment_orders')::text AS tbl
    `;
    const ready = Boolean(rows[0]?.tbl);
    globalForOrders.__scholonixFeeOrdersTableReady = { ready, checkedAtMs: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

function mapDbRowToRecord(row: {
  id: string;
  schoolId: string;
  orderId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  payerUserId: string;
  payerName: string;
  idempotencyKey: string;
  feeLabelsJson: Prisma.JsonValue;
  assignmentIdsJson: Prisma.JsonValue;
  categoriesJson: Prisma.JsonValue;
  amountPaise: number;
  paymentMode: string;
  receiverUpiId: string | null;
  receiverPhone: string | null;
  receiverName: string | null;
  upiUri: string | null;
  pspProvider: string;
  providerOrderId: string | null;
  providerTxnId: string | null;
  submittedUtr: string | null;
  status: string;
  failureCode: string | null;
  failureReason: string | null;
  receiptNumber: string | null;
  verifiedBy: string | null;
  expiresAt: Date;
  settledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): FeePaymentOrderRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    orderId: row.orderId,
    studentId: row.studentId,
    studentName: row.studentName,
    admissionNumber: row.admissionNumber,
    className: row.className,
    sectionName: row.sectionName,
    payerUserId: row.payerUserId,
    payerName: row.payerName,
    idempotencyKey: row.idempotencyKey,
    feeLabels: Array.isArray(row.feeLabelsJson) ? row.feeLabelsJson.map(String) : [],
    assignmentIds: Array.isArray(row.assignmentIdsJson) ? row.assignmentIdsJson.map(String) : [],
    categories: Array.isArray(row.categoriesJson) ? row.categoriesJson.map(String) : [],
    amountPaise: row.amountPaise,
    paymentMode: (row.paymentMode as FeePaymentOrderRecord["paymentMode"]) || "UPI",
    receiverUpiId: row.receiverUpiId,
    receiverPhone: row.receiverPhone,
    receiverName: row.receiverName,
    upiUri: row.upiUri,
    pspProvider: row.pspProvider,
    providerOrderId: row.providerOrderId,
    providerTxnId: row.providerTxnId,
    submittedUtr: row.submittedUtr,
    status: row.status as FeePaymentOrderStatus,
    failureCode: row.failureCode,
    failureReason: row.failureReason,
    receiptNumber: row.receiptNumber,
    verifiedBy: row.verifiedBy,
    expiresAt: row.expiresAt.toISOString(),
    settledAt: row.settledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const feeOrderRepository = {
  async create(
    input: Omit<FeePaymentOrderRecord, "id" | "createdAt" | "updatedAt">,
  ): Promise<FeePaymentOrderRecord> {
    const nowIso = new Date().toISOString();

    if (!(await canUseOrdersTable())) {
      const list = getMemoryOrders(input.schoolId);
      const dupIdem = list.find((o) => o.idempotencyKey === input.idempotencyKey);
      if (dupIdem) return dupIdem;
      const record: FeePaymentOrderRecord = {
        ...input,
        id: randomUUID(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      list.unshift(record);
      return record;
    }

    return db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
      const existing = await tx.feePaymentOrder.findUnique({
        where: {
          schoolId_idempotencyKey: {
            schoolId: input.schoolId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (existing) {
        return mapDbRowToRecord(existing);
      }
      const created = await tx.feePaymentOrder.create({
        data: {
          id: randomUUID(),
          schoolId: input.schoolId,
          orderId: input.orderId,
          studentId: input.studentId,
          studentName: input.studentName,
          admissionNumber: input.admissionNumber,
          className: input.className,
          sectionName: input.sectionName,
          payerUserId: UUID_REGEX.test(input.payerUserId) ? input.payerUserId : randomUUID(),
          payerName: input.payerName,
          idempotencyKey: input.idempotencyKey,
          feeLabelsJson: input.feeLabels as unknown as Prisma.InputJsonValue,
          assignmentIdsJson: input.assignmentIds as unknown as Prisma.InputJsonValue,
          categoriesJson: input.categories as unknown as Prisma.InputJsonValue,
          amountPaise: input.amountPaise,
          paymentMode: input.paymentMode,
          receiverUpiId: input.receiverUpiId,
          receiverPhone: input.receiverPhone,
          receiverName: input.receiverName,
          upiUri: input.upiUri,
          pspProvider: input.pspProvider,
          providerOrderId: input.providerOrderId,
          providerTxnId: input.providerTxnId,
          submittedUtr: input.submittedUtr,
          status: input.status,
          failureCode: input.failureCode,
          failureReason: input.failureReason,
          receiptNumber: input.receiptNumber,
          verifiedBy: input.verifiedBy,
          expiresAt: new Date(input.expiresAt),
          settledAt: input.settledAt ? new Date(input.settledAt) : null,
        },
      });
      return mapDbRowToRecord(created);
    });
  },

  async findByOrderId(schoolId: string, orderId: string): Promise<FeePaymentOrderRecord | null> {
    if (!(await canUseOrdersTable())) {
      return getMemoryOrders(schoolId).find((o) => o.orderId === orderId) ?? null;
    }
    return db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      const row = await tx.feePaymentOrder.findUnique({
        where: { schoolId_orderId: { schoolId, orderId } },
      });
      return row ? mapDbRowToRecord(row) : null;
    });
  },

  async findByOrderIdForWebhook(orderId: string): Promise<FeePaymentOrderRecord | null> {
    if (!(await canUseOrdersTable())) {
      if (!globalForOrders.__scholonixFeePaymentOrders) return null;
      for (const list of Object.values(globalForOrders.__scholonixFeePaymentOrders)) {
        const match = list.find((o) => o.orderId === orderId);
        if (match) return match;
      }
      return null;
    }
    return db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.platform_admin', 'true', true)`;
      const row = await tx.feePaymentOrder.findFirst({
        where: { orderId },
      });
      return row ? mapDbRowToRecord(row) : null;
    });
  },

  async listBySchool(schoolId: string, limit = 100): Promise<FeePaymentOrderRecord[]> {
    if (!(await canUseOrdersTable())) {
      return getMemoryOrders(schoolId).slice(0, limit);
    }
    return db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      const rows = await tx.feePaymentOrder.findMany({
        where: { schoolId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map(mapDbRowToRecord);
    });
  },

  async listByStudent(schoolId: string, studentId: string, limit = 25): Promise<FeePaymentOrderRecord[]> {
    if (!(await canUseOrdersTable())) {
      return getMemoryOrders(schoolId)
        .filter((o) => o.studentId === studentId)
        .slice(0, limit);
    }
    return db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      const rows = await tx.feePaymentOrder.findMany({
        where: { schoolId, studentId },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map(mapDbRowToRecord);
    });
  },

  async findByUtr(schoolId: string, utr: string): Promise<FeePaymentOrderRecord | null> {
    if (!(await canUseOrdersTable())) {
      return (
        getMemoryOrders(schoolId).find(
          (o) =>
            o.submittedUtr === utr &&
            (o.status === "AWAITING_VERIFICATION" || o.status === "PAID"),
        ) ?? null
      );
    }
    return db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      const row = await tx.feePaymentOrder.findFirst({
        where: {
          schoolId,
          submittedUtr: utr,
          status: { in: ["AWAITING_VERIFICATION", "PAID"] },
        },
      });
      return row ? mapDbRowToRecord(row) : null;
    });
  },

  async updateOrder(
    schoolId: string,
    orderId: string,
    patch: Partial<{
      status: FeePaymentOrderStatus;
      submittedUtr: string | null;
      providerTxnId: string | null;
      failureCode: string | null;
      failureReason: string | null;
      receiptNumber: string | null;
      verifiedBy: string | null;
      settledAt: string | null;
    }>,
  ): Promise<FeePaymentOrderRecord> {
    const nowIso = new Date().toISOString();

    if (!(await canUseOrdersTable())) {
      const list = getMemoryOrders(schoolId);
      const idx = list.findIndex((o) => o.orderId === orderId);
      if (idx < 0) throw new NotFoundError("Fee payment order not found.");
      if (patch.submittedUtr) {
        const dup = list.find(
          (o) =>
            o.orderId !== orderId &&
            o.submittedUtr === patch.submittedUtr &&
            (o.status === "AWAITING_VERIFICATION" || o.status === "PAID"),
        );
        if (dup) {
          throw new ConflictError(
            "This UTR reference has already been submitted for another fee payment order.",
          );
        }
      }
      const next: FeePaymentOrderRecord = {
        ...list[idx]!,
        ...patch,
        updatedAt: nowIso,
      };
      list[idx] = next;
      return next;
    }

    try {
      return await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const existing = await tx.feePaymentOrder.findUnique({
          where: { schoolId_orderId: { schoolId, orderId } },
        });
        if (!existing) throw new NotFoundError("Fee payment order not found.");

        const updated = await tx.feePaymentOrder.update({
          where: { id: existing.id },
          data: {
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.submittedUtr !== undefined ? { submittedUtr: patch.submittedUtr } : {}),
            ...(patch.providerTxnId !== undefined ? { providerTxnId: patch.providerTxnId } : {}),
            ...(patch.failureCode !== undefined ? { failureCode: patch.failureCode } : {}),
            ...(patch.failureReason !== undefined ? { failureReason: patch.failureReason } : {}),
            ...(patch.receiptNumber !== undefined ? { receiptNumber: patch.receiptNumber } : {}),
            ...(patch.verifiedBy !== undefined ? { verifiedBy: patch.verifiedBy } : {}),
            ...(patch.settledAt !== undefined
              ? { settledAt: patch.settledAt ? new Date(patch.settledAt) : null }
              : {}),
          },
        });
        return mapDbRowToRecord(updated);
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new ConflictError(
          "This UTR reference has already been submitted for another fee payment order.",
        );
      }
      throw err;
    }
  },
};
