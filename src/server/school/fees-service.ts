import "server-only";
import { randomUUID } from "crypto";
import { authRepository } from "@/server/auth/auth-repository";
import { academicsRepository } from "@/server/school/academics-repository";
import { communicationStore } from "@/server/school/communication-store";
import { studentRepository } from "@/server/school/student-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { feesRepository } from "@/server/school/fees-repository";
import { authorize } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  buildPortalFeeBreakdownAndInvoices,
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
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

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

export async function resolveOwnedStudentIdsForPortalActor(params: {
  schoolId: string;
  actor: FeesActorContext;
}): Promise<Set<string> | null> {
  const upperRole = String(params.actor.role || "").toUpperCase();
  if (!isStudentOrGuardianRole(upperRole)) {
    return null;
  }

  const studentSnap = await studentRepository.getSnapshot(params.schoolId);
  let actorEmail = (params.actor.userEmail ?? "").trim().toLowerCase();
  let actorPhone = (params.actor.userPhone ?? "").trim();
  if (!actorEmail || !actorPhone) {
    const userRow = await authRepository.findUserById(params.actor.userId).catch(() => null);
    if (!actorEmail && userRow?.email) actorEmail = userRow.email.trim().toLowerCase();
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
      feesRepository.read(actor.schoolId),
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
      feeCategories: [...state.feeCategories].sort((a, b) => a.sortOrder - b.sortOrder),
      feeSettings: state.feeSettings,
      concessionRules: state.concessionRules ?? [],
      activityFees: state.activityFees ?? [],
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
    createdHeadsCount?: number;
    createdStructuresCount?: number;
    remindedCount?: number;
  }> {
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "fees:write");

    if (isStudentOrGuardianRole(actor.role) || actor.role.toUpperCase() === "TEACHER") {
      throw new AuthorizationError("You do not have permission to perform finance write actions.");
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    if (input.action === "CREATE_FEE_HEAD") {
      const id = randomUUID();
      const rawCode = (input.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      let generatedCode = rawCode;
      if (generatedCode.length < 2) {
        const initials = input.name
          .trim()
          .split(/\s+/)
          .map((w) => w[0] ?? "")
          .join("")
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "");
        generatedCode = (initials.length >= 2 ? initials : input.name.trim().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "")) || "FH";
      }
      let finalCode = generatedCode;
      await feesRepository.mutate(actor.schoolId, (state) => {
        if (rawCode.length >= 2 && state.feeHeads.some((h) => h.code.toUpperCase() === rawCode)) {
          throw new ConflictError(`Fee head code "${rawCode}" already exists.`);
        }
        let suffix = 1;
        while (state.feeHeads.some((h) => h.code.toUpperCase() === finalCode)) {
          finalCode = `${generatedCode.slice(0, 18)}${suffix}`;
          suffix += 1;
        }
        const head: FeeHeadRecord = {
          id,
          schoolId: actor.schoolId,
          code: finalCode,
          name: input.name,
          category: input.category,
          frequency: input.frequency,
          defaultAmountPaise: input.defaultAmountPaise,
          description: input.description ?? null,
          isActive: input.isActive ?? true,
          applicableFor: input.applicableFor ?? "ALL_CLASSES",
          billingType: input.billingType ?? "FIXED_AMOUNT",
          includeInStructure: input.includeInStructure ?? true,
          allowConcession: input.allowConcession ?? true,
          allowPartialPayment: input.allowPartialPayment ?? false,
          recurringAutoGenerate: input.recurringAutoGenerate ?? false,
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
        details: { actorRole: actor.role, code: finalCode, category: input.category },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { feeHeadId: id };
    }

    if (input.action === "UPDATE_FEE_HEAD") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const idx = state.feeHeads.findIndex((h) => h.id === input.headId);
        if (idx < 0) throw new NotFoundError("Fee head not found.");
        const current = state.feeHeads[idx]!;
        const nextHeads = [...state.feeHeads];
        nextHeads[idx] = {
          ...current,
          code: input.code && input.code.trim().length >= 2 ? input.code.trim().toUpperCase() : current.code,
          name: input.name !== undefined ? input.name : current.name,
          category: input.category !== undefined ? input.category : current.category,
          frequency: input.frequency !== undefined ? input.frequency : current.frequency,
          defaultAmountPaise:
            input.defaultAmountPaise !== undefined
              ? input.defaultAmountPaise
              : current.defaultAmountPaise,
          description: input.description !== undefined ? input.description : current.description,
          isActive: input.isActive !== undefined ? input.isActive : current.isActive,
          applicableFor: input.applicableFor !== undefined ? input.applicableFor : current.applicableFor,
          billingType: input.billingType !== undefined ? input.billingType : current.billingType,
          includeInStructure:
            input.includeInStructure !== undefined
              ? input.includeInStructure
              : current.includeInStructure,
          allowConcession:
            input.allowConcession !== undefined ? input.allowConcession : current.allowConcession,
          allowPartialPayment:
            input.allowPartialPayment !== undefined
              ? input.allowPartialPayment
              : current.allowPartialPayment,
          recurringAutoGenerate:
            input.recurringAutoGenerate !== undefined
              ? input.recurringAutoGenerate
              : current.recurringAutoGenerate,
        };
        return { ...state, feeHeads: nextHeads };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.head_updated",
        entityType: "fee_head",
        entityId: input.headId,
        details: { actorRole: actor.role, isActive: input.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { feeHeadId: input.headId };
    }

    if (input.action === "DELETE_FEE_HEAD") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const exists = state.feeHeads.some((h) => h.id === input.headId);
        if (!exists) throw new NotFoundError("Fee head not found.");
        const usedInStructure = state.feeStructures.some((s) =>
          s.lines.some((l) => l.feeHeadId === input.headId),
        );
        const usedInAssignment = state.assignments.some((a) => a.feeHeadId === input.headId);
        if (usedInStructure || usedInAssignment) {
          throw new ConflictError(
            "Cannot delete a fee head that is used in a fee structure or student assignment. Deactivate it instead.",
          );
        }
        return {
          ...state,
          feeHeads: state.feeHeads.filter((h) => h.id !== input.headId),
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.head_deleted",
        entityType: "fee_head",
        entityId: input.headId,
        details: { actorRole: actor.role },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "CREATE_FEE_STRUCTURE") {
      const id = randomUUID();
      await feesRepository.mutate(actor.schoolId, (state) => {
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
              dueDate: line.dueDate ?? todayIso,
            };
          });
        const totalAmountPaise = lines.reduce((sum, l) => sum + l.amountPaise, 0);
        const structure: FeeStructureRecord = {
          id,
          schoolId: actor.schoolId,
          name: input.name,
          academicYear: input.academicYear,
          className: input.className,
          frequency: input.frequency ?? "MONTHLY",
          isActive: input.isActive ?? true,
          description: input.description ?? null,
          allowPartialPayment: input.allowPartialPayment ?? true,
          allowConcession: input.allowConcession ?? true,
          enableInstallments: input.enableInstallments ?? false,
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

    if (input.action === "UPDATE_FEE_STRUCTURE") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const idx = state.feeStructures.findIndex((s) => s.id === input.structureId);
        if (idx < 0) throw new NotFoundError("Fee structure not found.");
        const current = state.feeStructures[idx]!;
        let nextLines = current.lines;
        if (input.lines) {
          const headById = new Map(state.feeHeads.map((h) => [h.id, h]));
          nextLines = input.lines.map((line) => {
            const head = headById.get(line.feeHeadId);
            if (!head) throw new NotFoundError(`Fee head ${line.feeHeadId} not found.`);
            return {
              id: randomUUID(),
              feeHeadId: head.id,
              feeHeadName: head.name,
              category: head.category,
              amountPaise: line.amountPaise,
              dueDate: line.dueDate ?? todayIso,
            };
          });
        }
        const updated: FeeStructureRecord = {
          ...current,
          name: input.name !== undefined ? input.name : current.name,
          academicYear: input.academicYear !== undefined ? input.academicYear : current.academicYear,
          className: input.className !== undefined ? input.className : current.className,
          frequency: input.frequency !== undefined ? input.frequency : current.frequency,
          isActive: input.isActive !== undefined ? input.isActive : current.isActive,
          description: input.description !== undefined ? input.description : current.description,
          allowPartialPayment:
            input.allowPartialPayment !== undefined
              ? input.allowPartialPayment
              : current.allowPartialPayment,
          allowConcession:
            input.allowConcession !== undefined
              ? input.allowConcession
              : current.allowConcession,
          enableInstallments:
            input.enableInstallments !== undefined
              ? input.enableInstallments
              : current.enableInstallments,
          lines: nextLines,
          totalAmountPaise: nextLines.reduce((sum, l) => sum + l.amountPaise, 0),
          updatedAt: nowIso,
        };
        const nextStructures = [...state.feeStructures];
        nextStructures[idx] = updated;
        return { ...state, feeStructures: nextStructures };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.structure_updated",
        entityType: "fee_structure",
        entityId: input.structureId,
        details: { actorRole: actor.role, name: input.name, isActive: input.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { structureId: input.structureId };
    }

    if (input.action === "DELETE_FEE_STRUCTURE") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const exists = state.feeStructures.some((s) => s.id === input.structureId);
        if (!exists) throw new NotFoundError("Fee structure not found.");
        const usedInAssignment = state.assignments.some(
          (a) => a.sourceStructureId === input.structureId,
        );
        if (usedInAssignment) {
          throw new ConflictError(
            "Cannot delete a fee structure that has already been assigned to students. Mark it Inactive instead.",
          );
        }
        return {
          ...state,
          feeStructures: state.feeStructures.filter((s) => s.id !== input.structureId),
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.structure_deleted",
        entityType: "fee_structure",
        entityId: input.structureId,
        details: { actorRole: actor.role },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "ASSIGN_CLASS_FEE_STRUCTURE") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });

      let assignedStudentsCount = 0;
      await feesRepository.mutate(actor.schoolId, (state) => {
        const structure = state.feeStructures.find((s) => s.id === input.structureId);
        if (!structure) throw new NotFoundError("Fee structure not found.");

        const targetClasses =
          input.classNames && input.classNames.length > 0
            ? new Set(input.classNames.map((c) => c.trim().toLowerCase()))
            : null;
        const targetClass = (input.className?.trim() || structure.className).toLowerCase();
        const targetSection = input.sectionName?.trim().toLowerCase() || null;

        const matchingStudents = studentSnap.students.filter((st) => {
          if (st.status !== "ACTIVE") return false;
          const gradeLower = st.currentGrade.trim().toLowerCase();
          if (targetClasses) {
            if (!targetClasses.has("all") && !targetClasses.has(gradeLower)) return false;
          } else if (targetClass !== "all" && gradeLower !== targetClass) {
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

        const matchingStudentIds = new Set(matchingStudents.map((s) => s.id));
        const nextAssignments = input.replaceExisting
          ? state.assignments.filter(
              (a) => !(a.sourceStructureId === structure.id && matchingStudentIds.has(a.studentId)),
            )
          : [...state.assignments];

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
              dueDate: input.firstDueDate ?? line.dueDate,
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

      await feesRepository.mutate(actor.schoolId, (state) => {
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

    if (input.action === "UPDATE_FEE_ASSIGNMENT") {
      const idSet = new Set(input.assignmentIds);
      await feesRepository.mutate(actor.schoolId, (state) => {
        let updatedCount = 0;
        const nextAssignments = state.assignments.map((a) => {
          if (!idSet.has(a.id)) return a;
          updatedCount += 1;
          return {
            ...a,
            dueDate: input.dueDate !== undefined ? input.dueDate : a.dueDate,
            amountPaise: input.amountPaise !== undefined ? input.amountPaise : a.amountPaise,
          };
        });
        if (updatedCount === 0) throw new NotFoundError("Fee assignment not found.");
        return { ...state, assignments: nextAssignments };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.assignment_updated",
        entityType: "student_fee_assignment",
        entityId: input.assignmentIds[0]!,
        details: { actorRole: actor.role, count: input.assignmentIds.length, dueDate: input.dueDate },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { assignedStudentsCount: input.assignmentIds.length };
    }

    if (input.action === "DELETE_FEE_ASSIGNMENT") {
      const idSet = new Set(input.assignmentIds);
      await feesRepository.mutate(actor.schoolId, (state) => {
        const targets = state.assignments.filter((a) => idSet.has(a.id));
        if (targets.length === 0) throw new NotFoundError("Fee assignment not found.");
        const targetStudentIds = new Set(targets.map((t) => t.studentId));
        const hasPostedPayment = state.payments.some(
          (p) => !p.isReversed && targetStudentIds.has(p.studentId),
        );
        if (hasPostedPayment) {
          throw new ConflictError(
            "Cannot delete fee assignments for students who already have posted payments. Reverse payments first.",
          );
        }
        return {
          ...state,
          assignments: state.assignments.filter((a) => !idSet.has(a.id)),
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.assignment_deleted",
        entityType: "student_fee_assignment",
        entityId: input.assignmentIds[0]!,
        details: { actorRole: actor.role, count: input.assignmentIds.length },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "APPLY_CONCESSION") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });
      const student = studentSnap.students.find((s) => s.id === input.studentId);
      if (!student) throw new NotFoundError("Student not found in school tenant.");

      const concessionId = randomUUID();
      await feesRepository.mutate(actor.schoolId, (state) => {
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

    if (input.action === "CREATE_CONCESSION_RULE") {
      const id = randomUUID();
      if (input.valueType === "PERCENTAGE" && input.value > 100) {
        throw new ValidationError("Percentage concession rule cannot exceed 100%.");
      }
      await feesRepository.mutate(actor.schoolId, (state) => {
        if (
          state.concessionRules.some(
            (r) => r.name.trim().toLowerCase() === input.name.trim().toLowerCase(),
          )
        ) {
          throw new ConflictError(`Concession rule "${input.name}" already exists.`);
        }
        return {
          ...state,
          concessionRules: [
            ...state.concessionRules,
            {
              id,
              name: input.name.trim(),
              concessionCategory: input.concessionCategory,
              valueType: input.valueType,
              value: input.value,
              applicableFor: input.applicableFor.trim(),
              validFrom: input.validFrom,
              validTo: input.validTo,
              isActive: input.isActive ?? true,
              createdAt: nowIso,
            },
          ],
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.concession_rule_created",
        entityType: "fee_concession_rule",
        entityId: id,
        details: { actorRole: actor.role, name: input.name, category: input.concessionCategory },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { concessionId: id };
    }

    if (input.action === "UPDATE_CONCESSION_RULE") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const idx = state.concessionRules.findIndex((r) => r.id === input.ruleId);
        if (idx < 0) throw new NotFoundError("Concession rule not found.");
        const current = state.concessionRules[idx]!;
        const nextRules = [...state.concessionRules];
        nextRules[idx] = {
          ...current,
          name: input.name !== undefined ? input.name.trim() : current.name,
          concessionCategory:
            input.concessionCategory !== undefined
              ? input.concessionCategory
              : current.concessionCategory,
          valueType: input.valueType !== undefined ? input.valueType : current.valueType,
          value: input.value !== undefined ? input.value : current.value,
          applicableFor:
            input.applicableFor !== undefined ? input.applicableFor.trim() : current.applicableFor,
          validFrom: input.validFrom !== undefined ? input.validFrom : current.validFrom,
          validTo: input.validTo !== undefined ? input.validTo : current.validTo,
          isActive: input.isActive !== undefined ? input.isActive : current.isActive,
        };
        return { ...state, concessionRules: nextRules };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.concession_rule_updated",
        entityType: "fee_concession_rule",
        entityId: input.ruleId,
        details: { actorRole: actor.role, isActive: input.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { concessionId: input.ruleId };
    }

    if (input.action === "DELETE_CONCESSION_RULE") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const exists = state.concessionRules.some((r) => r.id === input.ruleId);
        if (!exists) throw new NotFoundError("Concession rule not found.");
        return {
          ...state,
          concessionRules: state.concessionRules.filter((r) => r.id !== input.ruleId),
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.concession_rule_deleted",
        entityType: "fee_concession_rule",
        entityId: input.ruleId,
        details: { actorRole: actor.role },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "CREATE_ACTIVITY_FEE") {
      const id = randomUUID();
      await feesRepository.mutate(actor.schoolId, (state) => {
        const dup = (state.activityFees ?? []).some(
          (a) =>
            a.name.toLowerCase() === input.name.toLowerCase() &&
            a.academicYear === input.academicYear,
        );
        if (dup) throw new ConflictError("An activity fee with this name already exists.");
        return {
          ...state,
          activityFees: [
            ...(state.activityFees ?? []),
            {
              id,
              name: input.name,
              activityType: input.activityType,
              applicableFor: input.applicableFor,
              academicYear: input.academicYear,
              amountPaise: input.amountPaise,
              dueDate: input.dueDate,
              isActive: input.isActive ?? true,
              assignedStudentIds: [],
              description: input.description,
              createdAt: nowIso,
            },
          ],
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.activity_fee_created",
        entityType: "fee_activity",
        entityId: id,
        details: { actorRole: actor.role, name: input.name, type: input.activityType },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { feeHeadId: id };
    }

    if (input.action === "UPDATE_ACTIVITY_FEE") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const list = state.activityFees ?? [];
        const idx = list.findIndex((a) => a.id === input.activityId);
        if (idx < 0) throw new NotFoundError("Activity fee not found.");
        const current = list[idx]!;
        const nextList = [...list];
        nextList[idx] = {
          ...current,
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.activityType !== undefined ? { activityType: input.activityType } : {}),
          ...(input.applicableFor !== undefined ? { applicableFor: input.applicableFor } : {}),
          ...(input.academicYear !== undefined ? { academicYear: input.academicYear } : {}),
          ...(input.amountPaise !== undefined ? { amountPaise: input.amountPaise } : {}),
          ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
        };
        return { ...state, activityFees: nextList };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.activity_fee_updated",
        entityType: "fee_activity",
        entityId: input.activityId,
        details: { actorRole: actor.role, isActive: input.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { feeHeadId: input.activityId };
    }

    if (input.action === "DELETE_ACTIVITY_FEE") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const list = state.activityFees ?? [];
        const exists = list.some((a) => a.id === input.activityId);
        if (!exists) throw new NotFoundError("Activity fee not found.");
        return {
          ...state,
          activityFees: list.filter((a) => a.id !== input.activityId),
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.activity_fee_deleted",
        entityType: "fee_activity",
        entityId: input.activityId,
        details: { actorRole: actor.role },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "ASSIGN_ACTIVITY_FEE") {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
        asPlatformAdmin: isPlatformRole(actor.role),
      });
      const validIds = new Set(studentSnap.students.map((s) => s.id));
      const targetIds = input.studentIds.filter((id) => validIds.has(id));
      if (targetIds.length === 0) {
        throw new NotFoundError("No valid students found in school tenant.");
      }

      let assignedCount = 0;
      await feesRepository.mutate(actor.schoolId, (state) => {
        const list = state.activityFees ?? [];
        const idx = list.findIndex((a) => a.id === input.activityId);
        if (idx < 0) throw new NotFoundError("Activity fee not found.");
        const activity = list[idx]!;
        const existingSet = new Set(activity.assignedStudentIds);
        const newAssignments: StudentFeeAssignmentRecord[] = [];
        for (const sid of targetIds) {
          if (existingSet.has(sid)) continue;
          existingSet.add(sid);
          assignedCount += 1;
          newAssignments.push({
            id: randomUUID(),
            schoolId: actor.schoolId,
            studentId: sid,
            academicYear: activity.academicYear,
            feeHeadId: `activity-${activity.id}`,
            feeHeadName: activity.name,
            category: "SPORTS",
            sourceStructureId: `activity:${activity.id}`,
            amountPaise: activity.amountPaise,
            dueDate: activity.dueDate,
            assignedByName: actor.userName,
            assignedAt: nowIso,
          });
        }
        const nextList = [...list];
        nextList[idx] = {
          ...activity,
          assignedStudentIds: Array.from(existingSet),
        };
        return {
          ...state,
          activityFees: nextList,
          assignments: [...state.assignments, ...newAssignments],
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.activity_fee_assigned",
        entityType: "fee_activity",
        entityId: input.activityId,
        details: { actorRole: actor.role, assignedCount },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { assignedStudentsCount: assignedCount };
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

      await feesRepository.mutate(actor.schoolId, (state) => {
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
      await feesRepository.mutate(actor.schoolId, (state) => {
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

    if (input.action === "CREATE_FEE_CATEGORY") {
      const id = randomUUID();
      const rawCode = (input.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      let baseCode = rawCode;
      if (baseCode.length < 2) {
        const initials = input.name
          .trim()
          .split(/\s+/)
          .map((w) => w[0] ?? "")
          .join("")
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "");
        baseCode =
          (initials.length >= 2
            ? initials
            : input.name.trim().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "")) || "CAT";
      }
      let finalCode = baseCode;
      await feesRepository.mutate(actor.schoolId, (state) => {
        if (
          state.feeCategories.some(
            (c) =>
              c.name.trim().toLowerCase() === input.name.trim().toLowerCase() ||
              (rawCode.length >= 2 && c.code.toUpperCase() === rawCode),
          )
        ) {
          throw new ConflictError(`Fee category "${input.name}" or code "${rawCode}" already exists.`);
        }
        let suffix = 1;
        while (state.feeCategories.some((c) => c.code.toUpperCase() === finalCode)) {
          finalCode = `${baseCode.slice(0, 24)}${suffix}`;
          suffix += 1;
        }
        return {
          ...state,
          feeCategories: [
            ...state.feeCategories,
            {
              id,
              name: input.name.trim(),
              code: finalCode,
              description: input.description?.trim() || undefined,
              isActive: input.isActive ?? true,
              sortOrder: input.sortOrder ?? state.feeCategories.length + 1,
              createdAt: nowIso,
            },
          ],
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.category_created",
        entityType: "fee_category",
        entityId: id,
        details: { actorRole: actor.role, name: input.name, code: finalCode },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { feeHeadId: id };
    }

    if (input.action === "UPDATE_FEE_CATEGORY") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const idx = state.feeCategories.findIndex((c) => c.id === input.categoryId);
        if (idx < 0) throw new NotFoundError("Fee category not found.");
        const current = state.feeCategories[idx]!;
        const updated = [...state.feeCategories];
        updated[idx] = {
          ...current,
          name: input.name.trim(),
          code: input.code && input.code.length >= 2 ? input.code : current.code,
          description: input.description?.trim() || undefined,
          isActive: input.isActive,
          sortOrder: input.sortOrder ?? current.sortOrder,
        };
        return { ...state, feeCategories: updated };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.category_updated",
        entityType: "fee_category",
        entityId: input.categoryId,
        details: { actorRole: actor.role, name: input.name, isActive: input.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "DELETE_FEE_CATEGORY") {
      await feesRepository.mutate(actor.schoolId, (state) => {
        const target = state.feeCategories.find((c) => c.id === input.categoryId);
        if (!target) throw new NotFoundError("Fee category not found.");
        if (state.feeCategories.length <= 1) {
          throw new ValidationError("At least one fee category must remain.");
        }
        return {
          ...state,
          feeCategories: state.feeCategories.filter((c) => c.id !== input.categoryId),
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.category_deleted",
        entityType: "fee_category",
        entityId: input.categoryId,
        details: { actorRole: actor.role },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "UPDATE_FEE_SETTINGS") {
      await feesRepository.mutate(actor.schoolId, (state) => ({
        ...state,
        feeSettings: {
          ...state.feeSettings,
          receiptPrefix: input.receiptPrefix,
          defaultDueDays: input.defaultDueDays,
          allowPartialPayments: input.allowPartialPayments,
          allowAdvancePayments: input.allowAdvancePayments,
          autoGenerateReceipts: input.autoGenerateReceipts,
          lateFeeEnabled: input.lateFeeEnabled,
          lateFeeAmountPaise: input.lateFeeAmountPaise,
          ...(input.feeModuleEnabled !== undefined ? { feeModuleEnabled: input.feeModuleEnabled } : {}),
          ...(input.defaultAcademicYear !== undefined ? { defaultAcademicYear: input.defaultAcademicYear } : {}),
          ...(input.feeCalculationBasis !== undefined ? { feeCalculationBasis: input.feeCalculationBasis } : {}),
          ...(input.showOutstandingOnParentLogin !== undefined
            ? { showOutstandingOnParentLogin: input.showOutstandingOnParentLogin }
            : {}),
          ...(input.enabledPaymentMethods !== undefined
            ? { enabledPaymentMethods: input.enabledPaymentMethods }
            : {}),
          ...(input.paymentMethodConfigs !== undefined
            ? { paymentMethodConfigs: input.paymentMethodConfigs }
            : {}),
          ...(input.receiptStartingNumber !== undefined
            ? { receiptStartingNumber: input.receiptStartingNumber }
            : {}),
          ...(input.receiptNumberFormat !== undefined ? { receiptNumberFormat: input.receiptNumberFormat } : {}),
          ...(input.receiptNumberLength !== undefined ? { receiptNumberLength: input.receiptNumberLength } : {}),
          ...(input.receiptResetRule !== undefined ? { receiptResetRule: input.receiptResetRule } : {}),
          ...(input.allowReceiptReprint !== undefined ? { allowReceiptReprint: input.allowReceiptReprint } : {}),
          ...(input.showQrOnReceipt !== undefined ? { showQrOnReceipt: input.showQrOnReceipt } : {}),
          ...(input.includeSchoolSeal !== undefined ? { includeSchoolSeal: input.includeSchoolSeal } : {}),
          ...(input.receiptTemplateId !== undefined ? { receiptTemplateId: input.receiptTemplateId } : {}),
          ...(input.receiptSchoolAddress !== undefined
            ? { receiptSchoolAddress: input.receiptSchoolAddress }
            : {}),
          ...(input.receiptSchoolPhone !== undefined ? { receiptSchoolPhone: input.receiptSchoolPhone } : {}),
          ...(input.receiptSchoolEmail !== undefined ? { receiptSchoolEmail: input.receiptSchoolEmail } : {}),
          ...(input.receiptSchoolWebsite !== undefined
            ? { receiptSchoolWebsite: input.receiptSchoolWebsite }
            : {}),
          ...(input.displayOutstandingOnReceipt !== undefined
            ? { displayOutstandingOnReceipt: input.displayOutstandingOnReceipt }
            : {}),
          ...(input.displayConcessionOnReceipt !== undefined
            ? { displayConcessionOnReceipt: input.displayConcessionOnReceipt }
            : {}),
          ...(input.displayPreviousDuesOnReceipt !== undefined
            ? { displayPreviousDuesOnReceipt: input.displayPreviousDuesOnReceipt }
            : {}),
          ...(input.showPaymentReferenceOnReceipt !== undefined
            ? { showPaymentReferenceOnReceipt: input.showPaymentReferenceOnReceipt }
            : {}),
          ...(input.sendReceiptToParent !== undefined ? { sendReceiptToParent: input.sendReceiptToParent } : {}),
          ...(input.paymentReminderEnabled !== undefined
            ? { paymentReminderEnabled: input.paymentReminderEnabled }
            : {}),
          ...(input.dueDateReminderEnabled !== undefined
            ? { dueDateReminderEnabled: input.dueDateReminderEnabled }
            : {}),
          ...(input.overdueReminderEnabled !== undefined
            ? { overdueReminderEnabled: input.overdueReminderEnabled }
            : {}),
          ...(input.reminderChannels !== undefined ? { reminderChannels: input.reminderChannels } : {}),
          ...(input.reminderSchedule !== undefined ? { reminderSchedule: input.reminderSchedule } : {}),
          ...(input.reminderRules !== undefined ? { reminderRules: input.reminderRules } : {}),
          ...(input.reminderDefaultTime !== undefined ? { reminderDefaultTime: input.reminderDefaultTime } : {}),
          ...(input.reminderRetryFrequency !== undefined
            ? { reminderRetryFrequency: input.reminderRetryFrequency }
            : {}),
          ...(input.reminderMaxRetries !== undefined ? { reminderMaxRetries: input.reminderMaxRetries } : {}),
          ...(input.reminderAllowedDays !== undefined ? { reminderAllowedDays: input.reminderAllowedDays } : {}),
          ...(input.reminderTemplates !== undefined ? { reminderTemplates: input.reminderTemplates } : {}),
          ...(input.lateFeeType !== undefined ? { lateFeeType: input.lateFeeType } : {}),
          ...(input.lateFeePercent !== undefined ? { lateFeePercent: input.lateFeePercent } : {}),
          ...(input.lateFeeGraceDays !== undefined ? { lateFeeGraceDays: input.lateFeeGraceDays } : {}),
          ...(input.lateFeeApplyOn !== undefined ? { lateFeeApplyOn: input.lateFeeApplyOn } : {}),
          ...(input.lateFeeCompounding !== undefined ? { lateFeeCompounding: input.lateFeeCompounding } : {}),
          ...(input.lateFeeMaxPaise !== undefined ? { lateFeeMaxPaise: input.lateFeeMaxPaise } : {}),
          ...(input.lateFeeRules !== undefined ? { lateFeeRules: input.lateFeeRules } : {}),
          ...(input.lateFeeWaiverAllowed !== undefined
            ? { lateFeeWaiverAllowed: input.lateFeeWaiverAllowed }
            : {}),
          ...(input.lateFeeWaiverRequiresApproval !== undefined
            ? { lateFeeWaiverRequiresApproval: input.lateFeeWaiverRequiresApproval }
            : {}),
          ...(input.lateFeeWaiverLimitPaise !== undefined
            ? { lateFeeWaiverLimitPaise: input.lateFeeWaiverLimitPaise }
            : {}),
          ...(input.lateFeeWaiverApprovalRole !== undefined
            ? { lateFeeWaiverApprovalRole: input.lateFeeWaiverApprovalRole }
            : {}),
          ...(input.lateFeeAutoApply !== undefined ? { lateFeeAutoApply: input.lateFeeAutoApply } : {}),
          ...(input.lateFeeShowInLedger !== undefined ? { lateFeeShowInLedger: input.lateFeeShowInLedger } : {}),
          ...(input.lateFeeAllowPartialWaiver !== undefined
            ? { lateFeeAllowPartialWaiver: input.lateFeeAllowPartialWaiver }
            : {}),
          ...(input.lateFeeApplyToInstallments !== undefined
            ? { lateFeeApplyToInstallments: input.lateFeeApplyToInstallments }
            : {}),
          ...(input.lateFeeApplyToActivities !== undefined
            ? { lateFeeApplyToActivities: input.lateFeeApplyToActivities }
            : {}),
          ...(input.roleDefinitions !== undefined ? { roleDefinitions: input.roleDefinitions } : {}),
          ...(input.permissionMatrix !== undefined ? { permissionMatrix: input.permissionMatrix } : {}),
          ...(input.customPermissions !== undefined ? { customPermissions: input.customPermissions } : {}),
          ...(input.installmentsEnabled !== undefined ? { installmentsEnabled: input.installmentsEnabled } : {}),
          ...(input.defaultInstallmentPlan !== undefined
            ? { defaultInstallmentPlan: input.defaultInstallmentPlan }
            : {}),
          ...(input.allowCustomInstallments !== undefined
            ? { allowCustomInstallments: input.allowCustomInstallments }
            : {}),
          ...(input.minInstallmentAmountPaise !== undefined
            ? { minInstallmentAmountPaise: input.minInstallmentAmountPaise }
            : {}),
          ...(input.dueDateGeneration !== undefined ? { dueDateGeneration: input.dueDateGeneration } : {}),
          ...(input.installmentCalculation !== undefined
            ? { installmentCalculation: input.installmentCalculation }
            : {}),
          ...(input.installmentApplyLateFee !== undefined
            ? { installmentApplyLateFee: input.installmentApplyLateFee }
            : {}),
          ...(input.installmentIncludeInDemand !== undefined
            ? { installmentIncludeInDemand: input.installmentIncludeInDemand }
            : {}),
          ...(input.installmentShowBreakdown !== undefined
            ? { installmentShowBreakdown: input.installmentShowBreakdown }
            : {}),
          ...(input.installmentAllowPartial !== undefined
            ? { installmentAllowPartial: input.installmentAllowPartial }
            : {}),
          ...(input.installmentAutoUpdateOutstanding !== undefined
            ? { installmentAutoUpdateOutstanding: input.installmentAutoUpdateOutstanding }
            : {}),
          ...(input.installmentSendReminders !== undefined
            ? { installmentSendReminders: input.installmentSendReminders }
            : {}),
          ...(input.installmentIncludeInLedger !== undefined
            ? { installmentIncludeInLedger: input.installmentIncludeInLedger }
            : {}),
          ...(input.installmentAllowReschedule !== undefined
            ? { installmentAllowReschedule: input.installmentAllowReschedule }
            : {}),
          ...(input.installmentPlans !== undefined ? { installmentPlans: input.installmentPlans } : {}),
        },
      }));
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.settings_updated",
        entityType: "fee_settings",
        entityId: actor.schoolId,
        details: { actorRole: actor.role, receiptPrefix: input.receiptPrefix },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return {};
    }

    if (input.action === "QUICK_BOOTSTRAP_FEES") {
      const asPlatformAdmin = isPlatformRole(actor.role);
      const [academicSnap, studentSnap] = await Promise.all([
        academicsRepository.getSnapshot(actor.schoolId, { asPlatformAdmin }),
        studentRepository.getSnapshot(actor.schoolId, { asPlatformAdmin }),
      ]);
      const targetYear =
        input.academicYear?.trim() ||
        academicSnap.sessions.find((s) => s.isCurrent)?.name ||
        studentSnap.academicYears[0] ||
        "2026 – 2027";

      const derivedClassSet = new Set<string>();
      for (const cls of academicSnap.classes) derivedClassSet.add(cls.name);
      for (const stu of studentSnap.students) derivedClassSet.add(stu.currentGrade);
      const targetClasses =
        input.classNames && input.classNames.length > 0
          ? Array.from(new Set(input.classNames.map((c) => c.trim()).filter(Boolean)))
          : derivedClassSet.size > 0
            ? Array.from(derivedClassSet).sort().slice(0, 15)
            : ["Class I", "Class V"];

      const dueDateIso = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
      let createdHeadsCount = 0;
      let createdStructuresCount = 0;

      await feesRepository.mutate(actor.schoolId, (state) => {
        const starterCategories = [
          {
            code: "TUITION",
            name: "Tuition Fee",
            description: "Core monthly or term academic tuition",
          },
          {
            code: "EXAM",
            name: "Examination Fee",
            description: "Periodic assessments & board exam charges",
          },
          {
            code: "TRANSPORT",
            name: "Transport Fee",
            description: "School bus route & conveyance fee",
          },
          {
            code: "MISCELLANEOUS",
            name: "Lab & Facilities",
            description: "Computer lab, library, and campus facilities",
          },
        ];

        const nextCategories = [...state.feeCategories];
        for (const cat of starterCategories) {
          const exists = nextCategories.some(
            (c) =>
              c.code.toUpperCase() === cat.code ||
              c.name.toLowerCase() === cat.name.toLowerCase(),
          );
          if (!exists) {
            nextCategories.push({
              id: randomUUID(),
              name: cat.name,
              code: cat.code,
              description: cat.description,
              isActive: true,
              sortOrder: nextCategories.length + 1,
              createdAt: nowIso,
            });
          }
        }

        const starterHeads: Array<{
          code: string;
          name: string;
          category: FeeHeadRecord["category"];
          frequency: FeeHeadRecord["frequency"];
          defaultAmountPaise: number;
          description: string;
        }> = [
          {
            code: "TUI",
            name: "Tuition Fee",
            category: "TUITION",
            frequency: "MONTHLY",
            defaultAmountPaise: 250_000,
            description: "Standard monthly tuition fee",
          },
          {
            code: "EXM",
            name: "Examination Fee",
            category: "EXAM",
            frequency: "TERM",
            defaultAmountPaise: 120_000,
            description: "Half-yearly & annual exam charges",
          },
          {
            code: "LAB",
            name: "Computer & Lab Fee",
            category: "LABORATORY",
            frequency: "TERM",
            defaultAmountPaise: 80_000,
            description: "Science & computer laboratory access",
          },
          {
            code: "TRN",
            name: "Transport Fee",
            category: "TRANSPORT",
            frequency: "MONTHLY",
            defaultAmountPaise: 150_000,
            description: "Optional school bus transport fee",
          },
        ];

        const nextHeads = [...state.feeHeads];
        for (const item of starterHeads) {
          const exists = nextHeads.some(
            (h) =>
              h.code.toUpperCase() === item.code ||
              h.name.toLowerCase() === item.name.toLowerCase(),
          );
          if (!exists) {
            nextHeads.push({
              id: randomUUID(),
              schoolId: actor.schoolId,
              code: item.code,
              name: item.name,
              category: item.category,
              frequency: item.frequency,
              defaultAmountPaise: item.defaultAmountPaise,
              description: item.description,
              isActive: true,
              applicableFor: "ALL_CLASSES",
              billingType: "FIXED_AMOUNT",
              includeInStructure: item.category !== "TRANSPORT",
              allowConcession: true,
              allowPartialPayment: true,
              recurringAutoGenerate: false,
              createdAt: nowIso,
            });
            createdHeadsCount += 1;
          }
        }

        const nextStructures = [...state.feeStructures];
        if (input.createStructures !== false) {
          const structureHeads = nextHeads.filter(
            (h) => h.isActive && h.includeInStructure !== false,
          );
          const fallbackHeads =
            structureHeads.length > 0 ? structureHeads.slice(0, 4) : nextHeads.slice(0, 3);

          if (fallbackHeads.length > 0) {
            for (const cls of targetClasses) {
              const hasForClass = nextStructures.some(
                (s) =>
                  s.className.trim().toLowerCase() === cls.trim().toLowerCase() &&
                  s.academicYear === targetYear,
              );
              if (hasForClass) continue;

              const lines: FeeStructureLineRecord[] = fallbackHeads.map((h) => ({
                id: randomUUID(),
                feeHeadId: h.id,
                feeHeadName: h.name,
                category: h.category,
                amountPaise: h.defaultAmountPaise,
                dueDate: dueDateIso,
              }));
              const totalAmountPaise = lines.reduce((sum, l) => sum + l.amountPaise, 0);
              nextStructures.push({
                id: randomUUID(),
                schoolId: actor.schoolId,
                name: `${cls} Standard Fee Plan`,
                academicYear: targetYear,
                className: cls,
                frequency: "TERM",
                isActive: true,
                description: "Starter class fee structure created via Quick Setup",
                allowPartialPayment: true,
                allowConcession: true,
                enableInstallments: false,
                lines,
                totalAmountPaise,
                createdByName: actor.userName,
                createdAt: nowIso,
                updatedAt: nowIso,
              });
              createdStructuresCount += 1;
            }
          }
        }

        return {
          ...state,
          feeCategories: nextCategories,
          feeHeads: nextHeads,
          feeStructures: nextStructures,
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.quick_bootstrapped",
        entityType: "fee_structure",
        entityId: actor.schoolId,
        details: {
          actorRole: actor.role,
          academicYear: targetYear,
          createdHeadsCount,
          createdStructuresCount,
          targetClasses,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return { createdHeadsCount, createdStructuresCount };
    }

    if (input.action === "SEND_FEE_REMINDER") {
      const requestedIds = Array.from(new Set(input.studentIds));
      const [state, studentSnap] = await Promise.all([
        feesRepository.read(actor.schoolId),
        studentRepository.getSnapshot(actor.schoolId, {
          asPlatformAdmin: isPlatformRole(actor.role),
        }),
      ]);

      const requestedSet = new Set(requestedIds);
      const matchedStudents = studentSnap.students.filter((s) => requestedSet.has(s.id));
      if (matchedStudents.length === 0) {
        throw new NotFoundError("No matching students found in school tenant.");
      }

      const dueLedgers = matchedStudents
        .map((s) =>
          computeStudentFeeLedgerSummary({
            student: {
              id: s.id,
              studentName: s.studentName,
              admissionNumber: s.admissionNumber,
              className: s.currentGrade,
              sectionName: s.currentSection || "A",
              academicYear: s.currentAcademicYear,
            },
            assignments: state.assignments,
            concessions: state.concessions,
            payments: state.payments,
            todayIso,
          }),
        )
        .filter((l) => l.outstandingPaise > 0);

      if (dueLedgers.length === 0) {
        throw new ValidationError("Selected students have no outstanding fee dues.");
      }

      const byClassSection = new Map<
        string,
        { className: string; sectionName: string; items: StudentFeeLedgerSummary[] }
      >();
      for (const ledger of dueLedgers) {
        const key = `${ledger.className}::${ledger.sectionName || "A"}`;
        const group = byClassSection.get(key) ?? {
          className: ledger.className,
          sectionName: ledger.sectionName || "A",
          items: [],
        };
        group.items.push(ledger);
        byClassSection.set(key, group);
      }

      await communicationStore.saveState(actor.schoolId, (commsState) => {
        const newNotifications = Array.from(byClassSection.values()).map((group) => {
          const single = group.items.length === 1 ? group.items[0]! : null;
          const customNote = input.customMessage?.trim();
          const title = single
            ? `Fee Due Reminder · ${single.className}-${single.sectionName}`
            : `Fee Payment Reminder · ${group.className}-${group.sectionName}`;
          const message = customNote
            ? customNote
            : single
              ? `Outstanding school fee of ${formatInrFromPaise(single.outstandingPaise)}${single.nextDueDate ? ` (due ${single.nextDueDate})` : ""}. Please review the Fees section in your portal or app.`
              : `Fee installment payment reminder for ${group.className}-${group.sectionName}. Please check the Fees section in your ScholoNix portal for student balance & receipts.`;

          return {
            id: randomUUID(),
            noticeId: null,
            title,
            message,
            category: "FEE_REMINDER",
            targetScope: "CLASSES" as const,
            targetClasses: [group.className],
            targetSections: [group.sectionName],
            audienceRoles: ["PARENT", "STUDENT"] as Array<"PARENT" | "STUDENT">,
            createdAt: nowIso,
            readByUserIds: [],
          };
        });

        return {
          ...commsState,
          inAppNotifications: [...newNotifications, ...commsState.inAppNotifications].slice(
            0,
            200,
          ),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.reminder_sent",
        entityType: "fee_reminder",
        entityId: actor.schoolId,
        details: {
          actorRole: actor.role,
          remindedCount: dueLedgers.length,
          studentIds: dueLedgers.map((l) => l.studentId).slice(0, 50),
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return { remindedCount: dueLedgers.length };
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
      feesRepository.read(params.actor.schoolId),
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
      feesRepository.read(params.actor.schoolId),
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

  async recordPortalOnlinePayment(params: {
    actor: FeesActorContext;
    studentId: string;
    feeLabels: string[];
    assignmentIds?: string[];
    categories?: string[];
    amountPaise: number;
    paymentMode: FeeReceiptPaymentRecord["paymentMode"];
    idempotencyKey: string;
    referenceNo?: string | null;
  }) {
    const { actor } = params;
    authorize({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "fees:read");

    const upperRole = String(actor.role || "").toUpperCase();
    const isPortalSelf = isStudentOrGuardianRole(upperRole);
    const isAdminWriter =
      upperRole === "SCHOOL_ADMIN" ||
      upperRole === "PRINCIPAL" ||
      upperRole === "ACCOUNTANT" ||
      upperRole === "PLATFORM_SUPER_ADMIN";
    if (!isPortalSelf && !isAdminWriter) {
      throw new AuthorizationError("You do not have permission to initiate student fee payments.");
    }

    const ownedIds = await resolveOwnedStudentIdsForPortalActor({
      schoolId: actor.schoolId,
      actor,
    });
    if (ownedIds && !ownedIds.has(params.studentId)) {
      throw new AuthorizationError(
        "You are not authorized to initiate fee payment for another student.",
      );
    }

    if (!Number.isSafeInteger(params.amountPaise) || params.amountPaise <= 0) {
      throw new ValidationError("Fee payment amount must be a positive integer paise value.");
    }

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });
    const student = studentSnap.students.find((s) => s.id === params.studentId);
    if (!student) {
      throw new NotFoundError("Student not found in school tenant.");
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    const rosterOption: FeesRosterStudentOption = {
      id: student.id,
      studentName: student.studentName,
      admissionNumber: student.admissionNumber,
      className: student.currentGrade,
      sectionName: student.currentSection || "A",
      academicYear: student.currentAcademicYear,
    };

    let settledPayment!: FeeReceiptPaymentRecord;
    let wasDuplicate = false;

    const updatedState = await feesRepository.mutate(actor.schoolId, (state) => {
      const existing = state.payments.find(
        (p) => p.idempotencyKey === params.idempotencyKey && p.studentId === student.id && !p.isReversed,
      );
      if (existing) {
        settledPayment = existing;
        wasDuplicate = true;
        return state;
      }

      const ledger = computeStudentFeeLedgerSummary({
        student: rosterOption,
        assignments: state.assignments,
        concessions: state.concessions,
        payments: state.payments,
        todayIso,
      });

      const stuAssignments = state.assignments.filter((a) => a.studentId === student.id);
      const stuActivePayments = state.payments.filter(
        (p) => p.studentId === student.id && !p.isReversed,
      );

      let canonicalLabels = params.feeLabels;
      if (params.assignmentIds && params.assignmentIds.length > 0) {
        const idSet = new Set(params.assignmentIds);
        const matched = stuAssignments.filter((a) => idSet.has(a.id));
        if (matched.length === 0) {
          throw new ValidationError("Selected fee categories/items were not found for this student.");
        }
        canonicalLabels = Array.from(new Set(matched.map((m) => m.feeHeadName)));

        const currentAlloc = buildPortalFeeBreakdownAndInvoices({
          assignments: stuAssignments,
          concessionPaise: ledger.concessionPaise,
          paidPaise: ledger.paidPaise,
          payments: stuActivePayments,
          todayIso,
        });
        const selectedDuePaise = currentAlloc.feeAssignments
          .filter((a) => idSet.has(a.id))
          .reduce((sum, a) => sum + a.duePaise, 0);
        if (selectedDuePaise <= 0) {
          throw new ValidationError("Selected fee categories are already paid.");
        }
        if (params.amountPaise > selectedDuePaise) {
          throw new ValidationError(
            `Payment amount exceeds selected category balance (${formatInrFromPaise(selectedDuePaise)}).`,
          );
        }
      } else if (ledger.outstandingPaise > 0 && params.amountPaise > ledger.outstandingPaise) {
        throw new ValidationError(
          "Payment amount exceeds the student's current outstanding fee balance.",
        );
      }

      if (ledger.outstandingPaise <= 0) {
        throw new ValidationError("All fee dues are already paid for this student.");
      }

      const paymentType: FeeReceiptPaymentRecord["paymentType"] =
        params.amountPaise < ledger.outstandingPaise ? "PARTIAL" : "FULL";
      const fiscalYear = new Date(`${todayIso}T00:00:00Z`).getUTCFullYear() || new Date().getUTCFullYear();
      const seq = state.nextReceiptSequence;
      const receiptNumber = formatReceiptNumber(fiscalYear, seq);
      const feeHeadLabel = canonicalLabels.join(", ").slice(0, 120) || "School Fee";

      settledPayment = {
        id: randomUUID(),
        schoolId: actor.schoolId,
        studentId: student.id,
        studentName: student.studentName,
        admissionNumber: student.admissionNumber,
        className: student.currentGrade,
        sectionName: student.currentSection || "A",
        academicYear: student.currentAcademicYear,
        receiptNumber,
        idempotencyKey: params.idempotencyKey,
        feeHeadLabel,
        paymentType,
        amountPaise: params.amountPaise,
        paymentDate: todayIso,
        paymentMode: params.paymentMode,
        referenceNo: params.referenceNo ?? receiptNumber,
        remarks: `Online mobile fee payment (${feeHeadLabel})`,
        isReversed: false,
        reversedReason: null,
        reversedAt: null,
        recordedByName: actor.userName,
        createdAt: nowIso,
      };

      return {
        ...state,
        nextReceiptSequence: seq + 1,
        payments: [settledPayment, ...state.payments],
      };
    });

    if (!wasDuplicate) {
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "school.fees.portal_payment_recorded",
        entityType: "fee_payment",
        entityId: settledPayment.id,
        details: {
          actorRole: actor.role,
          receiptNumber: settledPayment.receiptNumber,
          studentId: student.id,
          amountPaise: settledPayment.amountPaise,
          paymentType: settledPayment.paymentType,
          paymentMode: settledPayment.paymentMode,
          feeHeadLabel: settledPayment.feeHeadLabel,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
    }

    const finalLedger = computeStudentFeeLedgerSummary({
      student: rosterOption,
      assignments: updatedState.assignments,
      concessions: updatedState.concessions,
      payments: updatedState.payments,
      todayIso,
    });
    const finalAssignments = updatedState.assignments.filter((a) => a.studentId === student.id);
    const finalAllPayments = updatedState.payments.filter((p) => p.studentId === student.id);
    const finalActivePayments = finalAllPayments.filter((p) => !p.isReversed);
    const { feeAssignments, invoices } = buildPortalFeeBreakdownAndInvoices({
      assignments: finalAssignments,
      concessionPaise: finalLedger.concessionPaise,
      paidPaise: finalLedger.paidPaise,
      payments: finalActivePayments,
      todayIso,
    });

    return {
      payment: settledPayment,
      feeSummary: {
        totalFeePaise: finalLedger.grossFeePaise,
        concessionPaise: finalLedger.concessionPaise,
        paidPaise: finalLedger.paidPaise,
        outstandingPaise: finalLedger.outstandingPaise,
        recentReceipts: finalActivePayments.slice(0, 10).map((p) => ({
          id: p.id,
          receiptNumber: p.receiptNumber,
          feeHead: p.feeHeadLabel,
          amountPaise: p.amountPaise,
          paymentDate: p.paymentDate,
          paymentMode: p.paymentMode,
          academicYear: p.academicYear,
          paymentType: p.paymentType,
          referenceNo: p.referenceNo ?? null,
          status: "PAID",
          createdAt: p.createdAt,
        })),
        feeAssignments,
        transactions: finalAllPayments.slice(0, 60).map((p) => ({
          id: p.id,
          receiptNumber: p.receiptNumber,
          feeHead: p.feeHeadLabel,
          amountPaise: p.amountPaise,
          paymentDate: p.paymentDate,
          paymentMode: p.paymentMode,
          academicYear: p.academicYear,
          paymentType: p.paymentType,
          referenceNo: p.referenceNo ?? null,
          status: p.isReversed ? "REFUNDED" : "PAID",
          createdAt: p.createdAt,
        })),
        invoices,
      },
    };
  },
};
