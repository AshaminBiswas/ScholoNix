import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { ServiceUnavailableError, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  singleFlightCache,
  tenantCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";
import type {
  FeeActivityRecord,
  FeeCategoryRecord,
  FeeConcessionRecord,
  FeeConcessionRuleRecord,
  FeeHeadCategory,
  FeeHeadFrequency,
  FeeHeadRecord,
  FeePaymentAllocationType,
  FeePaymentMode,
  FeePaymentMethodConfig,
  FeePaymentPspProvider,
  FeePaymentReceiverType,
  FeePaymentSettlementMode,
  FeeReceiptPaymentRecord,
  FeeSettingsConfig,
  FeeStructureRecord,
  SchoolPaymentReceiverConfig,
  StudentFeeAssignmentRecord,
} from "@/modules/fees/types";

export interface TenantFeesModuleState {
  nextReceiptSequence: number;
  feeCategories: FeeCategoryRecord[];
  feeSettings: FeeSettingsConfig;
  paymentReceiverConfig: SchoolPaymentReceiverConfig;
  feeHeads: FeeHeadRecord[];
  feeStructures: FeeStructureRecord[];
  assignments: StudentFeeAssignmentRecord[];
  concessions: FeeConcessionRecord[];
  concessionRules: FeeConcessionRuleRecord[];
  activityFees: FeeActivityRecord[];
  payments: FeeReceiptPaymentRecord[];
}

export const DEFAULT_PAYMENT_RECEIVER_CONFIG: SchoolPaymentReceiverConfig = {
  receiverType: "UPI_ID",
  upiId: null,
  merchantPhone: null,
  upiHandle: null,
  payeeName: "School Fee Collection",
  settlementMode: "DIRECT_UPI_UTR",
  pspProvider: "DIRECT_UPI",
  isUpiActive: false,
  verifiedAt: null,
  updatedAt: null,
  updatedBy: null,
};

export const DEFAULT_FEE_SETTINGS: FeeSettingsConfig = {
  receiptPrefix: "FEE",
  defaultDueDays: 15,
  allowPartialPayments: true,
  allowAdvancePayments: true,
  autoGenerateReceipts: true,
  lateFeeEnabled: false,
  lateFeeAmountPaise: 0,
  feeModuleEnabled: true,
  defaultAcademicYear: "2025 – 2026",
  feeCalculationBasis: "CLASS_WISE",
  showOutstandingOnParentLogin: true,
  enabledPaymentMethods: ["UPI", "CARD", "NETBANKING", "CASH"],
  receiptStartingNumber: 1001,
  receiptNumberFormat: "SNX/RC/YYYY/#####",
  allowReceiptReprint: true,
  paymentReminderEnabled: true,
  dueDateReminderEnabled: true,
  overdueReminderEnabled: true,
  reminderChannels: ["EMAIL", "SMS", "PARENT_APP"],
  reminderSchedule: "3 days before due date",
  lateFeeType: "PERCENTAGE",
  lateFeePercent: 2,
  lateFeeGraceDays: 3,
  lateFeeApplyOn: "OUTSTANDING",
  installmentsEnabled: true,
  defaultInstallmentPlan: "QUARTERLY",
  allowCustomInstallments: true,
  minInstallmentAmountPaise: 50_000,
  dueDateGeneration: "FROM_ASSIGNMENT",
};

export function createDefaultFeeCategories(): FeeCategoryRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: "10000000-0000-4000-8000-000000000001",
      name: "Tuition Fee",
      code: "TUITION",
      description: "Regular academic tuition charges",
      isActive: true,
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000002",
      name: "Admission Fee",
      code: "ADMISSION",
      description: "One-time admission and enrollment fees",
      isActive: true,
      sortOrder: 2,
      createdAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000003",
      name: "Transport Fee",
      code: "TRANSPORT",
      description: "School bus and route transport charges",
      isActive: true,
      sortOrder: 3,
      createdAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000004",
      name: "Library Fee",
      code: "LIBRARY",
      description: "Library access and book maintenance",
      isActive: true,
      sortOrder: 4,
      createdAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000005",
      name: "Laboratory Fee",
      code: "LABORATORY",
      description: "Science and computer laboratory usage",
      isActive: true,
      sortOrder: 5,
      createdAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000006",
      name: "Examination Fee",
      code: "EXAM",
      description: "Term and annual assessment fees",
      isActive: true,
      sortOrder: 6,
      createdAt: now,
    },
    {
      id: "10000000-0000-4000-8000-000000000007",
      name: "Miscellaneous",
      code: "MISCELLANEOUS",
      description: "Other school activity and incidental fees",
      isActive: true,
      sortOrder: 7,
      createdAt: now,
    },
  ];
}

