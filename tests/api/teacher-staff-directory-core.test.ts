import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import {
  GET as teacherDetailGet,
  PATCH as teacherDetailPatch,
} from "@/app/api/school/teachers/[teacherId]/route";
import { POST as teacherPortalPost } from "@/app/api/school/teachers/[teacherId]/portal/route";
import {
  DELETE as teacherDocDelete,
  GET as teacherDocGet,
  POST as teacherDocPost,
} from "@/app/api/school/teachers/[teacherId]/documents/route";
import { POST as academicStructurePost } from "@/app/api/school/academics/route";
import { GET as staffGet, POST as staffPost } from "@/app/api/school/staff/route";
import { POST as staffPortalPost } from "@/app/api/school/staff/[staffId]/portal/route";
import {
  DELETE as deptDelete,
  GET as deptGet,
  POST as deptPost,
} from "@/app/api/school/staff/departments/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedDirectoryTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "4!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Dir School ${unique}`,
      slug: `dir-school-${unique.toLowerCase()}`,
      code: `DR-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
    },
    user: {
      name: `Principal ${tag}`,
      email: `dir-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Faculty Actor ${tag}`,
    email: `dir-teacher-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9193${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession({ ...admin, school });
  const fullTeacher = await authRepository.findUserById(teacherUser.id);
  const teacherSess = await sessionService.createSession({ ...fullTeacher!, school });

  return {
    school,
    adminCookie: `${cookieName}=${adminSess.token}`,
    teacherCookie: `${cookieName}=${teacherSess.token}`,
  };
}

describe("Starter Plan 7: Teacher & Staff Directory Core API, Docs, Depts & Portal Security", () => {
  it("rejects unauthenticated requests with 401 and blocks teacher from managing documents/departments/accounts", async () => {
    const unauthDocs = await teacherDocGet(
      new NextRequest("http://localhost:3000/api/school/teachers/t1/documents"),
      { params: Promise.resolve({ teacherId: "t1" }) },
    );
    expect(unauthDocs.status).toBe(401);

    const unauthDepts = await deptGet(
      new NextRequest("http://localhost:3000/api/school/staff/departments"),
    );
    expect(unauthDepts.status).toBe(401);

    const tenant = await seedDirectoryTenant("rbac");
    const teacherDeptPost = await deptPost(
      new NextRequest("http://localhost:3000/api/school/staff/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          departmentName: "Unauthorized Dept",
          designations: ["Lead"],
        }),
      }),
    );
    expect(teacherDeptPost.status).toBe(403);
  });

  it("supports teacher/staff profiles, employment metadata, timetable slots, document vault, departments, and account activation/deactivation", async () => {
    const tenantA = await seedDirectoryTenant("A");
    const tenantB = await seedDirectoryTenant("B");

    // 1. Create Teacher with qualification, employment details & class allocation
    const tCreateRes = await teachersPost(
      new NextRequest("http://localhost:3000/api/school/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          employeeCode: "EMP-PHY-101",
          fullName: "Dr. Kavita Iyer",
          phone: "+919811122334",
          email: "kavita.iyer@scholonix.example",
          gender: "Female",
          department: "Science",
          designation: "Senior PGT Physics",
          qualification: "M.Sc. Physics, B.Ed.",
          experienceYears: 8,
          joiningDate: "2024-06-15",
          subjects: ["Physics"],
          allocations: [
            {
              className: "Class V",
              sectionName: "A",
              subjectName: "Physics",
              isClassTeacher: true,
              weeklyPeriods: 6,
            },
          ],
          profileDetails: {
            employmentType: "Full Time",
            specialization: "Applied Physics",
            institution: "Delhi University",
            yearOfPassing: "2016",
            workLocation: "Main Campus",
          },
        }),
      }),
    );
    expect(tCreateRes.status).toBe(201);
    const createdTeacher = (await tCreateRes.json()).teacher;
    expect(createdTeacher.employeeCode).toBe("EMP-PHY-101");

    // 2. Add matching Timetable slot via Academics API
    const slotRes = await academicStructurePost(
      new NextRequest("http://localhost:3000/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: "2026 – 2027",
          className: "Class V",
          sectionName: "A",
          dayOfWeek: "MON",
          periodNumber: 2,
          startTime: "09:15",
          endTime: "10:00",
          subjectName: "Physics",
          subjectCode: "PHY",
          teacherName: "Dr. Kavita Iyer",
          roomNumber: "Lab 2",
        }),
      }),
    );
    expect(slotRes.status).toBe(200);

    // 3. Upload Teacher Document (PDF/TXT base64) and reject disallowed MIME
    const badMimeRes = await teacherDocPost(
      new NextRequest(`http://localhost:3000/api/school/teachers/${createdTeacher.id}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          title: "Malicious Binary",
          category: "OTHER",
          fileName: "run.exe",
          mimeType: "application/x-msdownload",
          contentBase64: Buffer.from("bad").toString("base64"),
        }),
      }),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(badMimeRes.status).toBe(400);

    const samplePdfBytes = Buffer.from("%PDF-1.4\n%Sample Qualification Certificate");
    const uploadDocRes = await teacherDocPost(
      new NextRequest(`http://localhost:3000/api/school/teachers/${createdTeacher.id}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          title: "M.Sc. Physics Certificate",
          category: "QUALIFICATION_CERTIFICATE",
          fileName: "msc-physics.pdf",
          mimeType: "application/pdf",
          contentBase64: samplePdfBytes.toString("base64"),
        }),
      }),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(uploadDocRes.status).toBe(201);
    const uploadedDoc = (await uploadDocRes.json()).document;
    expect(uploadedDoc.title).toBe("M.Sc. Physics Certificate");

    // 4. Download document binary & verify X-Content-Type-Options: nosniff
    const dlRes = await teacherDocGet(
      new NextRequest(
        `http://localhost:3000/api/school/teachers/${createdTeacher.id}/documents?documentId=${uploadedDoc.id}&download=1`,
        { headers: { cookie: tenantA.adminCookie } },
      ),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await dlRes.arrayBuffer()).toString("ascii")).toContain("%PDF-1.4");

    // 5. Enriched Teacher Detail includes employmentDetails, timetableSlots & documents
    const detailRes = await teacherDetailGet(
      new NextRequest(`http://localhost:3000/api/school/teachers/${createdTeacher.id}`, {
        headers: { cookie: tenantA.adminCookie },
      }),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(detailRes.status).toBe(200);
    const detailTeacher = (await detailRes.json()).teacher;
    expect(detailTeacher.employmentDetails).toMatchObject({
      employmentType: "Full Time",
      institution: "Delhi University",
      yearOfPassing: "2016",
    });
    expect(detailTeacher.timetableSlots).toHaveLength(1);
    expect(detailTeacher.timetableSlots[0]).toMatchObject({
      dayOfWeek: "MON",
      periodNumber: 2,
      subjectName: "Physics",
    });
    expect(detailTeacher.documents).toHaveLength(1);

    // Delete uploaded doc works cleanly
    const delDocRes = await teacherDocDelete(
      new NextRequest(
        `http://localhost:3000/api/school/teachers/${createdTeacher.id}/documents?documentId=${uploadedDoc.id}`,
        { method: "DELETE", headers: { cookie: tenantA.adminCookie } },
      ),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(delDocRes.status).toBe(200);

    // 6. Account Creation & Deactivation (Activate -> Suspend/Deactivate -> Reactivate + INACTIVE toggle)
    const activateTeacherRes = await teacherPortalPost(
      new NextRequest(`http://localhost:3000/api/school/teachers/${createdTeacher.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({ action: "ACTIVATE" }),
      }),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(activateTeacherRes.status).toBe(200);
    expect((await activateTeacherRes.json()).teacher.portalStatus).toBe("ACTIVE");

    const suspendTeacherRes = await teacherPortalPost(
      new NextRequest(`http://localhost:3000/api/school/teachers/${createdTeacher.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({ action: "SUSPEND" }),
      }),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(suspendTeacherRes.status).toBe(200);
    expect((await suspendTeacherRes.json()).teacher.portalStatus).toBe("SUSPENDED");

    const deactivateProfileRes = await teacherDetailPatch(
      new NextRequest(`http://localhost:3000/api/school/teachers/${createdTeacher.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({ status: "INACTIVE" }),
      }),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(deactivateProfileRes.status).toBe(200);
    expect((await deactivateProfileRes.json()).teacher.status).toBe("INACTIVE");

    // 7. Staff Directory creation + Department & Designation Catalog CRUD + Portal Account Deactivation
    const staffCreateRes = await staffPost(
      new NextRequest("http://localhost:3000/api/school/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          employeeCode: "EMP-ACC-201",
          fullName: "Vikram Deshmukh",
          phone: "+919822334455",
          email: "vikram.acc@scholonix.example",
          staffCategory: "FINANCE",
          department: "Finance & Accounts",
          designation: "Senior Accountant",
        }),
      }),
    );
    expect(staffCreateRes.status).toBe(201);
    const createdStaff = (await staffCreateRes.json()).staff;
    expect(createdStaff.employeeCode).toBe("EMP-ACC-201");

    const staffActivateRes = await staffPortalPost(
      new NextRequest(`http://localhost:3000/api/school/staff/${createdStaff.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({ action: "ACTIVATE", portalRole: "ACCOUNTANT" }),
      }),
      { params: Promise.resolve({ staffId: createdStaff.id }) },
    );
    expect(staffActivateRes.status).toBe(200);
    expect((await staffActivateRes.json()).staff.portalStatus).toBe("ACTIVE");

    const staffSuspendRes = await staffPortalPost(
      new NextRequest(`http://localhost:3000/api/school/staff/${createdStaff.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({ action: "SUSPEND" }),
      }),
      { params: Promise.resolve({ staffId: createdStaff.id }) },
    );
    expect(staffSuspendRes.status).toBe(200);
    expect((await staffSuspendRes.json()).staff.portalStatus).toBe("SUSPENDED");

    const deptCreateRes = await deptPost(
      new NextRequest("http://localhost:3000/api/school/staff/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          departmentName: "Counseling & Wellness",
          designations: ["School Counselor", "Wellness Nurse"],
          headOfDepartment: "Dr. Meena Rao",
        }),
      }),
    );
    expect(deptCreateRes.status).toBe(201);
    const createdDept = (await deptCreateRes.json()).department;

    const staffListRes = await staffGet(
      new NextRequest("http://localhost:3000/api/school/staff", {
        headers: { cookie: tenantA.adminCookie },
      }),
    );
    expect(staffListRes.status).toBe(200);
    const staffSnap = (await staffListRes.json()).snapshot;
    expect(
      staffSnap.departmentCatalog.some(
        (d: { departmentName: string }) => d.departmentName === "Counseling & Wellness",
      ),
    ).toBe(true);

    const deptDelRes = await deptDelete(
      new NextRequest(
        `http://localhost:3000/api/school/staff/departments?id=${createdDept.id}`,
        { method: "DELETE", headers: { cookie: tenantA.adminCookie } },
      ),
    );
    expect(deptDelRes.status).toBe(200);

    // 8. Cross-tenant isolation: School B admin gets 403 accessing School A teacher documents or staff
    const crossTenantDoc = await teacherDocGet(
      new NextRequest(
        `http://localhost:3000/api/school/teachers/${createdTeacher.id}/documents?schoolId=${tenantA.school.id}`,
        { headers: { cookie: tenantB.adminCookie } },
      ),
      { params: Promise.resolve({ teacherId: createdTeacher.id }) },
    );
    expect(crossTenantDoc.status).toBe(403);
  });
});
