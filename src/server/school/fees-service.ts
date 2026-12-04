/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { academicsRepository } from "@/server/school/academics-repository";
import { studentRepository } from "@/server/school/student-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { authorize } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  computeClassFeeReport,
  computeConcessionAmountPaise,
  computeDailyCollectionSummary,
  computeStudentFeeLedgerSummary,
  formatInrFromPaise,
  formatReceiptNumber,
} from "@/modules/fees/calculator";
import type {
  FeeConcessionRecord,
  FeeHeadRecord,
  FeeReceiptPaymentRecord,
  FeeStructureLineRecord,
  FeeStructureRecord,
  FeesRosterStudentOption,
  FeesWorkspaceSnapshot,
  StudentFeeAssignmentRecord,
  StudentFeeLedgerSummary,
} from "@/modules/fees/types";
import type { FeeActionInput } from "@/modules/fees/schemas";

export interface FeesActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

interface TenantFeesModuleState {
  nextReceiptSequence: number;
  feeHeads: FeeHeadRecord[];
  feeStructures: FeeStructureRecord[];
  assignments: StudentFeeAssignmentRecord[];
  concessions: FeeConcessionRecord[];
  payments: FeeReceiptPaymentRecord[];
}

const globalForFees = globalThis as unknown as {
  __scholonixFeesStore?: Record<string, TenantFeesModuleState>;
};

function defaultState(): TenantFeesModuleState {
  return {
    nextReceiptSequence: 1,
    feeHeads: [],
    feeStructures: [],
    assignments: [],
    concessions: [],
    payments: [],
  };
}

function normalizeState(raw: Partial<TenantFeesModuleState> | null | undefined): TenantFeesModuleState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    nextReceiptSequence:
      typeof raw.nextReceiptSequence === "number" && raw.nextReceiptSequence >= 1
        ? Math.floor(raw.nextReceiptSequence)
        : 1,
    feeHeads: Array.isArray(raw.feeHeads) ? raw.feeHeads : [],
    feeStructures: Array.isArray(raw.feeStructures) ? raw.feeStructures : [],
    assignments: Array.isArray(raw.assignments) ? raw.assignments : [],
    concessions: Array.isArray(raw.concessions) ? raw.concessions : [],
    payments: Array.isArray(raw.payments) ? raw.payments : [],
  };
}

function getMemoryState(schoolId: string): TenantFeesModuleState {
  if (!globalForFees.__scholonixFeesStore) {
    globalForFees.__scholonixFeesStore = {};
  }
  if (!globalForFees.__scholonixFeesStore[schoolId]) {
    globalForFees.__scholonixFeesStore[schoolId] = defaultState();
  }
  return globalForFees.__scholonixFeesStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

const feesStore = {
  async getState(schoolId: string): Promise<TenantFeesModuleState> {
    if (await canUseDb()) {
      try {
        const res = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const setting = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { extendedConfig: true },
          });
          const ext =
            setting?.extendedConfig && typeof setting.extendedConfig === "object"
              ? (setting.extendedConfig as Record<string, unknown>)
              : null;
          return ext?.feesModuleV1 as Partial<TenantFeesModuleState> | undefined;
        });
        return normalizeState(res);
      } catch {
        return getMemoryState(schoolId);
      }
    }
    return getMemoryState(schoolId);
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantFeesModuleState) => TenantFeesModuleState,
  ): Promise<TenantFeesModuleState> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { id: true, extendedConfig: true },
          });
          const existingExt =
            existing?.extendedConfig && typeof existing.extendedConfig === "object"
              ? { ...(existing.extendedConfig as Record<string, unknown>) }
              : {};
          const current = normalizeState(
            existingExt.feesModuleV1 as Partial<TenantFeesModuleState> | undefined,
          );
          const next = updater(current);
          existingExt.feesModuleV1 = next;

          if (existing) {
            await (tx as any).admissionSetting.update({
              where: { schoolId },
              data: { extendedConfig: existingExt as any },
            });
          } else {
            await (tx as any).admissionSetting.create({
              data: {
                schoolId,
                currentAcademicYear: "2026 – 2027",
                enabledGrades: ["Class I", "Class II", "Class III", "Class IV", "Class V"],
                extendedConfig: existingExt as any,
              },
            });
          }
          return next;
        });
      } catch {
        // Fallback to ephemeral store when DB table is unavailable
      }
    }

    const mem = getMemoryState(schoolId);
    const next = updater(mem);
    globalForFees.__scholonixFeesStore![schoolId] = next;
    return next;
  },
};

