import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as libraryGet, POST as libraryPost } from "@/app/api/school/library/route";
import { GET as portalGet } from "@/app/api/school/portals/[portal]/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { hashPassword } from "@/server/security/crypto";

async function seedLibraryTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Lib", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Nalanda Academy ${unique}`,
      slug: `nalanda-aca-${unique.toLowerCase()}`,
      code: `NA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Librarian Admin ${tag}`,
      email: `lib-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `lib-teacher-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9193${Math.floor(10000000 + Math.random() * 89999999)}`;
  const aaravEmail = `lib-aarav-${unique.toLowerCase()}@scholonix.example`;
  const riyaEmail = `lib-riya-${unique.toLowerCase()}@scholonix.example`;

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Mrs. Kavita Joshi",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const aaravUser = await platformRepository.createSchoolUser(school.id, {
    name: "Aarav Kulkarni",
    email: aaravEmail,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const riyaUser = await platformRepository.createSchoolUser(school.id, {
    name: "Riya Deshmukh",
    email: riyaEmail,
    phone: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const aaravCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(aaravUser.id))!, school })).token}`;
  const riyaCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(riyaUser.id))!, school })).token}`;

  const tRes = await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Mrs. Kavita Joshi",
        phone: teacherPhone,
        email: teacherEmail,
        department: "Physics",
        designation: "Senior Lecturer",
        subjects: ["Physics"],
      }),
    }),
  );
  expect(tRes.status).toBe(201);
  const teacherId = String((await tRes.json()).teacher.id);

  async function enrollStudent(studentName: string, email: string) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName,
          email,
          grade: "Class IX",
          section: "A",
          academicYear: "2026 – 2027",
          guardianName: "Guardian Kulkarni",
          guardianPhone: "+919500055555",
        }),
      }),
    );
    expect(res.status).toBe(201);
    return String((await res.json()).student.id);
  }

  const aaravId = await enrollStudent("Aarav Kulkarni", aaravEmail);
  const riyaId = await enrollStudent("Riya Deshmukh", riyaEmail);

  return {
    school,
    adminCookie,
    teacherCookie,
    aaravCookie,
    riyaCookie,
    teacherId,
    aaravId,
    riyaId,
  };
}

describe("Starter Plan 14: Library Basic API, RBAC, Catalogue, Members, Issue/Return & Register", () => {
  it("enforces authentication (401), write RBAC (403), and cross-tenant isolation", async () => {
    const unauthGet = await libraryGet(new NextRequest("http://localhost:3000/api/school/library"));
    expect(unauthGet.status).toBe(401);

    const unauthPost = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", { method: "POST" }),
    );
    expect(unauthPost.status).toBe(401);

    const tenantA = await seedLibraryTenant("secA");
    const tenantB = await seedLibraryTenant("secB");

    for (const cookie of [tenantA.aaravCookie, tenantA.teacherCookie]) {
      const forbidden = await libraryPost(
        new NextRequest("http://localhost:3000/api/school/library", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie },
          body: JSON.stringify({
            action: "UPSERT_CATEGORY",
            code: "NOPE",
            name: "Unauthorized Category",
          }),
        }),
      );
      expect(forbidden.status).toBe(403);
    }

    // Tenant A adds category & book -> Tenant B sees empty catalog
    const catA = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_CATEGORY",
          code: "SCI",
          name: "Science & Tech",
        }),
      }),
    );
    expect(catA.status).toBe(201);
    const catAId = String((await catA.json()).category.id);

    await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_BOOK",
          title: "Tenant A Exclusive Title",
          author: "Author A",
          categoryId: catAId,
          totalCopies: 3,
        }),
      }),
    );

    const tenantBGet = await libraryGet(
      new NextRequest("http://localhost:3000/api/school/library", {
        headers: { cookie: tenantB.adminCookie },
      }),
    );
    expect(tenantBGet.status).toBe(200);
    const tenantBBody = await tenantBGet.json();
    expect(tenantBBody.workspace.books).toHaveLength(0);
    expect(tenantBBody.workspace.members).toHaveLength(0);
    expect(tenantBBody.workspace.circulations).toHaveLength(0);
  });

  it("supports book categories, catalogue copies, member registration, issue/return constraints, due dates, overdue register & portal visibility", async () => {
    const tenant = await seedLibraryTenant("flow");

    // 1. Add and update book category + guard duplicate code
    const addCatRes = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_CATEGORY",
          code: "hist",
          name: "History & Heritage",
          description: "World and Indian history",
        }),
      }),
    );
    expect(addCatRes.status).toBe(201);
    const histCatId = (await addCatRes.json()).category.id as string;

    const dupCatRes = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_CATEGORY",
          code: "HIST",
          name: "Duplicate History",
        }),
      }),
    );
    expect(dupCatRes.status).toBe(409);

    const addSciCatRes = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_CATEGORY",
          code: "SCI",
          name: "Science & Technology",
        }),
      }),
    );
    expect(addSciCatRes.status).toBe(201);
    const sciCatId = (await addSciCatRes.json()).category.id as string;

    // 2. Add two books to catalogue
    const addPhysics = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_BOOK",
          title: "Concepts of Physics",
          author: "H. C. Verma",
          isbn: "978-8177091878",
          categoryId: sciCatId,
          shelfLocation: "Rack S-12",
          totalCopies: 2,
        }),
      }),
    );
    expect(addPhysics.status).toBe(201);
    const physicsBook = (await addPhysics.json()).book;
    expect(physicsBook.accessionCode).toBe("ACC-00001");
    expect(physicsBook.availableCopies).toBe(2);

    const addHistory = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_BOOK",
          title: "Discovery of India",
          author: "J. Nehru",
          categoryId: histCatId,
          shelfLocation: "Rack H-02",
          totalCopies: 1,
        }),
      }),
    );
    expect(addHistory.status).toBe(201);
    const historyBook = (await addHistory.json()).book;

    // 3. Register Student (quota 1), Student 2 (quota 3), and Teacher (quota 5)
    const regAarav = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "REGISTER_MEMBER",
          memberType: "STUDENT",
          linkedProfileId: tenant.aaravId,
          maxBooksAllowed: 1,
        }),
      }),
    );
    expect(regAarav.status).toBe(201);
    const aaravMember = (await regAarav.json()).member;
    expect(aaravMember.cardNumber).toMatch(/^LIB-\d{4}-0001$/);

    // Prevent duplicate member registration
    const dupMember = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "REGISTER_MEMBER",
          memberType: "STUDENT",
          linkedProfileId: tenant.aaravId,
        }),
      }),
    );
    expect(dupMember.status).toBe(409);

    const regRiya = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "REGISTER_MEMBER",
          memberType: "STUDENT",
          linkedProfileId: tenant.riyaId,
          maxBooksAllowed: 3,
        }),
      }),
    );
    expect(regRiya.status).toBe(201);
    const riyaMember = (await regRiya.json()).member;

    const regTeacher = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "REGISTER_MEMBER",
          memberType: "TEACHER",
          linkedProfileId: tenant.teacherId,
        }),
      }),
    );
    expect(regTeacher.status).toBe(201);
    const teacherMember = (await regTeacher.json()).member;
    expect(teacherMember.maxBooksAllowed).toBe(5);

    // 4. Issue Physics copy 1 to Aarav with past dueDate -> becomes OVERDUE
    const issueAarav = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ISSUE_BOOK",
          bookId: physicsBook.id,
          memberId: aaravMember.id,
          issueDate: "2026-01-01",
          dueDate: "2026-01-10",
          remarks: "Term exam prep",
        }),
      }),
    );
    expect(issueAarav.status).toBe(201);
    const aaravLoan = (await issueAarav.json()).circulation;
    expect(aaravLoan.circulationRef).toBe("CIR-2026-0001");
    expect(aaravLoan.status).toBe("OVERDUE");
    expect(aaravLoan.overdueDays).toBeGreaterThan(0);

    // 5. Borrowing limit enforced (Aarav quota is 1/1)
    const quotaBlocked = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ISSUE_BOOK",
          bookId: historyBook.id,
          memberId: aaravMember.id,
          issueDate: "2026-01-02",
          dueDate: "2026-01-15",
        }),
      }),
    );
    expect(quotaBlocked.status).toBe(400);

    // 6. Issue Physics copy 2 to Riya -> now 0 available; Teacher gets 409 trying to borrow copy 3
    const issueRiya = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ISSUE_BOOK",
          bookId: physicsBook.id,
          memberId: riyaMember.id,
          issueDate: "2026-01-02",
          dueDate: "2026-01-16",
        }),
      }),
    );
    expect(issueRiya.status).toBe(201);
    const riyaLoan = (await issueRiya.json()).circulation;

    const noStockRes = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ISSUE_BOOK",
          bookId: physicsBook.id,
          memberId: teacherMember.id,
          issueDate: "2026-01-03",
          dueDate: "2026-01-20",
        }),
      }),
    );
    expect(noStockRes.status).toBe(409);

    // 7. Suspended member blocked from borrowing
    await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "TOGGLE_MEMBER_STATUS",
          memberId: riyaMember.id,
          status: "SUSPENDED",
        }),
      }),
    );
    const suspendedBlocked = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "ISSUE_BOOK",
          bookId: historyBook.id,
          memberId: riyaMember.id,
          issueDate: "2026-01-03",
          dueDate: "2026-01-20",
        }),
      }),
    );
    expect(suspendedBlocked.status).toBe(400);

    // 8. Scoped viewer access + Student Portal sync
    const aaravView = await libraryGet(
      new NextRequest("http://localhost:3000/api/school/library", {
        headers: { cookie: tenant.aaravCookie },
      }),
    );
    expect(aaravView.status).toBe(200);
    const aaravWs = (await aaravView.json()).workspace;
    expect(aaravWs.books).toHaveLength(2);
    expect(aaravWs.members).toHaveLength(1);
    expect(aaravWs.members[0].id).toBe(aaravMember.id);
    expect(aaravWs.circulations).toHaveLength(1);
    expect(aaravWs.circulations[0].id).toBe(aaravLoan.id);
    expect(aaravWs.studentOptions).toBeUndefined();

    const portalRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        headers: { cookie: tenant.aaravCookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(portalRes.status).toBe(200);
    const portalBody = await portalRes.json();
    expect(portalBody.data.libraryBooks).toHaveLength(1);
    expect(portalBody.data.libraryBooks[0].bookTitle).toBe("Concepts of Physics");
    expect(portalBody.data.libraryBooks[0].status).toBe("OVERDUE");

    // 9. Return Aarav's book cleanly (restores copy 0 -> 1, records 2 overdue days) + guard duplicate return
    const retAarav = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "RETURN_BOOK",
          circulationId: aaravLoan.id,
          returnDate: "2026-01-12",
          condition: "GOOD",
        }),
      }),
    );
    expect(retAarav.status).toBe(200);
    const retAaravBody = await retAarav.json();
    expect(retAaravBody.circulation.status).toBe("RETURNED");
    expect(retAaravBody.circulation.overdueDays).toBe(2);

    const dupReturn = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "RETURN_BOOK",
          circulationId: aaravLoan.id,
          returnDate: "2026-01-13",
          condition: "GOOD",
        }),
      }),
    );
    expect(dupReturn.status).toBe(409);

    // 10. Return Riya's book as LOST -> copy does not re-enter availableCopies
    const retRiyaLost = await libraryPost(
      new NextRequest("http://localhost:3000/api/school/library", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "RETURN_BOOK",
          circulationId: riyaLoan.id,
          returnDate: "2026-01-14",
          condition: "LOST",
        }),
      }),
    );
    expect(retRiyaLost.status).toBe(200);

    const finalAdminGet = await libraryGet(
      new NextRequest("http://localhost:3000/api/school/library", {
        headers: { cookie: tenant.adminCookie },
      }),
    );
    const finalWs = (await finalAdminGet.json()).workspace;
    const finalPhysics = finalWs.books.find((b: { id: string }) => b.id === physicsBook.id);
    expect(finalPhysics.availableCopies).toBe(1);
    expect(finalPhysics.issuedCopies).toBe(0);
    expect(finalWs.summary.returnedCount).toBe(2);
    expect(finalWs.summary.activeIssuedCount).toBe(0);
  });
});
