import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tenantCache } from "@/server/integrations/redis";
import { sessionService } from "@/server/auth/session-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { admissionsRepository } from "@/server/school/admissions-repository";
import { schoolDashboardService } from "@/server/school/school-dashboard-service";
import {
  resetInMemoryStudentStoreForTests,
} from "@/server/school/student-repository";
import { resetInMemoryParentStoreForTests } from "@/server/school/parent-repository";
import { studentService } from "@/server/school/student-service";
import { parentService } from "@/server/school/parent-service";

describe("Phase 1 Scalability: Rate Limiting, Dashboard Aggregates, Single-Flight & SQL Cursor Pagination", () => {
  const schoolA = "11111111-1111-4111-8111-eeeeeeeeeee1";
  const schoolB = "22222222-2222-4222-8222-eeeeeeeeeee2";

  const principalA = {
    userId: "scale-user-a",
    userName: "Synthetic Principal A",
    role: "PRINCIPAL",
    schoolId: schoolA,
    schoolSlug: "scale-school-a",
    schoolName: "Scale Academy A",
  };

  const principalB = {
    userId: "scale-user-b",
    userName: "Synthetic Principal B",
    role: "PRINCIPAL",
    schoolId: schoolB,
    schoolSlug: "scale-school-b",
    schoolName: "Scale Academy B",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    resetInMemoryStudentStoreForTests();
    resetInMemoryParentStoreForTests();

    const cacheMem = new Map<string, unknown>();
    vi.spyOn(tenantCache, "get").mockImplementation(async (sid, key) => {
      return (cacheMem.get(`${sid}:${key}`) as never) ?? null;
    });
    vi.spyOn(tenantCache, "set").mockImplementation(async (sid, key, val) => {
      cacheMem.set(`${sid}:${key}`, val);
    });
    vi.spyOn(tenantCache, "del").mockImplementation(async (sid, key) => {
      cacheMem.delete(`${sid}:${key}`);
    });
  });

  it("enforces tenant-scoped API rate limits on /api/school/* without leaking across schools", async () => {
    const getSessSpy = vi.spyOn(sessionService, "getSessionFromRequest");
    getSessSpy.mockResolvedValue({
      user: {
        id: "rl-user-1",
        name: "Synthetic Admin",
        role: "SCHOOL_ADMIN",
        schoolId: schoolA,
      } as never,
      school: {
        id: schoolA,
        name: "Scale Academy A",
        slug: "scale-school-a",
      } as never,
      expiresAt: new Date(Date.now() + 60_000),
    } as never);

    const reqA = () => new NextRequest("http://localhost/api/school/students");

    const r1 = await resolveApiTenantActor(reqA(), { rateLimit: 2, windowSeconds: 60 });
    expect("ctx" in r1).toBe(true);
    const r2 = await resolveApiTenantActor(reqA(), { rateLimit: 2, windowSeconds: 60 });
    expect("ctx" in r2).toBe(true);

    const r3 = await resolveApiTenantActor(reqA(), { rateLimit: 2, windowSeconds: 60 });
    expect("response" in r3).toBe(true);
    if ("response" in r3) {
      expect(r3.response.status).toBe(429);
      expect(r3.response.headers.get("X-RateLimit-Limit")).toBe("2");
      expect(r3.response.headers.get("Retry-After")).toBeTruthy();
    }

    // Distinct tenant & user bucket must remain unaffected
    getSessSpy.mockResolvedValueOnce({
      user: {
        id: "rl-user-2",
        name: "Synthetic Admin B",
        role: "SCHOOL_ADMIN",
        schoolId: schoolB,
      } as never,
      school: {
        id: schoolB,
        name: "Scale Academy B",
        slug: "scale-school-b",
      } as never,
      expiresAt: new Date(Date.now() + 60_000),
    } as never);
    const rB = await resolveApiTenantActor(reqA(), { rateLimit: 2, windowSeconds: 60 });
    expect("ctx" in rB).toBe(true);
  });

  it("uses SQL dashboard aggregates instead of full snapshot and coalesces concurrent misses via single-flight", async () => {
    const snapshotSpy = vi.spyOn(admissionsRepository, "getTenantSnapshot");
    const aggSpy = vi
      .spyOn(admissionsRepository, "getDashboardAggregateSummary")
      .mockImplementation(async (sid) => {
        await new Promise((r) => setTimeout(r, 15));
        return {
          schoolId: sid,
          enquiriesCount: 120,
          totalApplications: 80,
          pendingApplications: 25,
          shortlistedPipeline: 45,
          admittedCount: 40,
          activeStudentsCount: 2450,
          activeStaffCount: 140,
          recentApplications: [],
          recentActivities: [],
        };
      });

    const schoolObj = {
      id: schoolA,
      name: "Scale Academy A",
      slug: "scale-school-a",
      uniqueId: null,
      code: "SCA",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
    } as never;
    const userObj = {
      id: principalA.userId,
      name: principalA.userName,
      role: principalA.role,
      schoolId: schoolA,
    };

    const [first, second] = await Promise.all([
      schoolDashboardService.getDashboardDataFromSession(schoolObj, userObj),
      schoolDashboardService.getDashboardDataFromSession(schoolObj, userObj),
    ]);

    expect(snapshotSpy).not.toHaveBeenCalled();
    expect(aggSpy).toHaveBeenCalledTimes(1);
    expect(first.data.kpis.totalStudents.value).toBe(2450);
    expect(first.data.kpis.totalStaff.value).toBe(140);
    expect(second.data.admissionFunnel.enquiries).toBe(120);
  });

  it("supports offset & keyset cursor pagination across Students & Parents directories with strict tenant/self scoping", async () => {
    for (let i = 1; i <= 5; i += 1) {
      await studentService.createStudent(principalA, {
        studentName: `Synthetic Student 0${i}`,
        academicYear: "2026 – 2027",
        grade: "Class V",
        section: "A",
        status: "ACTIVE",
        admissionType: "FRESH",
        guardianName: `Synthetic Guardian 0${i}`,
        guardianRelation: "Parent",
        guardianPhone: `981001000${i}`,
      });
    }

    const stuPage1 = await studentService.getPaginatedDirectory(principalA, {
      page: 1,
      pageSize: 2,
      sortBy: "studentName",
      sortDir: "asc",
    });
    expect(stuPage1.total).toBe(5);
    expect(stuPage1.totalPages).toBe(3);
    expect(stuPage1.students).toHaveLength(2);
    expect(stuPage1.nextCursor).toBeTruthy();

    const stuCursor2 = await studentService.getPaginatedDirectory(principalA, {
      pageSize: 2,
      sortBy: "studentName",
      sortDir: "asc",
      cursorId: stuPage1.nextCursor!,
    });
    expect(stuCursor2.students).toHaveLength(2);
    expect(stuCursor2.students.map((s) => s.id)).not.toContain(stuPage1.students[0]?.id);

    const stuSchoolB = await studentService.getPaginatedDirectory(principalB, { pageSize: 10 });
    expect(stuSchoolB.total).toBe(0);

    await parentService.createGuardian(principalA, {
      fullName: "Synthetic Parent Alpha",
      phone: "9810020001",
      preferredLanguage: "English",
      allowSharedPhone: false,
    });
    await parentService.createGuardian(principalA, {
      fullName: "Synthetic Parent Beta",
      phone: "9810020002",
      preferredLanguage: "English",
      allowSharedPhone: false,
    });
    await parentService.createGuardian(principalA, {
      fullName: "Synthetic Parent Gamma",
      phone: "9810020003",
      preferredLanguage: "English",
      allowSharedPhone: false,
    });

    const parPage1 = await parentService.getPaginatedDirectory(principalA, {
      page: 1,
      pageSize: 2,
      sortBy: "fullName",
      sortDir: "asc",
    });
    expect(parPage1.total).toBeGreaterThanOrEqual(3);
    expect(parPage1.guardians).toHaveLength(2);
    expect(parPage1.nextCursor).toBeTruthy();

    // Parent role without linked userId must receive 0 guardians (self-scope)
    const parentRoleRes = await parentService.getPaginatedDirectory({
      userId: "unlinked-parent-user",
      userName: "Parent User",
      role: "PARENT",
      schoolId: schoolA,
      schoolSlug: "scale-school-a",
      schoolName: "Scale Academy A",
    });
    expect(parentRoleRes.total).toBe(0);
    expect(parentRoleRes.guardians).toHaveLength(0);
  });
});