function isPlatformRole(role: string): boolean {
  const upper = String(role || "").toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SUPER_ADMIN" ||
    upper === "OPERATIONS" ||
    upper === "BILLING_MANAGER" ||
    upper === "SUPPORT_AGENT"
  );
}

function isStudentOrGuardianRole(role: string): boolean {
  const upper = String(role || "").toUpperCase();
  return upper === "STUDENT" || upper === "PARENT" || upper === "GUARDIAN";
}

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function resolveOwnedStudentIdsForPortalActor(params: {
  schoolId: string;
  actor: FeesActorContext;
}): Promise<Set<string> | null> {
  const upperRole = String(params.actor.role || "").toUpperCase();
  if (!isStudentOrGuardianRole(upperRole)) {
    return null;
  }

  const studentSnap = await studentRepository.getSnapshot(params.schoolId);
  let actorEmail = (params.actor.userEmail ?? "").trim().toLowerCase();
  let actorPhone = "";
  if (!actorEmail) {
    const userRow = await authRepository.findUserById(params.actor.userId).catch(() => null);
    if (userRow?.email) actorEmail = userRow.email.trim().toLowerCase();
    if (userRow?.phone) actorPhone = userRow.phone.trim();
  }

  const ids = new Set<string>();
  if (upperRole === "STUDENT") {
    for (const s of studentSnap.students) {
      if (
        (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && s.phone && s.phone.trim() === actorPhone)
      ) {
        ids.add(s.id);
      }
    }
    return ids;
  }

  const parentSnap = await parentRepository.getSnapshot(params.schoolId);
  for (const guardian of parentSnap.guardians) {
    const emailMatches =
      actorEmail && guardian.email && guardian.email.trim().toLowerCase() === actorEmail;
    const phoneMatches =
      actorPhone && guardian.phone && guardian.phone.trim() === actorPhone;
    const userMatches = guardian.userId && guardian.userId === params.actor.userId;
    if (emailMatches || phoneMatches || userMatches) {
      for (const ward of guardian.wards) {
        ids.add(ward.studentId);
      }
    }
  }
  for (const s of studentSnap.students) {
    if (
      (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
      (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone)
    ) {
      ids.add(s.id);
    }
  }
  return ids;
}

export const feesService = {
  async getWorkspace(
    actor: FeesActorContext,
    options?: { reportDate?: string | null },
  ): Promise<FeesWorkspaceSnapshot> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "fees:read");

    const asPlatformAdmin = isPlatformRole(actor.role);
    const todayIso = new Date().toISOString().slice(0, 10);
    const reportDate = options?.reportDate?.trim() || todayIso;

    const [state, studentSnap, academicSnap, ownedIds] = await Promise.all([
      feesStore.getState(actor.schoolId),
      studentRepository.getSnapshot(actor.schoolId, { asPlatformAdmin }),
      academicsRepository.getSnapshot(actor.schoolId, { asPlatformAdmin }),
      resolveOwnedStudentIdsForPortalActor({ schoolId: actor.schoolId, actor }),
    ]);

    const students: FeesRosterStudentOption[] = studentSnap.students
      .filter((s) => s.status === "ACTIVE" || !ownedIds)
      .filter((s) => (!ownedIds ? true : ownedIds.has(s.id)))
      .map((s) => ({
        id: s.id,
        studentName: s.studentName,
        admissionNumber: s.admissionNumber,
        className: s.currentGrade,
        sectionName: s.currentSection || "A",
        academicYear: s.currentAcademicYear,
      }))
      .sort((a, b) => a.studentName.localeCompare(b.studentName));

    const classSet = new Set<string>();
    for (const c of academicSnap.classes) classSet.add(c.name);
    for (const s of students) classSet.add(s.className);
    const classes = Array.from(classSet).sort();

    const assignments = ownedIds
      ? state.assignments.filter((a) => ownedIds.has(a.studentId))
      : state.assignments;
    const concessions = ownedIds
      ? state.concessions.filter((c) => ownedIds.has(c.studentId))
      : state.concessions;
    const payments = ownedIds
      ? state.payments.filter((p) => ownedIds.has(p.studentId))
      : state.payments;

    const studentLedgers = students.map((student) =>
      computeStudentFeeLedgerSummary({
        student,
        assignments,
        concessions,
        payments,
        todayIso,
      }),
    );

    const grossBilledPaise = studentLedgers.reduce((s, l) => s + l.grossFeePaise, 0);
    const concessionPaise = studentLedgers.reduce((s, l) => s + l.concessionPaise, 0);
    const netPayablePaise = studentLedgers.reduce((s, l) => s + l.netPayablePaise, 0);
    const collectedPaise = studentLedgers.reduce((s, l) => s + l.paidPaise, 0);
    const outstandingPaise = studentLedgers.reduce((s, l) => s + l.outstandingPaise, 0);
    const overduePaise = studentLedgers.reduce((s, l) => s + l.overduePaise, 0);
    const advanceBalancePaise = studentLedgers.reduce((s, l) => s + l.advanceBalancePaise, 0);
    const collectionRatePct =
      netPayablePaise > 0
        ? Math.min(100, Math.round((collectedPaise / netPayablePaise) * 1000) / 10)
        : 0;

    const fiscalYear = new Date().getUTCFullYear();

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      currency: "INR",
      currentAcademicYear:
        academicSnap.sessions.find((s) => s.isCurrent)?.name ||
        studentSnap.academicYears[0] ||
        "2026 – 2027",
      reportDate,
      nextReceiptPreview: formatReceiptNumber(fiscalYear, state.nextReceiptSequence),
      classes,
      students,
      feeHeads: [...state.feeHeads].sort((a, b) => a.name.localeCompare(b.name)),
      feeStructures: [...state.feeStructures].sort((a, b) => a.className.localeCompare(b.className)),
      assignments,
      concessions,
      payments: [...payments].sort(
        (a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.createdAt.localeCompare(a.createdAt),
      ),
      studentLedgers,
      totals: {
        grossBilledPaise,
        concessionPaise,
        netPayablePaise,
        collectedPaise,
        outstandingPaise,
        overduePaise,
        advanceBalancePaise,
        collectionRatePct,
      },
      dailySummary: computeDailyCollectionSummary({ payments, reportDate }),
      classReport: computeClassFeeReport(studentLedgers),
    };
  },

  async applyAction(
    actor: FeesActorContext,
    input: FeeActionInput,
  ): Promise<{
    feeHeadId?: string;
    structureId?: string;
    assignedStudentsCount?: number;
    concessionId?: string;
    receiptNumber?: string;
    payment?: FeeReceiptPaymentRecord;
  }> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "fees:write");

    if (isStudentOrGuardianRole(actor.role) || actor.role.toUpperCase() === "TEACHER") {
      throw new AuthorizationError("You do not have permission to perform finance write actions.");
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    if (input.action === "CREATE_FEE_HEAD") {
      const id = randomUUID();
      const normalizedCode = input.code.trim().toUpperCase();
      await feesStore.saveState(actor.schoolId, (state) => {
        if (state.feeHeads.some((h) => h.code.toUpperCase() === normalizedCode)) {
          throw new ConflictError(`Fee head code "${normalizedCode}" already exists.`);
        }
        const head: FeeHeadRecord = {
          id,
          schoolId: actor.schoolId,
          code: normalizedCode,
          name: input.name,
          category: input.category,
          frequency: input.frequency,
          defaultAmountPaise: input.defaultAmountPaise,
          description: input.description ?? null,
          isActive: true,
          createdAt: nowIso,
        };
        return { ...state, feeHeads: [...state.feeHeads, head] };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.head_created",
        entityType: "fee_head",
        entityId: id,
        details: { actorRole: actor.role, code: normalizedCode, category: input.category },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { feeHeadId: id };
    }

    if (input.action === "CREATE_FEE_STRUCTURE") {
      const id = randomUUID();
      await feesStore.saveState(actor.schoolId, (state) => {
        const headById = new Map(state.feeHeads.map((h) => [h.id, h]));
        const lines: FeeStructureLineRecord[] = input.lines.map((line) => {
          const head = headById.get(line.feeHeadId);
          if (!head) {
            throw new NotFoundError(`Fee head ${line.feeHeadId} not found.`);
          }
          return {
            id: randomUUID(),
            feeHeadId: head.id,
            feeHeadName: head.name,
            category: head.category,
            amountPaise: line.amountPaise,
            dueDate: line.dueDate,
          };
        });
        const totalAmountPaise = lines.reduce((sum, l) => sum + l.amountPaise, 0);
        const structure: FeeStructureRecord = {
          id,
          schoolId: actor.schoolId,
          name: input.name,
          academicYear: input.academicYear,
          className: input.className,
          lines,
          totalAmountPaise,
          createdByName: actor.userName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return { ...state, feeStructures: [...state.feeStructures, structure] };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.structure_created",
        entityType: "fee_structure",
        entityId: id,
        details: { actorRole: actor.role, name: input.name, className: input.className },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { structureId: id };
    }

    if (input.action === "ASSIGN_CLASS_FEE_STRUCTURE") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });

      let assignedStudentsCount = 0;
      await feesStore.saveState(actor.schoolId, (state) => {
        const structure = state.feeStructures.find((s) => s.id === input.structureId);
        if (!structure) throw new NotFoundError("Fee structure not found.");

        const targetClass = (input.className?.trim() || structure.className).toLowerCase();
        const targetSection = input.sectionName?.trim().toLowerCase() || null;

        const matchingStudents = studentSnap.students.filter((st) => {
          if (st.status !== "ACTIVE") return false;
          if (targetClass !== "all" && st.currentGrade.trim().toLowerCase() !== targetClass) {
            return false;
          }
          if (targetSection && (st.currentSection || "").trim().toLowerCase() !== targetSection) {
            return false;
          }
          return true;
        });

        if (matchingStudents.length === 0) {
          throw new ValidationError("No active students matched this class/section assignment filter.");
        }

        const nextAssignments = [...state.assignments];
        for (const st of matchingStudents) {
          const alreadyAssigned = nextAssignments.some(
            (a) => a.studentId === st.id && a.sourceStructureId === structure.id,
          );
          if (alreadyAssigned) continue;

          for (const line of structure.lines) {
            nextAssignments.push({
              id: randomUUID(),
              schoolId: actor.schoolId,
              studentId: st.id,
              academicYear: structure.academicYear,
              feeHeadId: line.feeHeadId,
              feeHeadName: line.feeHeadName,
              category: line.category,
              sourceStructureId: structure.id,
              amountPaise: line.amountPaise,
              dueDate: line.dueDate,
              assignedByName: actor.userName,
              assignedAt: nowIso,
            });
          }
          assignedStudentsCount += 1;
        }

        return { ...state, assignments: nextAssignments };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.class_structure_assigned",
        entityType: "fee_structure",
        entityId: input.structureId,
        details: { actorRole: actor.role, assignedStudentsCount },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { assignedStudentsCount };
    }

    if (input.action === "ASSIGN_STUDENT_FEE") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });
      const student = studentSnap.students.find((s) => s.id === input.studentId);
      if (!student) throw new NotFoundError("Student not found in school tenant.");

      await feesStore.saveState(actor.schoolId, (state) => {
        const head = state.feeHeads.find((h) => h.id === input.feeHeadId);
        if (!head) throw new NotFoundError("Fee head not found.");

        const assignment: StudentFeeAssignmentRecord = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          studentId: student.id,
          academicYear: input.academicYear,
          feeHeadId: head.id,
          feeHeadName: head.name,
          category: head.category,
          sourceStructureId: null,
          amountPaise: input.amountPaise,
          dueDate: input.dueDate,
          assignedByName: actor.userName,
          assignedAt: nowIso,
        };
        return { ...state, assignments: [...state.assignments, assignment] };
      });

      return { assignedStudentsCount: 1 };
    }

    if (input.action === "APPLY_CONCESSION") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });
      const student = studentSnap.students.find((s) => s.id === input.studentId);
      if (!student) throw new NotFoundError("Student not found in school tenant.");

      const concessionId = randomUUID();
      await feesStore.saveState(actor.schoolId, (state) => {
        const stAssignments = state.assignments.filter((a) => a.studentId === student.id);
        const grossFeePaise = stAssignments.reduce((s, a) => s + a.amountPaise, 0);
        if (grossFeePaise === 0) {
          throw new ValidationError("Assign fees to this student before applying a concession.");
        }
        const existingConcessionPaise = state.concessions
          .filter((c) => c.studentId === student.id)
          .reduce((s, c) => s + c.amountPaise, 0);

        const amountPaise = computeConcessionAmountPaise({
          grossFeePaise,
          existingConcessionPaise,
          concessionType: input.concessionType,
          value: input.value,
        });
        if (amountPaise <= 0) {
          throw new ValidationError("Concession amount exceeds remaining fee balance.");
        }

        const record: FeeConcessionRecord = {
          id: concessionId,
          schoolId: actor.schoolId,
          studentId: student.id,
          academicYear: input.academicYear,
          concessionType: input.concessionType,
          inputValue: input.value,
          amountPaise,
          reason: input.reason,
          appliedByName: actor.userName,
          appliedAt: nowIso,
        };
        return { ...state, concessions: [...state.concessions, record] };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.concession_applied",
        entityType: "fee_concession",
        entityId: concessionId,
        details: { actorRole: actor.role, studentId: student.id, reason: input.reason },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { concessionId };
    }

    if (input.action === "RECORD_COUNTER_PAYMENT") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });
      const student = studentSnap.students.find((s) => s.id === input.studentId);
      if (!student) throw new NotFoundError("Student not found in school tenant.");

      let createdPayment!: FeeReceiptPaymentRecord;
      const rosterOption: FeesRosterStudentOption = {
        id: student.id,
        studentName: student.studentName,
        admissionNumber: student.admissionNumber,
        className: student.currentGrade,
        sectionName: student.currentSection || "A",
        academicYear: student.currentAcademicYear,
      };

      await feesStore.saveState(actor.schoolId, (state) => {
        if (state.payments.some((p) => p.idempotencyKey === input.idempotencyKey)) {
          throw new ConflictError("Duplicate fee payment idempotency key.");
        }

        const ledger = computeStudentFeeLedgerSummary({
          student: rosterOption,
          assignments: state.assignments,
          concessions: state.concessions,
          payments: state.payments,
          todayIso,
        });

        if (input.paymentType === "FULL") {
          if (ledger.outstandingPaise <= 0) {
            throw new ValidationError(
              "Student has no outstanding dues for FULL payment. Use ADVANCE for advance deposit.",
            );
          }
          if (input.amountPaise !== ledger.outstandingPaise) {
            throw new ValidationError(
              `FULL payment must equal exact outstanding dues (${formatInrFromPaise(ledger.outstandingPaise)}).`,
            );
          }
        } else if (input.paymentType === "PARTIAL") {
          if (ledger.outstandingPaise <= 0) {
            throw new ValidationError("No outstanding dues available for PARTIAL payment.");
          }
          if (input.amountPaise >= ledger.outstandingPaise) {
            throw new ValidationError(
              "PARTIAL payment must be less than outstanding dues. Select FULL or ADVANCE.",
            );
          }
        }

        const fiscalYear = new Date(`${input.paymentDate}T00:00:00Z`).getUTCFullYear() || new Date().getUTCFullYear();
        const seq = state.nextReceiptSequence;
        const receiptNumber = formatReceiptNumber(fiscalYear, seq);

        createdPayment = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          studentId: student.id,
          studentName: student.studentName,
          admissionNumber: student.admissionNumber,
          className: student.currentGrade,
          sectionName: student.currentSection || "A",
          academicYear: student.currentAcademicYear,
          receiptNumber,
          idempotencyKey: input.idempotencyKey,
          feeHeadLabel: input.feeHeadLabel,
          paymentType: input.paymentType,
          amountPaise: input.amountPaise,
          paymentDate: input.paymentDate,
          paymentMode: input.paymentMode,
          referenceNo: input.referenceNo ?? null,
          remarks: input.remarks ?? null,
          isReversed: false,
          reversedReason: null,
          reversedAt: null,
          recordedByName: actor.userName,
          createdAt: nowIso,
        };

        return {
          ...state,
          nextReceiptSequence: seq + 1,
          payments: [createdPayment, ...state.payments],
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.counter_payment_recorded",
        entityType: "fee_payment",
        entityId: createdPayment.id,
        details: {
          actorRole: actor.role,
          receiptNumber: createdPayment.receiptNumber,
          studentId: student.id,
          amountPaise: createdPayment.amountPaise,
          paymentType: createdPayment.paymentType,
          paymentMode: createdPayment.paymentMode,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return { receiptNumber: createdPayment.receiptNumber, payment: createdPayment };
    }

    if (input.action === "REVERSE_PAYMENT") {
      let reversedReceipt = "";
      await feesStore.saveState(actor.schoolId, (state) => {
        const idx = state.payments.findIndex((p) => p.id === input.paymentId);
        if (idx < 0) throw new NotFoundError("Payment receipt not found.");
        const target = state.payments[idx]!;
        if (target.isReversed) {
          throw new ConflictError("Receipt is already reversed.");
        }
        reversedReceipt = target.receiptNumber;
        const nextPayments = [...state.payments];
        nextPayments[idx] = {
          ...target,
          isReversed: true,
          reversedReason: input.reason,
          reversedAt: nowIso,
        };
        return { ...state, payments: nextPayments };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.payment_reversed",
        entityType: "fee_payment",
        entityId: input.paymentId,
        details: { actorRole: actor.role, receiptNumber: reversedReceipt, reason: input.reason },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { receiptNumber: reversedReceipt };
    }

    return {};
  },

  async getReceiptForPdf(params: {
    actor: FeesActorContext;
    receiptNumber?: string | null;
    paymentId?: string | null;
  }): Promise<{
    schoolName: string;
    payment: FeeReceiptPaymentRecord;
    ledger: StudentFeeLedgerSummary;
  }> {
    authorize(
      { id: params.actor.userId, role: params.actor.role, schoolId: params.actor.schoolId },
      "fees:read",
    );

    const [state, studentSnap, ownedIds] = await Promise.all([
      feesStore.getState(params.actor.schoolId),
      studentRepository.getSnapshot(params.actor.schoolId, {
        asPlatformAdmin: isPlatformRole(params.actor.role),
      }),
      resolveOwnedStudentIdsForPortalActor({
        schoolId: params.actor.schoolId,
        actor: params.actor,
      }),
    ]);

    const payment = state.payments.find(
      (p) =>
        (params.paymentId && p.id === params.paymentId) ||
        (params.receiptNumber &&
          p.receiptNumber.toLowerCase() === params.receiptNumber.toLowerCase()),
    );
    if (!payment) {
      throw new NotFoundError("Fee receipt not found in school tenant.");
    }

    if (ownedIds && !ownedIds.has(payment.studentId)) {
      throw new AuthorizationError("Forbidden: You may only download fee receipts for your linked student profile.");
    }

    const student = studentSnap.students.find((s) => s.id === payment.studentId);
    const ledger = computeStudentFeeLedgerSummary({
      student: {
        id: payment.studentId,
        studentName: student?.studentName ?? payment.studentName,
        admissionNumber: student?.admissionNumber ?? payment.admissionNumber,
        className: student?.currentGrade ?? payment.className,
        sectionName: student?.currentSection || payment.sectionName,
        academicYear: student?.currentAcademicYear ?? payment.academicYear,
      },
      assignments: state.assignments,
      concessions: state.concessions,
      payments: state.payments,
      todayIso: new Date().toISOString().slice(0, 10),
    });

    return {
      schoolName: params.actor.schoolName,
      payment,
      ledger,
    };
  },

  async getStudentStatementForPdf(params: {
    actor: FeesActorContext;
    studentId: string;
    academicYear?: string | null;
  }): Promise<{
    schoolName: string;
    ledger: StudentFeeLedgerSummary;
    assignments: StudentFeeAssignmentRecord[];
    concessions: FeeConcessionRecord[];
    payments: FeeReceiptPaymentRecord[];
  }> {
    authorize(
      { id: params.actor.userId, role: params.actor.role, schoolId: params.actor.schoolId },
      "fees:read",
    );

    const [state, studentSnap, ownedIds] = await Promise.all([
      feesStore.getState(params.actor.schoolId),
      studentRepository.getSnapshot(params.actor.schoolId, {
        asPlatformAdmin: isPlatformRole(params.actor.role),
      }),
      resolveOwnedStudentIdsForPortalActor({
        schoolId: params.actor.schoolId,
        actor: params.actor,
      }),
    ]);

    if (ownedIds && !ownedIds.has(params.studentId)) {
      throw new AuthorizationError(
        "Forbidden: You may only download fee statements for your linked student profile.",
      );
    }

    const student = studentSnap.students.find((s) => s.id === params.studentId);
    if (!student) {
      throw new NotFoundError("Student record not found in school tenant.");
    }

    const targetYear = params.academicYear?.trim() || student.currentAcademicYear;
    const studentAssignments = state.assignments
      .filter((a) => a.studentId === student.id && (!targetYear || a.academicYear === targetYear))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const studentConcessions = state.concessions.filter(
      (c) => c.studentId === student.id && (!targetYear || c.academicYear === targetYear),
    );
    const studentPayments = state.payments
      .filter((p) => p.studentId === student.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const ledger = computeStudentFeeLedgerSummary({
      student: {
        id: student.id,
        studentName: student.studentName,
        admissionNumber: student.admissionNumber,
        className: student.currentGrade,
        sectionName: student.currentSection,
        academicYear: targetYear,
      },
      assignments: state.assignments,
      concessions: state.concessions,
      payments: state.payments,
      todayIso: new Date().toISOString().slice(0, 10),
    });

    return {
      schoolName: params.actor.schoolName,
      ledger,
      assignments: studentAssignments,
      concessions: studentConcessions,
      payments: studentPayments,
    };
  },

  async exportDuesAndCollectionCsv(
    actor: FeesActorContext,
    reportDate?: string | null,
  ): Promise<string> {
    if (isStudentOrGuardianRole(actor.role)) {
      throw new AuthorizationError("Students and parents cannot export school-wide fee reports.");
    }
    const ws = await this.getWorkspace(actor, { reportDate });
    const header = [
      "Admission No",
      "Student Name",
      "Class",
      "Section",
      "Academic Year",
      "Gross Billed (INR)",
      "Concession (INR)",
      "Net Payable (INR)",
      "Paid (INR)",
      "Outstanding Dues (INR)",
      "Overdue Dues (INR)",
      "Advance Balance (INR)",
      "Next Due Date",
      "Status",
    ].map(sanitizeCsvCell);

    const rows = ws.studentLedgers.map((l) =>
      [
        l.admissionNumber,
        l.studentName,
        l.className,
        l.sectionName,
        l.academicYear,
        (l.grossFeePaise / 100).toFixed(2),
        (l.concessionPaise / 100).toFixed(2),
        (l.netPayablePaise / 100).toFixed(2),
        (l.paidPaise / 100).toFixed(2),
        (l.outstandingPaise / 100).toFixed(2),
        (l.overduePaise / 100).toFixed(2),
        (l.advanceBalancePaise / 100).toFixed(2),
        l.nextDueDate || "-",
        l.status,
      ]
        .map(sanitizeCsvCell)
        .join(","),
    );

    return [header.join(","), ...rows].join("\n");
  },
};