export function defaultFeesState(): TenantFeesModuleState {
  return {
    nextReceiptSequence: 1,
    feeCategories: createDefaultFeeCategories(),
    feeSettings: { ...DEFAULT_FEE_SETTINGS },
    paymentReceiverConfig: { ...DEFAULT_PAYMENT_RECEIVER_CONFIG },
    feeHeads: [],
    feeStructures: [],
    assignments: [],
    concessions: [],
    concessionRules: [],
    activityFees: [],
    payments: [],
  };
}

export function normalizeFeesState(
  raw: Partial<TenantFeesModuleState> | null | undefined,
): TenantFeesModuleState {
  const base = defaultFeesState();
  if (!raw || typeof raw !== "object") return base;
  return {
    nextReceiptSequence:
      typeof raw.nextReceiptSequence === "number" && raw.nextReceiptSequence >= 1
        ? Math.floor(raw.nextReceiptSequence)
        : 1,
    feeCategories:
      Array.isArray(raw.feeCategories) && raw.feeCategories.length > 0
        ? raw.feeCategories
        : base.feeCategories,
    feeSettings:
      raw.feeSettings && typeof raw.feeSettings === "object"
        ? { ...DEFAULT_FEE_SETTINGS, ...raw.feeSettings }
        : base.feeSettings,
    paymentReceiverConfig:
      raw.paymentReceiverConfig && typeof raw.paymentReceiverConfig === "object"
        ? { ...DEFAULT_PAYMENT_RECEIVER_CONFIG, ...raw.paymentReceiverConfig }
        : base.paymentReceiverConfig,
    feeHeads: Array.isArray(raw.feeHeads) ? raw.feeHeads : [],
    feeStructures: Array.isArray(raw.feeStructures) ? raw.feeStructures : [],
    assignments: Array.isArray(raw.assignments) ? raw.assignments : [],
    concessions: Array.isArray(raw.concessions) ? raw.concessions : [],
    concessionRules: Array.isArray(raw.concessionRules) ? raw.concessionRules : [],
    activityFees: Array.isArray(raw.activityFees) ? raw.activityFees : [],
    payments: Array.isArray(raw.payments) ? raw.payments : [],
  };
}

const FEES_STATE_CACHE_KEY = "fees:state:v1";

const globalForFees = globalThis as unknown as {
  __scholonixFeesStore?: Record<string, TenantFeesModuleState>;
  __scholonixFeeTablesReady?: { ready: boolean; checkedAtMs: number };
};

function getMemoryState(schoolId: string): TenantFeesModuleState {
  if (!globalForFees.__scholonixFeesStore) {
    globalForFees.__scholonixFeesStore = {};
  }
  if (!globalForFees.__scholonixFeesStore[schoolId]) {
    globalForFees.__scholonixFeesStore[schoolId] = defaultFeesState();
  }
  return globalForFees.__scholonixFeesStore[schoolId]!;
}

