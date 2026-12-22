import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as qbGet, POST as qbPost, DELETE as qbDelete } from "@/app/api/school/question-bank/route";
import { POST as qbUploadPost } from "@/app/api/school/question-bank/upload/route";
import { GET as qbAssetGet } from "@/app/api/school/question-bank/asset/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { studentRepository } from "@/server/school/student-repository";

async function seedQbTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `QB School ${unique}`,
      slug: `qb-${unique.toLowerCase()}`,
      code: `QB-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `qb-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `qb-t-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentEmail = `qb-stu-${unique.toLowerCase()}@scholonix.example`;
  const studentPhone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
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
        employeeCode: `EMP-QB-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: `Teacher ${tag}`,
        phone: teacherPhone,
        email: teacherEmail,
        department: "Mathematics",
        designation: "Senior Teacher",
        subjects: ["Mathematics"],
        allocations: [
          {
            className: "Class X",
            sectionName: "A",
            subjectName: "Mathematics",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Student ${tag}`,
      admissionNumber: `ADM-QB-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class X",
      section: "A",
      academicYear: "2026-2027",
      gender: "Female",
      dateOfBirth: "2011-04-12",
      email: studentEmail,
      phone: studentPhone,
      guardianName: `Parent ${tag}`,
      guardianPhone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `qb-par-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "MOTHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "1",
    },
  );

  return { school, adminCookie, teacherCookie, studentCookie };
}

describe("Question Bank Separate API — Categories, Questions, Sets, Shared Cloning, Student Practice Sync, Storage & Isolation", () => {
  it("enforces auth, RBAC, class scope, tenant isolation, shared cloning, answer-key protection, and ImageKit/R2 asset scoping", async () => {
    const tenantA = await seedQbTenant("A");
    const tenantB = await seedQbTenant("B");

    // 1. Unauthenticated GET -> 401
    const unauth = await qbGet(new NextRequest("http://localhost:3000/api/school/question-bank"));
    expect(unauth.status).toBe(401);

    // 2. Category CRUD + duplicate check
    const catRes = await qbPost(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "CREATE_CATEGORY",
          academicYear: "2026-2027",
          className: "Class X",
          sectionName: "A",
          subjectName: "Mathematics",
          name: "Trigonometry",
          colorTone: "purple",
        }),
      }),
    );
    expect(catRes.status).toBe(201);
    const catJson = (await catRes.json()) as { category: { id: string } };
    const categoryId = catJson.category.id;

    const dupCatRes = await qbPost(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "CREATE_CATEGORY",
          academicYear: "2026-2027",
          className: "Class X",
          sectionName: "A",
          subjectName: "Mathematics",
          name: "Trigonometry",
          colorTone: "blue",
        }),
      }),
    );
    expect(dupCatRes.status).toBe(409);

    // 3. Block unassigned class (Class XII-C -> 403)
    const unassignedQ = await qbPost(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_QUESTION",
          className: "Class XII",
          sectionName: "C",
          subjectName: "Mathematics",
          topic: "Calculus",
          prompt: "Derivative of sin x is?",
          questionType: "MCQ",
          difficulty: "Easy",
          marks: 2,
          options: ["cos x", "-cos x"],
          correctOptionIndices: [0],
          answerKey: "cos x",
        }),
      }),
    );
    expect(unassignedQ.status).toBe(403);

    // 4. Upload diagram asset via pluggable storage (memory in test, ImageKit/R2 in prod)
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
      0x89,
    ]);
    const form = new FormData();
    form.append("file", new File([pngBytes], "trig-diagram.png", { type: "image/png" }));
    const uploadRes = await qbUploadPost(
      new NextRequest("http://localhost:3000/api/school/question-bank/upload", {
        method: "POST",
        headers: { cookie: tenantA.teacherCookie },
        body: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as {
      asset: { storageKey: string; storageProvider: string; assetUrl: string };
    };
    expect(uploadJson.asset.storageKey.startsWith(`${tenantA.school.id}/question-bank/`)).toBe(true);

    // Tenant A can read its own asset; Tenant B gets 403
    const assetARes = await qbAssetGet(
      new NextRequest(
        `http://localhost:3000/api/school/question-bank/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${uploadJson.asset.storageProvider}`,
        { headers: { cookie: tenantA.teacherCookie } },
      ),
    );
    expect(assetARes.status).toBe(200);

    const assetBRes = await qbAssetGet(
      new NextRequest(
        `http://localhost:3000/api/school/question-bank/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${uploadJson.asset.storageProvider}`,
        { headers: { cookie: tenantB.teacherCookie } },
      ),
    );
    expect(assetBRes.status).toBe(403);

    // 5. Create Question linked to category & uploaded diagram
    const qRes = await qbPost(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_QUESTION",
          categoryId,
          academicYear: "2026-2027",
          className: "Class X",
          sectionName: "A",
          subjectName: "Mathematics",
          topic: "Trigonometry",
          prompt: "The value of sin 90° is ________.",
          questionType: "MCQ",
          difficulty: "Medium",
          marks: 2,
          options: ["0", "1", "1/2", "-1"],
          correctOptionIndices: [1],
          answerKey: "1",
          explanation: "Unit circle y-coordinate at 90 degrees is 1.",
          imageProvider: uploadJson.asset.storageProvider,
          imageStorageKey: uploadJson.asset.storageKey,
          imageUrl: uploadJson.asset.assetUrl,
        }),
      }),
    );
    expect(qRes.status).toBe(201);
    const qJson = (await qRes.json()) as { question: { id: string } };
    const questionId = qJson.question.id;

    // 6. Teacher blocked from creating SCHOOL_BANK shared set (403); Admin allowed (201)
    const teacherSharedAttempt = await qbPost(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SET",
          className: "Class X",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "Unauthorized Bank",
          sourceScope: "SCHOOL_BANK",
          status: "PUBLISHED",
          questionIds: [questionId],
        }),
      }),
    );
    expect(teacherSharedAttempt.status).toBe(403);

    const adminSharedRes = await qbPost(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "SAVE_SET",
          className: "Class X",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "CBSE Board Trigonometry Pack",
          setType: "Mock Test",
          sourceScope: "SCHOOL_BANK",
          departmentLabel: "Academic Cell",
          status: "PUBLISHED",
          isPublishedToStudents: true,
          questionIds: [questionId],
        }),
      }),
    );
    expect(adminSharedRes.status).toBe(201);
    const adminSharedJson = (await adminSharedRes.json()) as { set: { id: string } };
    const sharedSetId = adminSharedJson.set.id;

    // 7. Teacher clones shared set into My Sets & verifies isClonedByActor = true
    const cloneRes = await qbPost(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({ action: "CLONE_SHARED_SET", setId: sharedSetId }),
      }),
    );
    expect(cloneRes.status).toBe(201);

    const teacherOverview = await qbGet(
      new NextRequest("http://localhost:3000/api/school/question-bank?view=overview&className=Class+X&sectionName=A&subjectName=Mathematics", {
        headers: { cookie: tenantA.teacherCookie },
      }),
    );
    expect(teacherOverview.status).toBe(200);
    const ovJson = (await teacherOverview.json()) as {
      stats: { totalQuestions: number; categories: number; questionSets: number };
      categories: Array<{ name: string; questionCount: number }>;
      sharedSets: Array<{ id: string; isClonedByActor: boolean }>;
    };
    expect(ovJson.stats.totalQuestions).toBe(1);
    expect(ovJson.categories[0]?.questionCount).toBe(1);
    expect(ovJson.sharedSets.find((s) => s.id === sharedSetId)?.isClonedByActor).toBe(true);

    // 8. Student sees published Mock Test practice set WITHOUT answerKey / explanation leaked
    const studentRes = await qbGet(
      new NextRequest("http://localhost:3000/api/school/question-bank?view=practice", {
        headers: { cookie: tenantA.studentCookie },
      }),
    );
    expect(studentRes.status).toBe(200);
    const stuJson = (await studentRes.json()) as {
      practiceSets: Array<{
        id: string;
        items: Array<{ prompt: string; answerKey?: string | null; explanation?: string | null }>;
      }>;
    };
    const foundPractice = stuJson.practiceSets.find((p) => p.id === sharedSetId);
    expect(foundPractice).toBeDefined();
    expect(foundPractice?.items[0]?.answerKey).toBeUndefined();
    expect(foundPractice?.items[0]?.explanation).toBeUndefined();

    // Student blocked from mutating Question Bank (403)
    const stuMutate = await qbPost(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.studentCookie },
        body: JSON.stringify({ action: "DELETE_QUESTION", questionId }),
      }),
    );
    expect(stuMutate.status).toBe(403);

    // 9. Tenant B sees zero records from Tenant A & cannot delete Tenant A's question
    const tenantBGet = await qbGet(
      new NextRequest("http://localhost:3000/api/school/question-bank", {
        headers: { cookie: tenantB.teacherCookie },
      }),
    );
    const bJson = (await tenantBGet.json()) as { stats: { totalQuestions: number; categories: number } };
    expect(bJson.stats.totalQuestions).toBe(0);
    expect(bJson.stats.categories).toBe(0);

    const crossDel = await qbDelete(
      new NextRequest(`http://localhost:3000/api/school/question-bank?questionId=${questionId}`, {
        method: "DELETE",
        headers: { cookie: tenantB.teacherCookie },
      }),
    );
    expect(crossDel.status).toBe(404);
  });
});
