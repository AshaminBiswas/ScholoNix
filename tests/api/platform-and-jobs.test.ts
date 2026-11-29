import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as platformAcademicsOverviewGet } from "@/app/api/platform/academics/overview/route";
import { GET as platformParentsOverviewGet } from "@/app/api/platform/parents/overview/route";
import { GET as platformPromotionsOverviewGet } from "@/app/api/platform/promotions/overview/route";
import {
  GET as platformSchoolAcademicsGet,
  POST as platformSchoolAcademicsPost,
} from "@/app/api/platform/schools/[schoolId]/academics/route";
import {
  GET as platformSchoolParentsGet,
  POST as platformSchoolParentsPost,
} from "@/app/api/platform/schools/[schoolId]/parents/route";
import {
  GET as platformSchoolPromotionsGet,
  PATCH as platformSchoolPromotionsPatch,
  POST as platformSchoolPromotionsPost,
} from "@/app/api/platform/schools/[schoolId]/promotions/route";
import {
  GET as platformSchoolStudentsGet,
  PATCH as platformSchoolStudentsPatch,
  POST as platformSchoolStudentsPost,
} from "@/app/api/platform/schools/[schoolId]/students/route";
import {
  GET as platformStudentDossierGet,
  POST as platformStudentDossierPost,
} from "@/app/api/platform/schools/[schoolId]/students/[studentId]/dossier/route";
import { GET as jobsGet, POST as jobsPost } from "@/app/api/school/jobs/route";
import { GET as parentsGet, POST as parentsPost } from "@/app/api/school/parents/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { dispatchTenantJob } from "@/server/jobs";
import { hashPassword } from "@/server/security/crypto";

