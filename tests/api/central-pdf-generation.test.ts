import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { GET as centralPdfGet, POST as centralPdfPost } from "@/app/api/school/pdf/route";
import { GET as timetablePdfGet } from "@/app/api/school/academics/timetable/pdf/route";
import { GET as feeStatementPdfGet } from "@/app/api/school/fees/statement/pdf/route";
import { GET as feeReceiptPdfGet } from "@/app/api/school/fees/receipt/pdf/route";
import { GET as studentDossierPdfGet } from "@/app/api/school/students/[studentId]/dossier/pdf/route";
import { GET as staffPayslipPdfGet } from "@/app/api/school/staff/payslip/pdf/route";
import { POST as academicsPost } from "@/app/api/school/academics/route";
import { POST as feesPost } from "@/app/api/school/fees/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as staffPost } from "@/app/api/school/staff/route";
import { PUT as staffSalaryPut } from "@/app/api/school/staff/[staffId]/salary/route";
import { POST as staffPayrollPost } from "@/app/api/school/staff/payroll/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedCentralPdfTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Central PDF Academy ${unique}`,
      slug: `central-pdf-${unique.toLowerCase()}`,
      code: `CP-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
    },
    user: {
      name: `Principal ${tag}`,
      email: `pdf-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const stuEmail = `stu-pdf-${unique.toLowerCase()}@scholonix.example`;
  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: "Ananya PDF Student",
    email: stuEmail,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession({ ...admin, school });
  const fullStudent = await authRepository.findUserById(studentUser.id);
  const studentSess = await sessionService.createSession({ ...fullStudent!, school });

  return {
    school,
    stuEmail,
    adminCookie: `${cookieName}=${adminSess.token}`,
    studentCookie: `${cookieName}=${studentSess.token}`,
  };
}