async function canUseNormalizedFeeTables(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  const cached = globalForFees.__scholonixFeeTablesReady;
  if (cached && Date.now() - cached.checkedAtMs < 60_000) {
    return cached.ready;
  }
  if (!(await authRepository.canUsePrismaForPlatform())) return false;
  try {
    const rows = await db.$queryRaw<
      Array<{
        categories_tbl: string | null;
        heads_tbl: string | null;
        structures_tbl: string | null;
        lines_tbl: string | null;
        assignments_tbl: string | null;
        concessions_tbl: string | null;
        payments_tbl: string | null;
        settings_tbl: string | null;
      }>
    >`
      SELECT
        to_regclass('public.fee_categories')::text AS categories_tbl,
        to_regclass('public.fee_heads')::text AS heads_tbl,
        to_regclass('public.fee_structures')::text AS structures_tbl,
        to_regclass('public.fee_structure_lines')::text AS lines_tbl,
        to_regclass('public.student_fee_assignments')::text AS assignments_tbl,
        to_regclass('public.fee_concessions')::text AS concessions_tbl,
        to_regclass('public.fee_receipt_payments')::text AS payments_tbl,
        to_regclass('public.fee_settings')::text AS settings_tbl
    `;
    const r = rows[0];
    const ready = Boolean(
      r?.categories_tbl &&
        r?.heads_tbl &&
        r?.structures_tbl &&
        r?.lines_tbl &&
        r?.assignments_tbl &&
        r?.concessions_tbl &&
        r?.payments_tbl &&
        r?.settings_tbl,
    );
    globalForFees.__scholonixFeeTablesReady = { ready, checkedAtMs: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function ensureUuid(id: string | undefined): string {
  if (id && UUID_REGEX.test(id)) return id;
  return randomUUID();
}

async function readStateInTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
): Promise<TenantFeesModuleState> {
  const [
    categoryRows,
    headRows,
    structureRows,
    assignmentRows,
    concessionRows,
    paymentRows,
    settingRow,
    paymentConfigRow,
  ] = await Promise.all([
    tx.feeCategory.findMany({ where: { schoolId }, orderBy: { sortOrder: "asc" } }),
    tx.feeHead.findMany({ where: { schoolId }, orderBy: { createdAt: "asc" } }),
    tx.feeStructure.findMany({
      where: { schoolId },
      include: { lines: true },
      orderBy: { createdAt: "desc" },
    }),
    tx.studentFeeAssignment.findMany({ where: { schoolId }, orderBy: { createdAt: "desc" } }),
    tx.feeConcession.findMany({ where: { schoolId }, orderBy: { createdAt: "desc" } }),
    tx.feeReceiptPayment.findMany({ where: { schoolId }, orderBy: { createdAt: "desc" } }),
    tx.feeSetting.findUnique({ where: { schoolId } }),
    tx.schoolFeePaymentConfig.findUnique({ where: { schoolId } }).catch(() => null),
  ]);

  const feeCategories: FeeCategoryRecord[] =
    categoryRows.length > 0
      ? categoryRows.map((c) => ({
          id: c.id,
          name: c.name,
          code: c.code,
          description: c.description ?? undefined,
          isActive: c.isActive,
          sortOrder: c.sortOrder,
          createdAt: c.createdAt.toISOString(),
        }))
      : createDefaultFeeCategories();

  const feeHeads: FeeHeadRecord[] = headRows.map((h) => ({
    id: h.id,
    schoolId: h.schoolId,
    code: h.code,
    name: h.name,
    category: h.category as FeeHeadCategory,
    frequency: h.frequency as FeeHeadFrequency,
    defaultAmountPaise: h.defaultAmountPaise,
    description: null,
    isActive: h.isActive,
    createdAt: h.createdAt.toISOString(),
  }));

  const feeStructures: FeeStructureRecord[] = structureRows.map((s) => {
    const lines = s.lines.map((l) => ({
      id: l.id,
      feeHeadId: l.feeHeadId,
      feeHeadName: l.feeHeadName,
      category: l.category as FeeHeadCategory,
      amountPaise: l.amountPaise,
      dueDate: l.dueDate ?? new Date().toISOString().slice(0, 10),
    }));
    return {
      id: s.id,
      schoolId: s.schoolId,
      name: s.name,
      academicYear: s.academicYear,
      className: s.className,
      lines,
      totalAmountPaise: lines.reduce((sum, l) => sum + l.amountPaise, 0),
      createdByName: "School Admin",
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    };
  });

  const assignments: StudentFeeAssignmentRecord[] = assignmentRows.map((a) => ({
    id: a.id,
    schoolId: a.schoolId,
    studentId: a.studentId,
    academicYear: a.academicYear,
    feeHeadId: a.feeHeadId,
    feeHeadName: a.feeHeadName,
    category: a.category as FeeHeadCategory,
    sourceStructureId: a.structureId ?? null,
    amountPaise: a.amountPaise,
    dueDate: a.dueDate ?? new Date().toISOString().slice(0, 10),
    assignedByName: "School Admin",
    assignedAt: a.createdAt.toISOString(),
  }));

  const concessions: FeeConcessionRecord[] = concessionRows.map((c) => ({
    id: c.id,
    schoolId: c.schoolId,
    studentId: c.studentId,
    academicYear: c.assignmentId,
    concessionType: c.type as "FLAT_PAISE" | "PERCENTAGE",
    inputValue: c.value,
    amountPaise: c.amountPaise,
    reason: c.reason,
    appliedByName: c.approvedBy,
    appliedAt: c.createdAt.toISOString(),
  }));

  const payments: FeeReceiptPaymentRecord[] = paymentRows.map((p) => ({
    id: p.id,
    schoolId: p.schoolId,
    studentId: p.studentId,
    studentName: p.studentName,
    admissionNumber: p.admissionNumber,
    className: p.className,
    sectionName: p.sectionName,
    academicYear: "2026 – 2027",
    receiptNumber: p.receiptNumber,
    idempotencyKey: p.idempotencyKey,
    feeHeadLabel: "Fee Payment",
    paymentType: p.allocationType as FeePaymentAllocationType,
    amountPaise: p.amountPaise,
    paymentDate: p.paymentDate,
    paymentMode: p.mode as FeePaymentMode,
    referenceNo: p.referenceNumber ?? null,
    remarks: p.notes ?? null,
    isReversed: p.status === "REVERSED",
    reversedReason: p.reversalReason ?? null,
    reversedAt: p.reversedAt ? p.reversedAt.toISOString() : null,
    recordedByName: p.collectedBy,
    createdAt: p.createdAt.toISOString(),
  }));

  const enabledMethodsPayload = paymentConfigRow?.enabledMethodsJson as
    | {
        enabledPaymentMethods?: string[];
        paymentMethodConfigs?: FeePaymentMethodConfig[];
      }
    | string[]
    | null
    | undefined;

  const parsedEnabledMethods = Array.isArray(enabledMethodsPayload)
    ? enabledMethodsPayload
    : enabledMethodsPayload?.enabledPaymentMethods;
  const parsedMethodConfigs =
    !Array.isArray(enabledMethodsPayload) &&
    enabledMethodsPayload?.paymentMethodConfigs &&
    Array.isArray(enabledMethodsPayload.paymentMethodConfigs)
      ? enabledMethodsPayload.paymentMethodConfigs
      : undefined;

  const paymentReceiverConfig: SchoolPaymentReceiverConfig = paymentConfigRow
    ? {
        receiverType: (paymentConfigRow.receiverType as FeePaymentReceiverType) || "UPI_ID",
        upiId: paymentConfigRow.upiId ?? null,
        merchantPhone: paymentConfigRow.merchantPhone ?? null,
        upiHandle: paymentConfigRow.upiHandle ?? null,
        payeeName: paymentConfigRow.payeeName || "School Fee Collection",
        settlementMode:
          (paymentConfigRow.settlementMode as FeePaymentSettlementMode) || "DIRECT_UPI_UTR",
        pspProvider: (paymentConfigRow.pspProvider as FeePaymentPspProvider) || "DIRECT_UPI",
        isUpiActive: Boolean(paymentConfigRow.isUpiActive),
        verifiedAt: paymentConfigRow.verifiedAt?.toISOString() ?? null,
        updatedAt: paymentConfigRow.updatedAt.toISOString(),
        updatedBy: paymentConfigRow.updatedBy ?? null,
      }
    : { ...DEFAULT_PAYMENT_RECEIVER_CONFIG };

  const feeSettings: FeeSettingsConfig = settingRow
    ? {
        ...DEFAULT_FEE_SETTINGS,
        receiptPrefix: settingRow.receiptPrefix,
        defaultDueDays: settingRow.defaultDueDays,
        allowPartialPayments: settingRow.allowPartialPayments,
        allowAdvancePayments: settingRow.allowAdvancePayments,
        autoGenerateReceipts: settingRow.autoGenerateReceipts,
        lateFeeEnabled: settingRow.lateFeeEnabled,
        lateFeeAmountPaise: settingRow.lateFeeAmountPaise,
        ...(parsedEnabledMethods ? { enabledPaymentMethods: parsedEnabledMethods } : {}),
        ...(parsedMethodConfigs ? { paymentMethodConfigs: parsedMethodConfigs } : {}),
        paymentReceiverConfig,
      }
    : {
        ...DEFAULT_FEE_SETTINGS,
        ...(parsedEnabledMethods ? { enabledPaymentMethods: parsedEnabledMethods } : {}),
        ...(parsedMethodConfigs ? { paymentMethodConfigs: parsedMethodConfigs } : {}),
        paymentReceiverConfig,
      };

  return {
    nextReceiptSequence: settingRow?.nextReceiptSequence ?? 1,
    feeCategories,
    feeSettings,
    paymentReceiverConfig,
    feeHeads,
    feeStructures,
    assignments,
    concessions,
    concessionRules: [],
    activityFees: [],
    payments,
  };
}

async function writeStateInTx(
  tx: Prisma.TransactionClient,
  schoolId: string,
  prev: TenantFeesModuleState,
  next: TenantFeesModuleState,
): Promise<void> {
  await tx.feeSetting.upsert({
    where: { schoolId },
    update: {
      nextReceiptSequence: next.nextReceiptSequence,
      receiptPrefix: next.feeSettings.receiptPrefix,
      defaultDueDays: next.feeSettings.defaultDueDays,
      allowPartialPayments: next.feeSettings.allowPartialPayments,
      allowAdvancePayments: next.feeSettings.allowAdvancePayments,
      autoGenerateReceipts: next.feeSettings.autoGenerateReceipts,
      lateFeeEnabled: next.feeSettings.lateFeeEnabled,
      lateFeeAmountPaise: next.feeSettings.lateFeeAmountPaise,
    },
    create: {
      schoolId,
      nextReceiptSequence: next.nextReceiptSequence,
      receiptPrefix: next.feeSettings.receiptPrefix,
      defaultDueDays: next.feeSettings.defaultDueDays,
      allowPartialPayments: next.feeSettings.allowPartialPayments,
      allowAdvancePayments: next.feeSettings.allowAdvancePayments,
      autoGenerateReceipts: next.feeSettings.autoGenerateReceipts,
      lateFeeEnabled: next.feeSettings.lateFeeEnabled,
      lateFeeAmountPaise: next.feeSettings.lateFeeAmountPaise,
    },
  });

  const cfg = next.paymentReceiverConfig ?? DEFAULT_PAYMENT_RECEIVER_CONFIG;
  const methodsJsonPayload = {
    enabledPaymentMethods:
      next.feeSettings.enabledPaymentMethods ?? DEFAULT_FEE_SETTINGS.enabledPaymentMethods ?? [],
    paymentMethodConfigs: next.feeSettings.paymentMethodConfigs ?? [],
  };
  await tx.schoolFeePaymentConfig
    .upsert({
      where: { schoolId },
      update: {
        receiverType: cfg.receiverType,
        upiId: cfg.upiId ?? null,
        merchantPhone: cfg.merchantPhone ?? null,
        upiHandle: cfg.upiHandle ?? null,
        payeeName: cfg.payeeName || "School Fee Collection",
        settlementMode: cfg.settlementMode,
        pspProvider: cfg.pspProvider,
        enabledMethodsJson: methodsJsonPayload as unknown as Prisma.InputJsonValue,
        isUpiActive: Boolean(cfg.isUpiActive),
        verifiedAt: cfg.isUpiActive ? new Date() : null,
        updatedBy: cfg.updatedBy ?? null,
      },
      create: {
        schoolId,
        receiverType: cfg.receiverType,
        upiId: cfg.upiId ?? null,
        merchantPhone: cfg.merchantPhone ?? null,
        upiHandle: cfg.upiHandle ?? null,
        payeeName: cfg.payeeName || "School Fee Collection",
        settlementMode: cfg.settlementMode,
        pspProvider: cfg.pspProvider,
        enabledMethodsJson: methodsJsonPayload as unknown as Prisma.InputJsonValue,
        isUpiActive: Boolean(cfg.isUpiActive),
        verifiedAt: cfg.isUpiActive ? new Date() : null,
        updatedBy: cfg.updatedBy ?? null,
      },
    })
    .catch(() => {});

  // 1. Fee Categories (diffed)
  const prevCatMap = new Map(prev.feeCategories.map((c) => [c.id, c]));
  const nextCatIds = new Set(next.feeCategories.map((c) => c.id));
  const removedCatIds = prev.feeCategories
    .filter((c) => !nextCatIds.has(c.id) && UUID_REGEX.test(c.id))
    .map((c) => c.id);
  if (removedCatIds.length > 0) {
    await tx.feeCategory.deleteMany({ where: { schoolId, id: { in: removedCatIds } } });
  }
  const addedCats = next.feeCategories.filter((c) => !prevCatMap.has(c.id));
  if (addedCats.length > 0) {
    await tx.feeCategory.createMany({
      data: addedCats.map((c, idx) => ({
        id: ensureUuid(c.id),
        schoolId,
        name: c.name,
        code: c.code,
        description: c.description ?? null,
        isActive: c.isActive,
        sortOrder: c.sortOrder ?? idx + 1,
      })),
    });
  }
  for (let idx = 0; idx < next.feeCategories.length; idx += 1) {
    const c = next.feeCategories[idx]!;
    const old = prevCatMap.get(c.id);
    if (!old) continue;
    if (
      old.name !== c.name ||
      old.code !== c.code ||
      (old.description ?? null) !== (c.description ?? null) ||
      old.isActive !== c.isActive ||
      old.sortOrder !== c.sortOrder
    ) {
      await tx.feeCategory.updateMany({
        where: { schoolId, id: c.id },
        data: {
          name: c.name,
          code: c.code,
          description: c.description ?? null,
          isActive: c.isActive,
          sortOrder: c.sortOrder ?? idx + 1,
        },
      });
    }
  }

  // 2. Fee Heads (diffed)
  const prevHeadMap = new Map(prev.feeHeads.map((h) => [h.id, h]));
  const nextHeadIds = new Set(next.feeHeads.map((h) => h.id));
  const removedHeadIds = prev.feeHeads
    .filter((h) => !nextHeadIds.has(h.id) && UUID_REGEX.test(h.id))
    .map((h) => h.id);
  if (removedHeadIds.length > 0) {
    await tx.feeHead.deleteMany({ where: { schoolId, id: { in: removedHeadIds } } });
  }
  const addedHeads = next.feeHeads.filter((h) => !prevHeadMap.has(h.id));
  if (addedHeads.length > 0) {
    await tx.feeHead.createMany({
      data: addedHeads.map((h) => ({
        id: ensureUuid(h.id),
        schoolId,
        code: h.code,
        name: h.name,
        category: h.category,
        frequency: h.frequency,
        defaultAmountPaise: h.defaultAmountPaise,
        isMandatory: true,
        isActive: h.isActive,
      })),
    });
  }
  for (const h of next.feeHeads) {
    const old = prevHeadMap.get(h.id);
    if (!old) continue;
    if (
      old.code !== h.code ||
      old.name !== h.name ||
      old.category !== h.category ||
      old.frequency !== h.frequency ||
      old.defaultAmountPaise !== h.defaultAmountPaise ||
      old.isActive !== h.isActive
    ) {
      await tx.feeHead.updateMany({
        where: { schoolId, id: h.id },
        data: {
          code: h.code,
          name: h.name,
          category: h.category,
          frequency: h.frequency,
          defaultAmountPaise: h.defaultAmountPaise,
          isActive: h.isActive,
        },
      });
    }
  }

  // 3. Fee Structures & Lines (diffed)
  const prevStructMap = new Map(prev.feeStructures.map((s) => [s.id, s]));
  const nextStructIds = new Set(next.feeStructures.map((s) => s.id));
  const removedStructIds = prev.feeStructures
    .filter((s) => !nextStructIds.has(s.id) && UUID_REGEX.test(s.id))
    .map((s) => s.id);
  if (removedStructIds.length > 0) {
    await tx.feeStructureLine.deleteMany({
      where: { schoolId, structureId: { in: removedStructIds } },
    });
    await tx.feeStructure.deleteMany({ where: { schoolId, id: { in: removedStructIds } } });
  }
  for (const s of next.feeStructures) {
    const old = prevStructMap.get(s.id);
    if (!old) {
      const structId = ensureUuid(s.id);
      await tx.feeStructure.create({
        data: {
          id: structId,
          schoolId,
          name: s.name,
          academicYear: s.academicYear,
          className: s.className,
          isActive: true,
        },
      });
      if (s.lines.length > 0) {
        await tx.feeStructureLine.createMany({
          data: s.lines.map((l) => ({
            id: ensureUuid(l.id),
            schoolId,
            structureId: structId,
            feeHeadId: l.feeHeadId,
            feeHeadCode: l.feeHeadId.slice(0, 12).toUpperCase(),
            feeHeadName: l.feeHeadName,
            category: l.category,
            frequency: "TERM",
            amountPaise: l.amountPaise,
            dueDate: l.dueDate ?? null,
          })),
        });
      }
    } else if (
      old.name !== s.name ||
      old.academicYear !== s.academicYear ||
      old.className !== s.className ||
      JSON.stringify(old.lines) !== JSON.stringify(s.lines)
    ) {
      await tx.feeStructure.updateMany({
        where: { schoolId, id: s.id },
        data: {
          name: s.name,
          academicYear: s.academicYear,
          className: s.className,
        },
      });
      if (JSON.stringify(old.lines) !== JSON.stringify(s.lines)) {
        await tx.feeStructureLine.deleteMany({ where: { schoolId, structureId: s.id } });
        if (s.lines.length > 0) {
          await tx.feeStructureLine.createMany({
            data: s.lines.map((l) => ({
              id: ensureUuid(l.id),
              schoolId,
              structureId: s.id,
              feeHeadId: l.feeHeadId,
              feeHeadCode: l.feeHeadId.slice(0, 12).toUpperCase(),
              feeHeadName: l.feeHeadName,
              category: l.category,
              frequency: "TERM",
              amountPaise: l.amountPaise,
              dueDate: l.dueDate ?? null,
            })),
          });
        }
      }
    }
  }

  // 4. Student Fee Assignments (diffed)
  const prevAssignMap = new Map(prev.assignments.map((a) => [a.id, a]));
  const nextAssignIds = new Set(next.assignments.map((a) => a.id));
  const removedAssignIds = prev.assignments
    .filter((a) => !nextAssignIds.has(a.id) && UUID_REGEX.test(a.id))
    .map((a) => a.id);
  if (removedAssignIds.length > 0) {
    await tx.studentFeeAssignment.deleteMany({
      where: { schoolId, id: { in: removedAssignIds } },
    });
  }
  const addedAssigns = next.assignments.filter((a) => !prevAssignMap.has(a.id));
  if (addedAssigns.length > 0) {
    await tx.studentFeeAssignment.createMany({
      data: addedAssigns.map((a) => ({
        id: ensureUuid(a.id),
        schoolId,
        studentId: a.studentId,
        studentName: a.studentId,
        admissionNumber: a.studentId,
        className: "General",
        sectionName: "A",
        academicYear: a.academicYear,
        structureId: a.sourceStructureId ?? null,
        feeHeadId: a.feeHeadId,
        feeHeadName: a.feeHeadName,
        category: a.category,
        amountPaise: a.amountPaise,
        dueDate: a.dueDate ?? null,
        status: "ACTIVE",
      })),
    });
  }
  for (const a of next.assignments) {
    const old = prevAssignMap.get(a.id);
    if (!old) continue;
    if (
      old.amountPaise !== a.amountPaise ||
      old.dueDate !== a.dueDate ||
      old.feeHeadName !== a.feeHeadName ||
      old.category !== a.category
    ) {
      await tx.studentFeeAssignment.updateMany({
        where: { schoolId, id: a.id },
        data: {
          feeHeadName: a.feeHeadName,
          category: a.category,
          amountPaise: a.amountPaise,
          dueDate: a.dueDate ?? null,
        },
      });
    }
  }

  // 5. Fee Concessions (diffed)
  const prevConcMap = new Map(prev.concessions.map((c) => [c.id, c]));
  const nextConcIds = new Set(next.concessions.map((c) => c.id));
  const removedConcIds = prev.concessions
    .filter((c) => !nextConcIds.has(c.id) && UUID_REGEX.test(c.id))
    .map((c) => c.id);
  if (removedConcIds.length > 0) {
    await tx.feeConcession.deleteMany({ where: { schoolId, id: { in: removedConcIds } } });
  }
  const addedConcs = next.concessions.filter((c) => !prevConcMap.has(c.id));
  if (addedConcs.length > 0) {
    await tx.feeConcession.createMany({
      data: addedConcs.map((c) => ({
        id: ensureUuid(c.id),
        schoolId,
        studentId: c.studentId,
        assignmentId: c.academicYear,
        label: c.reason.slice(0, 60),
        type: c.concessionType,
        value: c.inputValue,
        amountPaise: c.amountPaise,
        reason: c.reason,
        approvedBy: c.appliedByName,
      })),
    });
  }

  // 6. Fee Receipt Payments: strictly append-only + status reversal updates (never deleteMany)
  const prevPayMap = new Map(prev.payments.map((p) => [p.id, p]));
  const addedPayments = next.payments.filter((p) => !prevPayMap.has(p.id));
  if (addedPayments.length > 0) {
    await tx.feeReceiptPayment.createMany({
      data: addedPayments.map((p) => ({
        id: ensureUuid(p.id),
        schoolId,
        receiptNumber: p.receiptNumber,
        studentId: p.studentId,
        studentName: p.studentName,
        admissionNumber: p.admissionNumber,
        className: p.className,
        sectionName: p.sectionName,
        paymentDate: p.paymentDate,
        mode: p.paymentMode,
        referenceNumber: p.referenceNo ?? null,
        idempotencyKey: p.idempotencyKey,
        amountPaise: p.amountPaise,
        allocationType: p.paymentType,
        status: p.isReversed ? "REVERSED" : "POSTED",
        notes: p.remarks ?? null,
        collectedBy: p.recordedByName,
        reversedAt: p.reversedAt ? new Date(p.reversedAt) : null,
        reversedBy: p.isReversed ? p.recordedByName : null,
        reversalReason: p.reversedReason ?? null,
      })),
    });
  }
  for (const p of next.payments) {
    const old = prevPayMap.get(p.id);
    if (!old) continue;
    if (!old.isReversed && p.isReversed) {
      await tx.feeReceiptPayment.updateMany({
        where: { schoolId, id: p.id },
        data: {
          status: "REVERSED",
          reversedAt: p.reversedAt ? new Date(p.reversedAt) : new Date(),
          reversedBy: p.recordedByName,
          reversalReason: p.reversedReason ?? null,
        },
      });
    }
  }
}

export const feesRepository = {
  async read(schoolId: string): Promise<TenantFeesModuleState> {
    if (process.env.NODE_ENV === "test") {
      return normalizeFeesState(getMemoryState(schoolId));
    }

    if (await canUseNormalizedFeeTables()) {
      if (!UUID_REGEX.test(schoolId)) {
        throw new ValidationError("Invalid tenant school identifier for fee ledger read.");
      }
      const cached = await tenantCache.get<TenantFeesModuleState>(schoolId, FEES_STATE_CACHE_KEY);
      if (cached && cached.feeSettings) {
        return cached;
      }
      return singleFlightCache(`fees_state:${schoolId}`, async () => {
        const state = await db.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          return readStateInTx(tx, schoolId);
        });
        await tenantCache
          .set(schoolId, FEES_STATE_CACHE_KEY, state, withCacheTtlJitter(15))
          .catch(() => {});
        return state;
      });
    }

    if (process.env.NODE_ENV === "production" || hasConfiguredDatabaseUrl()) {
      throw new ServiceUnavailableError(
        "Fees database tables are currently unavailable. Please verify database connectivity and migrations.",
      );
    }

    return normalizeFeesState(getMemoryState(schoolId));
  },

  async mutate(
    schoolId: string,
    updater: (state: TenantFeesModuleState) => TenantFeesModuleState,
  ): Promise<TenantFeesModuleState> {
    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryState(schoolId);
      const next = normalizeFeesState(updater(mem));
      globalForFees.__scholonixFeesStore![schoolId] = next;
      return next;
    }

    if (await canUseNormalizedFeeTables()) {
      if (!UUID_REGEX.test(schoolId)) {
        throw new ValidationError("Invalid tenant school identifier for fee ledger write.");
      }
      const next = await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const current = await readStateInTx(tx, schoolId);
        const updated = normalizeFeesState(updater(current));
        await writeStateInTx(tx, schoolId, current, updated);
        return updated;
      });
      await tenantCache.del(schoolId, FEES_STATE_CACHE_KEY).catch(() => {});
      return next;
    }

    if (process.env.NODE_ENV === "production" || hasConfiguredDatabaseUrl()) {
      throw new ServiceUnavailableError(
        "Fees database tables are currently unavailable. Financial mutation aborted safely.",
      );
    }

    const mem = getMemoryState(schoolId);
    const next = normalizeFeesState(updater(mem));
    globalForFees.__scholonixFeesStore![schoolId] = next;
    return next;
  },
};
