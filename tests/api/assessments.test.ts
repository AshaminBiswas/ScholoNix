import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  DELETE as ASSESSMENTS_DELETE,
  GET as ASSESSMENTS_GET,
  POST as ASSESSMENTS_POST,
} from "@/app/api/school/assessments/route";
import { POST as ASSESSMENTS_UPLOAD } from "@/app/api/school/assessments/upload/route";
import { GET as ASSESSMENTS_ASSET } from "@/app/api/school/assessments/asset/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { studentRepository } from "@/server/school/student-repository";

function makeReq(
  url: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
    formData?: FormData;
  } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) {
    headers.set("cookie", options.cookie);
  }
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.formData
      ? options.formData
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });
}

async function seedTenantWithUsers(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Assessments School ${unique}`,
      slug: `assess-${unique.toLowerCase()}`,
      code: `AS-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      plan: "ENTERPRISE",
      planCode: "enterprise",
    },
    user: {
      name: `Principal ${tag}`,
      email: `as-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `as-t-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Teacher ${tag}`,
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentEmail = `as-stu-${unique.toLowerCase()}@scholonix.example`;
  const studentPhone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Aarav Student ${tag}`,
    email: studentEmail,
    phone: studentPhone,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const studentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(studentUser.id))!, school })).token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-AS-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: `Ms. Teacher ${tag}`,
        phone: teacherPhone,
        email: teacherEmail,
        department: "Mathematics",
        designation: "Senior Teacher",
        subjects: ["Mathematics"],
        allocations: [
          {
            className: "Class 10",
            sectionName: "A",
            subjectName: "Mathematics",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  const student = await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Aarav Student ${tag}`,
      admissionNumber: `ADM-AS-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class 10",
      section: "A",
      academicYear: "2026-2027",
      gender: "Male",
      dateOfBirth: "2011-04-12",
      email: studentEmail,
      phone: studentPhone,
      guardianName: `Parent ${tag}`,
      guardianPhone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `as-par-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "MOTHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "1",
    },
  );

  return { school, student, adminCookie, teacherCookie, studentCookie };
}

describe("Assessments API — RBAC, Storage, Student Sync & Analytics", () => {
  it("enforces auth, class scoping, ImageKit/R2 attachment isolation, student submission, grading & cross-tenant isolation", async () => {
    const tA = await seedTenantWithUsers("A");
    const tB = await seedTenantWithUsers("B");

    // 1. Unauthenticated -> 401
    const unauth = await ASSESSMENTS_GET(makeReq("http://localhost:3000/api/school/assessments"));
    expect(unauth.status).toBe(401);

    // 2. Teacher cannot create for unassigned class -> 403
    const forbiddenClass = await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "CREATE_ASSESSMENT",
          className: "Class 8",
          sectionName: "C",
          subjectName: "History",
          title: "Unauthorized Assessment",
          type: "QUIZ",
          totalMarks: 20,
          dueDate: "2026-12-30",
        },
      }),
    );
    expect(forbiddenClass.status).toBe(403);

    // 3. Student cannot create assessment -> 403
    const forbiddenStudent = await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.studentCookie,
        body: {
          action: "CREATE_ASSESSMENT",
          className: "Class 10",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "Sneaky Assessment",
          type: "QUIZ",
          totalMarks: 10,
          dueDate: "2026-12-30",
        },
      }),
    );
    expect(forbiddenStudent.status).toBe(403);

    // 4. Upload attachment (valid minimal PNG header)
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52,
    ]);
    const form = new FormData();
    form.append("file", new File([pngBytes], "worksheet.png", { type: "image/png" }));
    const uploadRes = await ASSESSMENTS_UPLOAD(
      makeReq("http://localhost:3000/api/school/assessments/upload", {
        method: "POST",
        cookie: tA.teacherCookie,
        formData: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as {
      asset: { storageKey: string; storageProvider: string; assetUrl: string; fileName: string };
    };
    expect(uploadJson.asset.storageKey.startsWith(`${tA.school.id}/assessments/`)).toBe(true);

    // 5. Owner can read attachment (200), cross-tenant cannot (403)
    const ownAsset = await ASSESSMENTS_ASSET(
      makeReq(
        `http://localhost:3000/api/school/assessments/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${encodeURIComponent(uploadJson.asset.storageProvider)}`,
        { cookie: tA.teacherCookie },
      ),
    );
    expect(ownAsset.status).toBe(200);

    const crossAsset = await ASSESSMENTS_ASSET(
      makeReq(
        `http://localhost:3000/api/school/assessments/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${encodeURIComponent(uploadJson.asset.storageProvider)}`,
        { cookie: tB.teacherCookie },
      ),
    );
    expect(crossAsset.status).toBe(403);

    // 6. Create draft assessment (NOT_ASSIGNED) -> hidden from student
    const createRes = await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "CREATE_ASSESSMENT",
          academicYear: "2026-2027",
          className: "Class 10",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "Unit Test – 3: Trigonometry",
          type: "UNIT_TEST",
          totalMarks: 20,
          dueDate: "2027-03-12",
          assignNow: false,
          attachmentProvider: uploadJson.asset.storageProvider,
          attachmentStorageKey: uploadJson.asset.storageKey,
          attachmentUrl: uploadJson.asset.assetUrl,
          attachmentFileName: uploadJson.asset.fileName,
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      assessment: { id: string; status: string };
    };
    expect(createdJson.assessment.status).toBe("NOT_ASSIGNED");

    const studentBefore = await ASSESSMENTS_GET(
      makeReq("http://localhost:3000/api/school/assessments", { cookie: tA.studentCookie }),
    );
    const beforeJson = (await studentBefore.json()) as { studentAssessments: unknown[] };
    expect(beforeJson.studentAssessments.length).toBe(0);

    // 7. Assign assessment -> becomes visible to student
    const assignRes = await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "ASSIGN_ASSESSMENT", assessmentId: createdJson.assessment.id },
      }),
    );
    expect(assignRes.status).toBe(200);
    const assignJson = (await assignRes.json()) as { assessment: { status: string } };
    expect(assignJson.assessment.status).toBe("IN_PROGRESS");

    const studentAfter = await ASSESSMENTS_GET(
      makeReq("http://localhost:3000/api/school/assessments", { cookie: tA.studentCookie }),
    );
    const afterJson = (await studentAfter.json()) as {
      studentAssessments: Array<{ assessment: { id: string } }>;
    };
    expect(afterJson.studentAssessments.map((x) => x.assessment.id)).toContain(
      createdJson.assessment.id,
    );

    // 8. Student submits work -> status SUBMITTED
    const submitRes = await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.studentCookie,
        body: {
          action: "SUBMIT_STUDENT_WORK",
          assessmentId: createdJson.assessment.id,
          remarks: "Completed all trigonometry proofs.",
        },
      }),
    );
    expect(submitRes.status).toBe(200);
    const submitJson = (await submitRes.json()) as { submission: { status: string } };
    expect(submitJson.submission.status).toBe("SUBMITTED");

    // 9. Teacher saves marks -> auto-flips assessment to EVALUATED + computes analytics
    const gradeRes = await ASSESSMENTS_POST(
      makeReq("http://localhost:3000/api/school/assessments", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "SAVE_SUBMISSIONS",
          assessmentId: createdJson.assessment.id,
          entries: [{ studentId: tA.student.id, marksObtained: 18 }],
        },
      }),
    );
    expect(gradeRes.status).toBe(200);
    const gradeJson = (await gradeRes.json()) as {
      assessment: { status: string; averagePct: number };
    };
    expect(gradeJson.assessment.status).toBe("EVALUATED");
    expect(gradeJson.assessment.averagePct).toBe(90);

    const wsRes = await ASSESSMENTS_GET(
      makeReq("http://localhost:3000/api/school/assessments?className=Class+10&sectionName=A", {
        cookie: tA.teacherCookie,
      }),
    );
    const wsJson = (await wsRes.json()) as {
      stats: { total: number; evaluated: number; completionPct: number };
      analytics: {
        byType: Array<{ type: string; averagePct: number }>;
        topPerformers: Array<{ studentId: string; averagePct: number }>;
      };
    };
    expect(wsJson.stats.total).toBe(1);
    expect(wsJson.stats.evaluated).toBe(1);
    expect(wsJson.stats.completionPct).toBe(100);
    expect(wsJson.analytics.byType.find((b) => b.type === "UNIT_TEST")?.averagePct).toBe(90);
    expect(wsJson.analytics.topPerformers[0]?.averagePct).toBe(90);

    // 10. Cross-tenant delete -> 404; owner delete -> 200
    const crossDel = await ASSESSMENTS_DELETE(
      makeReq(
        `http://localhost:3000/api/school/assessments?assessmentId=${encodeURIComponent(createdJson.assessment.id)}`,
        { method: "DELETE", cookie: tB.teacherCookie },
      ),
    );
    expect(crossDel.status).toBe(404);

    const ownerDel = await ASSESSMENTS_DELETE(
      makeReq(
        `http://localhost:3000/api/school/assessments?assessmentId=${encodeURIComponent(createdJson.assessment.id)}`,
        { method: "DELETE", cookie: tA.teacherCookie },
      ),
    );
    expect(ownerDel.status).toBe(200);
  });
});