async function assertValidPdfResponse(res: Response, expectedDocType?: string) {
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("application/pdf");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  if (expectedDocType) {
    expect(res.headers.get("x-pdf-document-type")).toBe(expectedDocType);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  expect(buf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  const parsed = await PDFDocument.load(buf);
  expect(parsed.getPageCount()).toBeGreaterThanOrEqual(1);
  return parsed;
}

describe("Centralized PDF Generation System", () => {
  it("enforces auth, cross-tenant boundaries, role-filtered catalog, and generates valid PDFs across all core modules", async () => {
    const { school, stuEmail, adminCookie, studentCookie } = await seedCentralPdfTenant("Core");

    // 1. Unauthenticated request is rejected
    const unauthRes = await centralPdfGet(
      new NextRequest("http://localhost/api/school/pdf?catalog=1"),
    );
    expect(unauthRes.status).toBe(401);

    // 2. Cross-tenant probe is rejected
    const crossRes = await centralPdfGet(
      new NextRequest("http://localhost/api/school/pdf?type=ACADEMIC_CALENDAR&schoolId=00000000-0000-4000-8000-000000000001", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(crossRes.status).toBe(403);

    // 3. Catalog differs for Admin vs Student
    const adminCatRes = await centralPdfGet(
      new NextRequest("http://localhost/api/school/pdf?catalog=1", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(adminCatRes.status).toBe(200);
    const adminCat = await adminCatRes.json();
    const adminTypes = (adminCat.catalog as Array<{ type: string }>).map((c) => c.type);
    expect(adminTypes).toContain("CLASS_TIMETABLE");
    expect(adminTypes).toContain("TEACHER_TIMETABLE");
    expect(adminTypes).toContain("MASTER_TIMETABLE");
    expect(adminTypes).toContain("FEE_STATEMENT");
    expect(adminTypes).toContain("STAFF_PAYSLIP");

    const studentCatRes = await centralPdfGet(
      new NextRequest("http://localhost/api/school/pdf?catalog=1", {
        headers: { cookie: studentCookie },
      }),
    );
    expect(studentCatRes.status).toBe(200);
    const studentCat = await studentCatRes.json();
    const stuTypes = (studentCat.catalog as Array<{ type: string }>).map((c) => c.type);
    expect(stuTypes).toContain("CLASS_TIMETABLE");
    expect(stuTypes).toContain("FEE_STATEMENT");
    expect(stuTypes).not.toContain("MASTER_TIMETABLE");
    expect(stuTypes).not.toContain("ADMISSION_APPLICATION");

    // 4. Create Class, Section, Room, Term, Holiday & Timetable Slots
    await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "CREATE_CLASS",
          name: "Class V",
          academicYear: "2026 – 2027",
          department: "Primary",
        }),
      }),
    );

    await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_ROOM_RESOURCE",
          name: "Room 204",
          type: "Classroom",
          capacity: 40,
          location: "Main Block",
          status: "Active",
        }),
      }),
    );

    await academicsPost(
      new NextRequest("http://localhost/api/school/academics", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: "2026 – 2027",
          className: "Class V",
          sectionName: "A",
          dayOfWeek: "MON",
          periodNumber: 1,
          startTime: "08:00",
          endTime: "08:45",
          subjectName: "Mathematics",
          subjectCode: "MAT-101",
          teacherName: "Dr. Meera Iyer",
          roomNumber: "Room 204",
        }),
      }),
    );

    // 5. Generate Class, Teacher, Room, Master, and Academic Calendar PDFs
    await assertValidPdfResponse(
      await timetablePdfGet(
        new NextRequest(
          "http://localhost/api/school/academics/timetable/pdf?scope=class&className=Class%20V&sectionName=A",
          { headers: { cookie: adminCookie } },
        ),
      ),
      "CLASS_TIMETABLE",
    );

    await assertValidPdfResponse(
      await timetablePdfGet(
        new NextRequest(
          "http://localhost/api/school/academics/timetable/pdf?scope=teacher&teacherName=Dr.%20Meera%20Iyer",
          { headers: { cookie: adminCookie } },
        ),
      ),
      "TEACHER_TIMETABLE",
    );

    await assertValidPdfResponse(
      await timetablePdfGet(
        new NextRequest(
          "http://localhost/api/school/academics/timetable/pdf?scope=room&roomNumber=Room%20204",
          { headers: { cookie: adminCookie } },
        ),
      ),
      "ROOM_TIMETABLE",
    );

    const masterPdf = await assertValidPdfResponse(
      await centralPdfPost(
        new NextRequest("http://localhost/api/school/pdf", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: adminCookie },
          body: JSON.stringify({ type: "MASTER_TIMETABLE", disposition: "inline", params: {} }),
        }),
      ),
      "MASTER_TIMETABLE",
    );
    expect(masterPdf.getPageCount()).toBeGreaterThanOrEqual(2);

    await assertValidPdfResponse(
      await centralPdfGet(
        new NextRequest("http://localhost/api/school/pdf?type=ACADEMIC_CALENDAR", {
          headers: { cookie: adminCookie },
        }),
      ),
      "ACADEMIC_CALENDAR",
    );

    // 6. Enroll two students (one owned by signed-in STUDENT, one different class/student)
    const stu1Res = await studentsPost(
      new NextRequest("http://localhost/api/school/students", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "CREATE_STUDENT",
          studentName: "Ananya — 360° Sharma",
          admissionNumber: "ADM-PDF-001",
          grade: "Class V",
          section: "A",
          academicYear: "2026 – 2027",
          email: stuEmail,
          guardianName: "Rajesh Sharma",
          guardianRelation: "FATHER",
          guardianPhone: "+919811112233",
        }),
      }),
    );
    expect(stu1Res.status).toBe(201);
    const stu1Id = (await stu1Res.json()).student.id as string;

    const stu2Res = await studentsPost(
      new NextRequest("http://localhost/api/school/students", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "CREATE_STUDENT",
          studentName: "Kabir Other Class",
          admissionNumber: "ADM-PDF-002",
          grade: "Class VI",
          section: "B",
          academicYear: "2026 – 2027",
          guardianName: "Neha Verma",
          guardianRelation: "MOTHER",
          guardianPhone: "+919822223344",
        }),
      }),
    );
    expect(stu2Res.status).toBe(201);
    const stu2Id = (await stu2Res.json()).student.id as string;

    // Student Dossier PDF (tests WinAnsi sanitization too!) & ID Card PDF
    await assertValidPdfResponse(
      await studentDossierPdfGet(
        new NextRequest(`http://localhost/api/school/students/${stu1Id}/dossier/pdf`, {
          headers: { cookie: adminCookie },
        }),
        { params: Promise.resolve({ studentId: stu1Id }) },
      ),
      "STUDENT_DOSSIER",
    );

    await assertValidPdfResponse(
      await centralPdfGet(
        new NextRequest(`http://localhost/api/school/pdf?type=STUDENT_ID_CARD&studentId=${stu1Id}`, {
          headers: { cookie: adminCookie },
        }),
      ),
      "STUDENT_ID_CARD",
    );

    // Student CAN download own class routine, CANNOT download Class VI routine
    await assertValidPdfResponse(
      await centralPdfGet(
        new NextRequest("http://localhost/api/school/pdf?type=CLASS_TIMETABLE", {
          headers: { cookie: studentCookie },
        }),
      ),
      "CLASS_TIMETABLE",
    );
    const forbiddenClassRes = await centralPdfGet(
      new NextRequest(
        "http://localhost/api/school/pdf?type=CLASS_TIMETABLE&className=Class%20VI&sectionName=B",
        { headers: { cookie: studentCookie } },
      ),
    );
    expect(forbiddenClassRes.status).toBe(403);

    // 7. Create Fee Head + Assign Fee + Collect Payment -> test Receipt & Statement PDFs
    const headRes = await feesPost(
      new NextRequest("http://localhost/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "CREATE_FEE_HEAD",
          code: "TUI-Q1",
          name: "Tuition Fee Q1",
          category: "TUITION",
          frequency: "QUARTERLY",
          defaultAmountPaise: 500000,
        }),
      }),
    );
    expect(headRes.status).toBe(201);
    const { feeHeadId } = (await headRes.json()) as { feeHeadId: string };

    await feesPost(
      new NextRequest("http://localhost/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "ASSIGN_STUDENT_FEE",
          studentId: stu1Id,
          academicYear: "2026 – 2027",
          feeHeadId,
          amountPaise: 500000,
          dueDate: "2026-05-10",
        }),
      }),
    );

    const payRes = await feesPost(
      new NextRequest("http://localhost/api/school/fees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          action: "RECORD_COUNTER_PAYMENT",
          studentId: stu1Id,
          academicYear: "2026 – 2027",
          feeHeadLabel: "Tuition Fee Q1",
          paymentType: "PARTIAL",
          amountPaise: 300000,
          paymentDate: "2026-04-15",
          paymentMode: "UPI",
          idempotencyKey: `idem-pdf-${school.id}`,
        }),
      }),
    );
    expect(payRes.status).toBe(201);
    const { receiptNumber } = (await payRes.json()) as { receiptNumber: string };

    await assertValidPdfResponse(
      await feeReceiptPdfGet(
        new NextRequest(
          `http://localhost/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(receiptNumber)}`,
          { headers: { cookie: studentCookie } },
        ),
      ),
      "FEE_RECEIPT",
    );

    await assertValidPdfResponse(
      await feeStatementPdfGet(
        new NextRequest(
          `http://localhost/api/school/fees/statement/pdf?studentId=${encodeURIComponent(stu1Id)}`,
          { headers: { cookie: studentCookie } },
        ),
      ),
      "FEE_STATEMENT",
    );

    // Student cannot fetch another student's fee statement
    const otherStmtRes = await feeStatementPdfGet(
      new NextRequest(
        `http://localhost/api/school/fees/statement/pdf?studentId=${encodeURIComponent(stu2Id)}`,
        { headers: { cookie: studentCookie } },
      ),
    );
    expect(otherStmtRes.status).toBe(403);

    // 8. Staff member + Salary + Payroll Run -> Staff Payslip PDF
    const stRes = await staffPost(
      new NextRequest("http://localhost/api/school/staff", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          fullName: "Vikram Kulkarni",
          phone: "+919900112233",
          department: "Science",
          designation: "Senior Lecturer",
          staffCategory: "TEACHING",
          employmentType: "FULL_TIME",
          experienceYears: 6,
        }),
      }),
    );
    expect(stRes.status).toBe(201);
    const staffId = (await stRes.json()).staff.id as string;

    const salRes = await staffSalaryPut(
      new NextRequest(`http://localhost/api/school/staff/${staffId}/salary`, {
        method: "PUT",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          effectiveFrom: "2026-04-01",
          basicPaise: 3500000,
          hraPaise: 1200000,
          allowancesPaise: 300000,
          deductionsPaise: 200000,
        }),
      }),
      { params: Promise.resolve({ staffId }) },
    );
    expect(salRes.status).toBe(200);

    const runRes = await staffPayrollPost(
      new NextRequest("http://localhost/api/school/staff/payroll", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          year: 2026,
          month: 4,
          workingDays: 26,
          idempotencyKey: `payroll-pdf-${school.id}`,
        }),
      }),
    );
    expect(runRes.status).toBe(201);
    const payrollRun = (await runRes.json()).payrollRun;
    const payslipId = payrollRun.payslips[0].id as string;

    await assertValidPdfResponse(
      await staffPayslipPdfGet(
        new NextRequest(
          `http://localhost/api/school/staff/payslip/pdf?payslipId=${encodeURIComponent(payslipId)}`,
          { headers: { cookie: adminCookie } },
        ),
      ),
      "STAFF_PAYSLIP",
    );

    // Student cannot download staff payslips
    const forbiddenPayslipRes = await staffPayslipPdfGet(
      new NextRequest(
        `http://localhost/api/school/staff/payslip/pdf?payslipId=${encodeURIComponent(payslipId)}`,
        { headers: { cookie: studentCookie } },
      ),
    );
    expect(forbiddenPayslipRes.status).toBe(403);
  });
});
