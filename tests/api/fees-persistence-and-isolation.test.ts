import { describe, expect, it } from "vitest";
import { feesService } from "@/server/school/fees-service";

describe("Fees Normalized Repository & Cross-Tenant Isolation", () => {
  it("isolates fee categories, fee settings, and fee heads across distinct schools", async () => {
    const actorA = {
      userId: "user-a",
      userName: "Admin A",
      role: "SCHOOL_ADMIN",
      schoolId: "00000000-0000-4000-8000-0000000000a1",
      schoolSlug: "school-a",
      schoolName: "School A",
    };
    const actorB = {
      userId: "user-b",
      userName: "Admin B",
      role: "SCHOOL_ADMIN",
      schoolId: "00000000-0000-4000-8000-0000000000b2",
      schoolSlug: "school-b",
      schoolName: "School B",
    };

    await feesService.applyAction(actorA, {
      action: "CREATE_FEE_CATEGORY",
      name: "Robotics Lab Fee",
      code: "ROBOTICS",
      description: "School A only",
    });

    await feesService.applyAction(actorA, {
      action: "UPDATE_FEE_SETTINGS",
      receiptPrefix: "SCHA",
      defaultDueDays: 20,
      allowPartialPayments: true,
      allowAdvancePayments: false,
      autoGenerateReceipts: true,
      lateFeeEnabled: true,
      lateFeeAmountPaise: 50_000,
    });

    const wsA = await feesService.getWorkspace(actorA);
    const wsB = await feesService.getWorkspace(actorB);

    expect(wsA.feeCategories?.some((c) => c.code === "ROBOTICS")).toBe(true);
    expect(wsA.feeSettings?.receiptPrefix).toBe("SCHA");
    expect(wsA.feeSettings?.lateFeeAmountPaise).toBe(50_000);

    expect(wsB.feeCategories?.some((c) => c.code === "ROBOTICS")).toBe(false);
    expect(wsB.feeSettings?.receiptPrefix).toBe("FEE");
    expect(wsB.feeSettings?.lateFeeEnabled).toBe(false);

    // Fee Heads CRUD + Tenant Isolation
    const created = await feesService.applyAction(actorA, {
      action: "CREATE_FEE_HEAD",
      code: "TUI",
      name: "Tuition Fee",
      category: "TUITION",
      frequency: "MONTHLY",
      defaultAmountPaise: 300_000,
    });
    expect(created.feeHeadId).toBeTruthy();

    await feesService.applyAction(actorA, {
      action: "UPDATE_FEE_HEAD",
      headId: created.feeHeadId!,
      isActive: false,
      defaultAmountPaise: 350_000,
    });

    const wsA2 = await feesService.getWorkspace(actorA);
    const wsB2 = await feesService.getWorkspace(actorB);
    const headA = wsA2.feeHeads.find((h) => h.id === created.feeHeadId);
    expect(headA?.isActive).toBe(false);
    expect(headA?.defaultAmountPaise).toBe(350_000);
    expect(wsB2.feeHeads.some((h) => h.id === created.feeHeadId)).toBe(false);

    await feesService.applyAction(actorA, {
      action: "DELETE_FEE_HEAD",
      headId: created.feeHeadId!,
    });
    const wsA3 = await feesService.getWorkspace(actorA);
    expect(wsA3.feeHeads.some((h) => h.id === created.feeHeadId)).toBe(false);

    // Role-wise CRUD enforcement for Fee Categories
    const accountant = { ...actorA, userId: "user-acc", role: "ACCOUNTANT" };
    const teacher = { ...actorA, userId: "user-tch", role: "TEACHER" };
    const student = { ...actorA, userId: "user-stu", role: "STUDENT" };

    const catCreated = await feesService.applyAction(accountant, {
      action: "CREATE_FEE_CATEGORY",
      name: "Co-Curricular",
      code: "COCURRICULAR",
      description: "Clubs and activities",
    });
    expect(catCreated.feeHeadId).toBeTruthy();

    await feesService.applyAction(accountant, {
      action: "UPDATE_FEE_CATEGORY",
      categoryId: catCreated.feeHeadId!,
      name: "Co-Curricular Activities",
      description: "Updated clubs",
      isActive: true,
    });

    await expect(
      feesService.applyAction(teacher, {
        action: "CREATE_FEE_CATEGORY",
        name: "Unauthorized",
        code: "UNAUTH",
      }),
    ).rejects.toThrow();

    await expect(
      feesService.applyAction(student, {
        action: "DELETE_FEE_CATEGORY",
        categoryId: catCreated.feeHeadId!,
      }),
    ).rejects.toThrow();

    await feesService.applyAction(actorA, {
      action: "DELETE_FEE_CATEGORY",
      categoryId: catCreated.feeHeadId!,
    });

    // Role-wise CRUD enforcement for Fee Structures
    const headForStruct = await feesService.applyAction(accountant, {
      action: "CREATE_FEE_HEAD",
      code: "STRH",
      name: "Structure Head",
      category: "TUITION",
      frequency: "MONTHLY",
      defaultAmountPaise: 250_000,
    });
    const structCreated = await feesService.applyAction(accountant, {
      action: "CREATE_FEE_STRUCTURE",
      name: "Class I – V (Regular)",
      academicYear: "2025 – 2026",
      className: "Class I",
      frequency: "MONTHLY",
      isActive: true,
      lines: [
        {
          feeHeadId: headForStruct.feeHeadId!,
          amountPaise: 250_000,
          dueDate: "2026-12-10",
        },
      ],
    });
    expect(structCreated.structureId).toBeTruthy();

    await feesService.applyAction(accountant, {
      action: "UPDATE_FEE_STRUCTURE",
      structureId: structCreated.structureId!,
      name: "Class I – V (Updated)",
      isActive: false,
    });

    await expect(
      feesService.applyAction(teacher, {
        action: "DELETE_FEE_STRUCTURE",
        structureId: structCreated.structureId!,
      }),
    ).rejects.toThrow();

    await expect(
      feesService.applyAction(student, {
        action: "UPDATE_FEE_STRUCTURE",
        structureId: structCreated.structureId!,
        name: "Hacked",
      }),
    ).rejects.toThrow();

    await feesService.applyAction(actorA, {
      action: "DELETE_FEE_STRUCTURE",
      structureId: structCreated.structureId!,
    });

    // Role-wise CRUD for Fee Assignments (Teacher/Student rejected)
    await expect(
      feesService.applyAction(teacher, {
        action: "UPDATE_FEE_ASSIGNMENT",
        assignmentIds: ["missing-id"],
        dueDate: "2026-12-30",
      }),
    ).rejects.toThrow();

    await expect(
      feesService.applyAction(student, {
        action: "DELETE_FEE_ASSIGNMENT",
        assignmentIds: ["missing-id"],
      }),
    ).rejects.toThrow();

    // Role-wise CRUD for Fee Concession Rules (Accountant allowed; Teacher/Student rejected)
    const ruleCreated = await feesService.applyAction(accountant, {
      action: "CREATE_CONCESSION_RULE",
      name: "Merit Scholarship",
      concessionCategory: "SCHOLARSHIP",
      valueType: "PERCENTAGE",
      value: 50,
      applicableFor: "Selected Students",
      validFrom: "2025-04-01",
      validTo: "2026-03-31",
      isActive: true,
    });
    expect(ruleCreated.concessionId).toBeTruthy();

    await feesService.applyAction(accountant, {
      action: "UPDATE_CONCESSION_RULE",
      ruleId: ruleCreated.concessionId!,
      value: 40,
      isActive: false,
    });

    await expect(
      feesService.applyAction(teacher, {
        action: "CREATE_CONCESSION_RULE",
        name: "Unauthorized Rule",
        concessionCategory: "DISCOUNT",
        valueType: "PERCENTAGE",
        value: 10,
        applicableFor: "All",
        validFrom: "2025-04-01",
        validTo: "2026-03-31",
      }),
    ).rejects.toThrow();

    await expect(
      feesService.applyAction(student, {
        action: "DELETE_CONCESSION_RULE",
        ruleId: ruleCreated.concessionId!,
      }),
    ).rejects.toThrow();

    await feesService.applyAction(actorA, {
      action: "DELETE_CONCESSION_RULE",
      ruleId: ruleCreated.concessionId!,
    });

    // Role-wise CRUD for Activity Fees (Accountant allowed; Teacher/Student rejected)
    const activityCreated = await feesService.applyAction(accountant, {
      action: "CREATE_ACTIVITY_FEE",
      name: "Annual Sports",
      activityType: "SPORTS",
      applicableFor: "Classes I – XII",
      academicYear: "2025-2026",
      amountPaise: 100_000,
      dueDate: "2025-05-15",
      isActive: true,
    });
    expect(activityCreated.feeHeadId).toBeTruthy();

    await feesService.applyAction(accountant, {
      action: "UPDATE_ACTIVITY_FEE",
      activityId: activityCreated.feeHeadId!,
      amountPaise: 120_000,
      isActive: false,
    });

    await expect(
      feesService.applyAction(teacher, {
        action: "CREATE_ACTIVITY_FEE",
        name: "Unauthorized Activity",
        activityType: "EVENT",
        applicableFor: "All",
        academicYear: "2025-2026",
        amountPaise: 50_000,
        dueDate: "2025-05-15",
      }),
    ).rejects.toThrow();

    await expect(
      feesService.applyAction(student, {
        action: "DELETE_ACTIVITY_FEE",
        activityId: activityCreated.feeHeadId!,
      }),
    ).rejects.toThrow();

    await feesService.applyAction(actorA, {
      action: "DELETE_ACTIVITY_FEE",
      activityId: activityCreated.feeHeadId!,
    });

    // Role-wise CRUD for Fee Settings (Accountant allowed; Teacher/Student rejected)
    await feesService.applyAction(accountant, {
      action: "UPDATE_FEE_SETTINGS",
      receiptPrefix: "ACC/RC/",
      defaultDueDays: 10,
      allowPartialPayments: true,
      allowAdvancePayments: false,
      autoGenerateReceipts: true,
      lateFeeEnabled: true,
      lateFeeAmountPaise: 0,
      lateFeeType: "PERCENTAGE",
      lateFeePercent: 2,
      installmentsEnabled: true,
      defaultInstallmentPlan: "QUARTERLY",
    });

    await expect(
      feesService.applyAction(teacher, {
        action: "UPDATE_FEE_SETTINGS",
        receiptPrefix: "HACK",
        defaultDueDays: 10,
        allowPartialPayments: true,
        allowAdvancePayments: true,
        autoGenerateReceipts: true,
        lateFeeEnabled: false,
        lateFeeAmountPaise: 0,
      }),
    ).rejects.toThrow();

    await expect(
      feesService.applyAction(student, {
        action: "UPDATE_FEE_SETTINGS",
        receiptPrefix: "HACK",
        defaultDueDays: 10,
        allowPartialPayments: true,
        allowAdvancePayments: true,
        autoGenerateReceipts: true,
        lateFeeEnabled: false,
        lateFeeAmountPaise: 0,
      }),
    ).rejects.toThrow();
  });
});