async function seedActor(
  tag: string,
  role: "PLATFORM_SUPER_ADMIN" | "PRINCIPAL" | "TEACHER" | "STAFF" | "STUDENT",
) {
  const unique = `${tag}-${Date.now()}-${randomBytes(4).toString("hex")}`.toLowerCase();
  const passwordHash = await hashPassword(`Plt!${randomBytes(8).toString("hex")}6`);
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Platform Target ${tag} ${unique}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `PL-${randomBytes(3).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
    },
    user: {
      name: `Platform Actor ${tag}`,
      email: `plt.${unique}@scholonix.example`,
      phone: `+9190${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role,
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession(user);
  const cookieHeader = `${getSessionCookieName()}=${session.token}`;
  return { school, user, cookieHeader };
}

function makeReq(
  path: string,
  cookieHeader?: string,
  options?: { method?: string; body?: unknown },
) {
  return new NextRequest(`http://localhost${path}`, {
    method: options?.method ?? "GET",
    headers: {
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
      ...(options?.body !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

describe("Platform Governance Scoped Routes & Tenant Background Jobs Suite", () => {
  it("enforces PLATFORM_SUPER_ADMIN authorization on global and school-scoped platform endpoints", async () => {
    const superAdmin = await seedActor("super", "PLATFORM_SUPER_ADMIN");
    const tenantPrincipal = await seedActor("school-p", "PRINCIPAL");
    const schoolId = tenantPrincipal.school.id;

    // 1. Unauthenticated and non-platform tenant principals MUST get 401 / 403
    const unauthOv = await platformAcademicsOverviewGet(
      makeReq("/api/platform/academics/overview"),
    );
    expect(unauthOv.status).toBe(401);

    const forbiddenGlobal = await Promise.all([
      platformAcademicsOverviewGet(
        makeReq("/api/platform/academics/overview", tenantPrincipal.cookieHeader),
      ),
      platformParentsOverviewGet(
        makeReq("/api/platform/parents/overview", tenantPrincipal.cookieHeader),
      ),
      platformPromotionsOverviewGet(
        makeReq("/api/platform/promotions/overview", tenantPrincipal.cookieHeader),
      ),
    ]);
    for (const r of forbiddenGlobal) {
      expect(r.status).toBe(403);
    }

    const forbiddenScoped = await Promise.all([
      platformSchoolAcademicsGet(
        makeReq(`/api/platform/schools/${schoolId}/academics`, tenantPrincipal.cookieHeader),
        { params: Promise.resolve({ schoolId }) },
      ),
      platformSchoolParentsGet(
        makeReq(`/api/platform/schools/${schoolId}/parents`, tenantPrincipal.cookieHeader),
        { params: Promise.resolve({ schoolId }) },
      ),
      platformSchoolPromotionsGet(
        makeReq(`/api/platform/schools/${schoolId}/promotions`, tenantPrincipal.cookieHeader),
        { params: Promise.resolve({ schoolId }) },
      ),
      platformSchoolStudentsGet(
        makeReq(`/api/platform/schools/${schoolId}/students`, tenantPrincipal.cookieHeader),
        { params: Promise.resolve({ schoolId }) },
      ),
    ]);
    for (const r of forbiddenScoped) {
      expect(r.status).toBe(403);
    }

    // 2. Super admin accesses global overviews
    const [ovAcad, ovPar, ovPro] = await Promise.all([
      platformAcademicsOverviewGet(
        makeReq("/api/platform/academics/overview", superAdmin.cookieHeader),
      ),
      platformParentsOverviewGet(
        makeReq("/api/platform/parents/overview", superAdmin.cookieHeader),
      ),
      platformPromotionsOverviewGet(
        makeReq("/api/platform/promotions/overview", superAdmin.cookieHeader),
      ),
    ]);
    expect(ovAcad.status).toBe(200);
    expect(ovPar.status).toBe(200);
    expect(ovPro.status).toBe(200);

    // 3. Super admin executes school-scoped Academics, Students, Dossier, Parents, and Promotions operations
    const acadGet = await platformSchoolAcademicsGet(
      makeReq(`/api/platform/schools/${schoolId}/academics`, superAdmin.cookieHeader),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(acadGet.status).toBe(200);

    const acadPost = await platformSchoolAcademicsPost(
      makeReq(`/api/platform/schools/${schoolId}/academics`, superAdmin.cookieHeader, {
        method: "POST",
        body: {
          action: "CREATE_SESSION",
          name: "2026-2027",
          isCurrent: true,
        },
      }),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(acadPost.status).toBe(200);

    // Platform school students CREATE + PATCH + GET
    const stuCreate = await platformSchoolStudentsPost(
      makeReq(`/api/platform/schools/${schoolId}/students`, superAdmin.cookieHeader, {
        method: "POST",
        body: {
          action: "CREATE_STUDENT",
          studentName: "Platform Managed Student",
          guardianName: "Platform Managed Guardian",
          guardianPhone: "+919055500001",
          academicYear: "2026-2027",
          grade: "Class VIII",
          section: "A",
        },
      }),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(stuCreate.status).toBe(201);
    const studentId = (await stuCreate.json()).student.id as string;

    const stuPatch = await platformSchoolStudentsPatch(
      makeReq(`/api/platform/schools/${schoolId}/students`, superAdmin.cookieHeader, {
        method: "PATCH",
        body: {
          action: "UPDATE_STUDENT",
          studentId,
          bloodGroup: "A+",
        },
      }),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(stuPatch.status).toBe(200);

    const stuList = await platformSchoolStudentsGet(
      makeReq(`/api/platform/schools/${schoolId}/students`, superAdmin.cookieHeader),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(stuList.status).toBe(200);

    // Platform student 360 dossier GET + POST
    const dosGet = await platformStudentDossierGet(
      makeReq(
        `/api/platform/schools/${schoolId}/students/${studentId}/dossier`,
        superAdmin.cookieHeader,
      ),
      { params: Promise.resolve({ schoolId, studentId }) },
    );
    expect(dosGet.status).toBe(200);

    const dosPost = await platformStudentDossierPost(
      makeReq(
        `/api/platform/schools/${schoolId}/students/${studentId}/dossier`,
        superAdmin.cookieHeader,
        {
          method: "POST",
          body: {
            action: "ADD_REMARK",
            tabScope: "PROFILE",
            kind: "REMARK",
            body: "Verified during platform onboarding audit.",
          },
        },
      ),
      { params: Promise.resolve({ schoolId, studentId }) },
    );
    expect(dosPost.status).toBe(200);

    // Platform school parents GET + POST portal invite
    const parCreate = await parentsPost(
      makeReq(`/api/school/parents?schoolSlug=${tenantPrincipal.school.slug}`, tenantPrincipal.cookieHeader, {
        method: "POST",
        body: {
          fullName: "Platform Guardian Target",
          phone: "+919055500009",
          wards: [{ studentId, relation: "Mother", isPrimary: true }],
        },
      }),
    );
    const guardianId = (await parCreate.json()).guardian.id as string;

    const platParGet = await platformSchoolParentsGet(
      makeReq(`/api/platform/schools/${schoolId}/parents`, superAdmin.cookieHeader),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(platParGet.status).toBe(200);

    const platParInvite = await platformSchoolParentsPost(
      makeReq(`/api/platform/schools/${schoolId}/parents`, superAdmin.cookieHeader, {
        method: "POST",
        body: { guardianIds: [guardianId], action: "INVITE" },
      }),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(platParInvite.status).toBe(200);

    // Non-platform tenant principal blocked on dossier endpoint too
    const forbiddenDos = await platformStudentDossierGet(
      makeReq(
        `/api/platform/schools/${schoolId}/students/${studentId}/dossier`,
        tenantPrincipal.cookieHeader,
      ),
      { params: Promise.resolve({ schoolId, studentId }) },
    );
    expect(forbiddenDos.status).toBe(403);

    // Platform school promotions PATCH + GET + POST (dryRun batch) + logs view
    const proPatch = await platformSchoolPromotionsPatch(
      makeReq(`/api/platform/schools/${schoolId}/promotions`, superAdmin.cookieHeader, {
        method: "PATCH",
        body: {
          academicYear: "2026-2027",
          rules: [{ fromGrade: "Class VIII", toGrade: "Class IX" }],
        },
      }),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(proPatch.status).toBe(200);

    const proGet = await platformSchoolPromotionsGet(
      makeReq(`/api/platform/schools/${schoolId}/promotions`, superAdmin.cookieHeader),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(proGet.status).toBe(200);

    const proExec = await platformSchoolPromotionsPost(
      makeReq(`/api/platform/schools/${schoolId}/promotions`, superAdmin.cookieHeader, {
        method: "POST",
        body: {
          studentIds: [studentId],
          academicYear: "2026-2027",
          toAcademicYear: "2027-2028",
          toGrade: "Class IX",
          toSection: "A",
          decision: "PROMOTE",
          dryRun: true,
        },
      }),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(proExec.status).toBe(200);

    const proLogs = await platformSchoolPromotionsGet(
      makeReq(`/api/platform/schools/${schoolId}/promotions?view=logs`, superAdmin.cookieHeader),
      { params: Promise.resolve({ schoolId }) },
    );
    expect(proLogs.status).toBe(200);

    // Sanity check: created guardian remains visible in tenant workspace
    const parCheck = await parentsGet(
      makeReq(`/api/school/parents?schoolSlug=${tenantPrincipal.school.slug}`, tenantPrincipal.cookieHeader),
    );
    expect((await parCheck.json()).total).toBeGreaterThanOrEqual(1);
  });

  it("enforces background job RBAC, idempotency deduplication, execution, and tenant isolation", async () => {
    // dispatchTenantJob MUST refuse jobs without schoolId scope
    await expect(
      dispatchTenantJob(
        {} as never,
        "ANALYTICS_CACHE_WARMUP",
        { schoolId: "", triggeredBy: "u1", data: {} },
      ),
    ).rejects.toThrow("without schoolId tenant scope");

    const tenantA = await seedActor("job-a", "PRINCIPAL");
    const tenantB = await seedActor("job-b", "PRINCIPAL");
    const staff = await seedActor("job-s", "STAFF");
    const student = await seedActor("job-stu", "STUDENT");

    // 1. RBAC checks per job permission
    const stuAnalyticsBlocked = await jobsPost(
      makeReq(`/api/school/jobs?schoolSlug=${student.school.slug}`, student.cookieHeader, {
        method: "POST",
        body: { jobType: "ANALYTICS_CACHE_WARMUP", idempotencyKey: "job-stu-1", payload: {} },
      }),
    );
    expect(stuAnalyticsBlocked.status).toBe(403);

    const stfPayrollBlocked = await jobsPost(
      makeReq(`/api/school/jobs?schoolSlug=${staff.school.slug}`, staff.cookieHeader, {
        method: "POST",
        body: {
          jobType: "STAFF_PAYROLL_RUN",
          idempotencyKey: "job-stf-pay-1",
          payload: { year: 2026, month: 11 },
        },
      }),
    );
    expect(stfPayrollBlocked.status).toBe(403);

    const stfArchiveBlocked = await jobsPost(
      makeReq(`/api/school/jobs?schoolSlug=${staff.school.slug}`, staff.cookieHeader, {
        method: "POST",
        body: { jobType: "ARCHIVE_EXPIRED_TELEMETRY", idempotencyKey: "job-stf-arch-1", payload: {} },
      }),
    );
    expect(stfArchiveBlocked.status).toBe(403);

    // 2. Principal A runs jobs + deduplication on identical idempotencyKey
    const idemp = `warmup-${randomBytes(4).toString("hex")}`;
    const job1Res = await jobsPost(
      makeReq(`/api/school/jobs?schoolSlug=${tenantA.school.slug}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          jobType: "ANALYTICS_CACHE_WARMUP",
          idempotencyKey: idemp,
          payload: {},
        },
      }),
    );
    expect(job1Res.status).toBe(202);
    const job1Json = await job1Res.json();
    expect(job1Json.deduplicated).toBe(false);
    expect(job1Json.job.status).toBe("COMPLETED");
    const jobIdA = job1Json.job.jobId as string;

    const jobDupRes = await jobsPost(
      makeReq(`/api/school/jobs?schoolSlug=${tenantA.school.slug}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          jobType: "ANALYTICS_CACHE_WARMUP",
          idempotencyKey: idemp,
          payload: {},
        },
      }),
    );
    expect(jobDupRes.status).toBe(202);
    const jobDupJson = await jobDupRes.json();
    expect(jobDupJson.deduplicated).toBe(true);
    expect(jobDupJson.job.jobId).toBe(jobIdA);

    // Dispatch notification + telemetry archive dry-run + payroll job
    const notifJobRes = await jobsPost(
      makeReq(`/api/school/jobs?schoolSlug=${tenantA.school.slug}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          jobType: "NOTIFICATION_DISPATCH",
          idempotencyKey: `notif-${randomBytes(4).toString("hex")}`,
          payload: { channel: "IN_APP", campaignId: "cmp-1", recipientCount: 5 },
        },
      }),
    );
    expect(notifJobRes.status).toBe(202);
    expect((await notifJobRes.json()).job.resultSummary.dispatched).toBe(true);

    const archJobRes = await jobsPost(
      makeReq(`/api/school/jobs?schoolSlug=${tenantA.school.slug}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          jobType: "ARCHIVE_EXPIRED_TELEMETRY",
          idempotencyKey: `arch-${randomBytes(4).toString("hex")}`,
          payload: { retentionDays: 730, dryRun: true },
        },
      }),
    );
    expect(archJobRes.status).toBe(202);

    const payJobRes = await jobsPost(
      makeReq(`/api/school/jobs?schoolSlug=${tenantA.school.slug}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          jobType: "STAFF_PAYROLL_RUN",
          idempotencyKey: `payjob-${randomBytes(4).toString("hex")}`,
          payload: { year: 2026, month: 12, workingDays: 26 },
        },
      }),
    );
    expect(payJobRes.status).toBe(202);

    // 3. GET job status & list + cross-tenant isolation
    const listRes = await jobsGet(
      makeReq(`/api/school/jobs?schoolSlug=${tenantA.school.slug}`, tenantA.cookieHeader),
    );
    expect(listRes.status).toBe(200);
    expect((await listRes.json()).jobs.length).toBeGreaterThanOrEqual(4);

    const singleGet = await jobsGet(
      makeReq(
        `/api/school/jobs?schoolSlug=${tenantA.school.slug}&jobId=${jobIdA}`,
        tenantA.cookieHeader,
      ),
    );
    expect(singleGet.status).toBe(200);
    expect((await singleGet.json()).job.jobId).toBe(jobIdA);

    const crossJobGet = await jobsGet(
      makeReq(
        `/api/school/jobs?schoolSlug=${tenantB.school.slug}&jobId=${jobIdA}`,
        tenantB.cookieHeader,
      ),
    );
    expect(crossJobGet.status).toBe(404);
  });
});
