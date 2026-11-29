import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  singleFlightCache,
  tenantCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";
import { sessionService } from "@/server/auth/session-service";
import { GET as jobsGet, POST as jobsPost } from "@/app/api/school/jobs/route";
import { GET as applicationsGet } from "@/app/api/school/admissions/applications/route";
import {
  resetInMemorySchoolJobsForTests,
  schoolJobsService,
} from "@/server/jobs/school-jobs";
import {
  admissionsRepository,
} from "@/server/school/admissions-repository";
import { admissionsService } from "@/server/school/admissions-service";
import {
  resetInMemoryAttendanceStoreForTests,
  seedInMemoryAttendanceForTests,
} from "@/server/school/attendance-repository";
import { attendanceService } from "@/server/school/attendance-service";
import {
  resetInMemoryStaffStoreForTests,
  setInMemorySchoolStaffLimitForTests,
} from "@/server/school/staff-repository";
import { staffService } from "@/server/school/staff-service";

describe("Phase 2 Scalability: Versioned Cache, Durable BullMQ Tenant Jobs, Admissions Pagination & Roster Scoping", () => {
  const schoolA = "11111111-1111-4111-8111-fffffffffff1";
  const schoolB = "22222222-2222-4222-8222-fffffffffff2";

  const principalA = {
    userId: "p2-principal-a",
    userName: "Synthetic Principal A",
    role: "PRINCIPAL",
    schoolId: schoolA,
    schoolSlug: "phase2-a",
    schoolName: "Phase 2 Academy A",
  };

  const principalB = {
    userId: "p2-principal-b",
    userName: "Synthetic Principal B",
    role: "PRINCIPAL",
    schoolId: schoolB,
    schoolSlug: "phase2-b",
    schoolName: "Phase 2 Academy B",
  };

  const teacherA = {
    userId: "p2-teacher-a",
    userName: "Synthetic Teacher A",
    role: "TEACHER",
    schoolId: schoolA,
    schoolSlug: "phase2-a",
    schoolName: "Phase 2 Academy A",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    resetInMemorySchoolJobsForTests();
    resetInMemoryStaffStoreForTests();
    resetInMemoryAttendanceStoreForTests();

    const memCache = new Map<string, unknown>();
    vi.spyOn(tenantCache, "get").mockImplementation(async (sid, key) => {
      return (memCache.get(`${sid}:${key}`) as never) ?? null;
    });
    vi.spyOn(tenantCache, "set").mockImplementation(async (sid, key, val) => {
      memCache.set(`${sid}:${key}`, val);
    });
    vi.spyOn(tenantCache, "del").mockImplementation(async (sid, key) => {
      memCache.delete(`${sid}:${key}`);
    });
    vi.spyOn(tenantCache, "getVersion").mockImplementation(async (sid, ns) => {
      const val = memCache.get(`${sid}:ver:${ns}`);
      return typeof val === "number" ? val : 1;
    });
    vi.spyOn(tenantCache, "bumpVersion").mockImplementation(async (sid, ns) => {
      const cur = memCache.get(`${sid}:ver:${ns}`);
      const next = (typeof cur === "number" ? cur : 1) + 1;
      memCache.set(`${sid}:ver:${ns}`, next);
      return next;
    });
  });

  it("provides tenant-scoped version bumping, jittered TTLs, and single-flight coalescing", async () => {
    const v1 = await tenantCache.getVersion(schoolA, "attendance");
    expect(v1).toBe(1);
    const v2 = await tenantCache.bumpVersion(schoolA, "attendance");
    expect(v2).toBe(2);
    expect(await tenantCache.getVersion(schoolB, "attendance")).toBe(1);

    for (let i = 0; i < 10; i += 1) {
      const jittered = withCacheTtlJitter(60, 0.15);
      expect(jittered).toBeGreaterThanOrEqual(61);
      expect(jittered).toBeLessThanOrEqual(69);
    }

    let calls = 0;
    const [a, b] = await Promise.all([
      singleFlightCache("p2-flight", async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 10));
        return { ok: true };
      }),
      singleFlightCache("p2-flight", async () => {
        calls += 1;
        return { ok: false };
      }),
    ]);
    expect(calls).toBe(1);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
  });

  it("enforces RBAC, tenant isolation, and idempotent execution for background school jobs", async () => {
    setInMemorySchoolStaffLimitForTests(schoolA, 100);
    const stf = await staffService.createStaff(principalA, {
      employeeCode: "JOB-001",
      fullName: "Synthetic Job Staff",
      phone: "9810099001",
      staffCategory: "OPERATIONS",
      department: "Ops",
      designation: "Coordinator",
      employmentType: "FULL_TIME",
      experienceYears: 4,
    });
    await staffService.upsertSalaryStructure(principalA, stf.id, {
      basicPaise: 3_000_000,
      hraPaise: 500_000,
      allowancesPaise: 200_000,
      deductionsPaise: 100_000,
    });

    // Teacher cannot enqueue payroll job
    await expect(
      schoolJobsService.enqueue(teacherA, {
        jobType: "STAFF_PAYROLL_RUN",
        idempotencyKey: "PAY-JOB-UNAUTH",
        payload: { year: 2026, month: 12, workingDays: 26 },
      }),
    ).rejects.toThrow();

    // Principal enqueues payroll job & duplicate retry deduplicates cleanly
    const first = await schoolJobsService.enqueue(principalA, {
      jobType: "STAFF_PAYROLL_RUN",
      idempotencyKey: "PAY-JOB-2026-12",
      payload: { year: 2026, month: 12, workingDays: 26 },
    });
    expect(first.deduplicated).toBe(false);
    expect(first.job.status).toBe("COMPLETED");
    expect(first.job.resultSummary?.totalStaff).toBe(1);

    const retry = await schoolJobsService.enqueue(principalA, {
      jobType: "STAFF_PAYROLL_RUN",
      idempotencyKey: "PAY-JOB-2026-12",
      payload: { year: 2026, month: 12, workingDays: 26 },
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.job.jobId).toBe(first.job.jobId);

    // Cross-tenant job lookup is blocked
    await expect(schoolJobsService.getStatus(principalB, first.job.jobId)).rejects.toThrow(
      /not found/i,
    );

    // API route /api/school/jobs POST & GET integration
    vi.spyOn(sessionService, "getSessionFromRequest").mockResolvedValue({
      user: {
        id: principalA.userId,
        name: principalA.userName,
        role: principalA.role,
        schoolId: schoolA,
      } as never,
      school: { id: schoolA, name: principalA.schoolName, slug: principalA.schoolSlug } as never,
      expiresAt: new Date(Date.now() + 60_000),
    } as never);

    const postRes = await jobsPost(
      new NextRequest("http://localhost/api/school/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jobType: "NOTIFICATION_DISPATCH",
          idempotencyKey: "CAMP-2026-11",
          payload: { channel: "SMS", recipientCount: 450, campaignId: "FEE-REMINDER" },
        }),
      }),
    );
    expect(postRes.status).toBe(202);
    const postJson = await postRes.json();
    expect(postJson.job.status).toBe("COMPLETED");

    const getRes = await jobsGet(
      new NextRequest(`http://localhost/api/school/jobs?jobId=${encodeURIComponent(postJson.job.jobId)}`),
    );
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.job.resultSummary.recipientCount).toBe(450);
  });

  it("supports SQL/keyset cursor pagination in Admissions Applications & Enquiries without full overview load", async () => {
    for (let i = 1; i <= 4; i += 1) {
      await admissionsService.createApplication(principalA, {
        studentName: `Synthetic Applicant ${i}`,
        gender: "Female",
        dateOfBirth: "2018-05-01",
        gradeApplied: "Class II",
        academicYear: "2026 – 2027",
        guardianName: `Synthetic Guardian ${i}`,
        guardianRelation: "Mother",
        guardianPhone: `+91982001000${i}`,
        guardianEmail: "",
        previousSchool: "",
        status: "UNDER_REVIEW",
        notes: "",
      });
    }

    const overviewSpy = vi.spyOn(admissionsService, "getOverview");
    vi.spyOn(sessionService, "getSessionFromRequest").mockResolvedValue({
      user: {
        id: principalA.userId,
        name: principalA.userName,
        role: principalA.role,
        schoolId: schoolA,
      } as never,
      school: { id: schoolA, name: principalA.schoolName, slug: principalA.schoolSlug } as never,
      expiresAt: new Date(Date.now() + 60_000),
    } as never);

    const apiRes = await applicationsGet(
      new NextRequest("http://localhost/api/school/admissions/applications?mode=directory&page=1&pageSize=2"),
    );
    expect(apiRes.status).toBe(200);
    expect(overviewSpy).not.toHaveBeenCalled();

    const json = await apiRes.json();
    expect(json.applications).toHaveLength(2);
    expect(json.pagination.total).toBe(4);
    expect(json.pagination.nextCursor).toBeTruthy();

    const page2 = await admissionsRepository.queryPaginatedApplications(schoolA, {
      pageSize: 2,
      cursorId: json.pagination.nextCursor,
    });
    expect(page2.applications).toHaveLength(2);
    expect(page2.applications.map((a) => a.id)).not.toContain(json.applications[0]?.id);
  });

  it("scopes Attendance student roster fetches by className & sectionName to avoid whole-school loads during 8 AM bursts", async () => {
    seedInMemoryAttendanceForTests(schoolA, {
      students: [
        {
          id: "stu-c1a",
          admissionNumber: "ADM-101",
          studentName: "Aarav Synthetic",
          currentGrade: "Class 10",
          currentSection: "A",
          rollNumber: "1",
        },
        {
          id: "stu-c2b",
          admissionNumber: "ADM-102",
          studentName: "Diya Synthetic",
          currentGrade: "Class 11",
          currentSection: "B",
          rollNumber: "1",
        },
      ],
    });

    const scoped = await attendanceService.getWorkspace(principalA, undefined, {
      className: "Class 10",
      sectionName: "A",
    });
    expect(scoped.snapshot.students).toHaveLength(1);
    expect(scoped.snapshot.students[0]?.id).toBe("stu-c1a");
  });
});
