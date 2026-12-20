import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as portalGet, POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import { GET as leaveGet, POST as leavePost } from "@/app/api/mobile/leave/route";
import { portalCoreStore } from "@/server/school/portal-core-store";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { POST as academicsPost } from "@/app/api/school/academics/route";
import { GET as examsGet, POST as examsPost } from "@/app/api/school/exams/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedTeacherPortalTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "6!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Teacher Portal School ${unique}`,
      slug: `tp-school-${unique.toLowerCase()}`,
      code: `TP-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      name: `Principal ${tag}`,
      email: `tp-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `tp-teacher-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9193${Math.floor(10000000 + Math.random() * 89999999)}`;

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Dr. Kavita Iyer",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: "Rohan Mehta",
    email: `tp-stu-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminSess = await sessionService.createSession({ ...admin, school });
  const fullTeacher = await authRepository.findUserById(teacherUser.id);
  const teacherSess = await sessionService.createSession({ ...fullTeacher!, school });
  const fullStudent = await authRepository.findUserById(studentUser.id);
  const studentSess = await sessionService.createSession({ ...fullStudent!, school });

  const adminCookie = `${cookieName}=${adminSess.token}`;
  const teacherCookie = `${cookieName}=${teacherSess.token}`;
  const studentCookie = `${cookieName}=${studentSess.token}`;

  const tRes = await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Dr. Kavita Iyer",
        phone: teacherPhone,
        email: teacherEmail,
        gender: "Female",
        department: "Science",
        designation: "PGT Physics",
        qualification: "M.Sc. Physics, B.Ed.",
        experienceYears: 7,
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
      }),
    }),
  );
  expect(tRes.status).toBe(201);
  const teacherProfile = (await tRes.json()).teacher;

  async function enrollStudent(studentName: string, grade: string, section: string) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName,
          email: `${studentName.toLowerCase().replace(/[^a-z0-9]/g, "")}-${unique.toLowerCase()}@scholonix.example`,
          grade,
          section,
          academicYear: "2026 – 2027",
          guardianName: "Parent Demo",
          guardianRelation: "Father",
          guardianPhone: "+919500099999",
        }),
      }),
    );
    expect(res.status).toBe(201);
    return String((await res.json()).student.id);
  }

  const classVStudent1Id = await enrollStudent("Rohan Mehta", "Class V", "A");
  const classVStudent2Id = await enrollStudent("Sneha Nair", "Class V", "A");
  const unassignedStudentId = await enrollStudent("Kabir Verma", "Class VII", "B");

  return {
    school,
    password,
    teacherEmail,
    teacherProfile,
    adminCookie,
    teacherCookie,
    studentCookie,
    classVStudent1Id,
    classVStudent2Id,
    unassignedStudentId,
  };
}

describe("Starter Plan 9: Teacher Portal Core API, RBAC, Roster, Attendance, Marks & Leave", () => {
  it("enforces authentication, login redirect, role authorization, assignment scope, and leave approval guard", async () => {
    const unauthGet = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher"),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(unauthGet.status).toBe(401);

    const tenant = await seedTeacherPortalTenant("rbac");

    // 1. Teacher password login resolves to /{slug}/teacher
    const loginRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "password",
          identifier: tenant.teacherEmail,
          password: tenant.password,
          schoolSlug: tenant.school.slug,
        }),
      }),
    );
    expect(loginRes.status).toBe(200);
    expect((await loginRes.json()).data.redirectTo).toBe(`/${tenant.school.slug}/teacher`);

    // 2. Student cannot open Teacher Portal API
    const studentForbidden = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenant.studentCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(studentForbidden.status).toBe(403);

    // 3. Teacher cannot mark attendance for an unassigned class (Class VII - B)
    const wrongClassAttRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: "2026-12-21",
          className: "Class VII",
          sectionName: "B",
          entries: [{ studentId: tenant.unassignedStudentId, status: "PRESENT" }],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(wrongClassAttRes.status).toBe(403);

    // 4. Teacher cannot review/approve leave requests
    const reviewForbidden = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "REVIEW_LEAVE_REQUEST",
          requestId: "non-existent",
          status: "APPROVED",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(reviewForbidden.status).toBe(403);
  });

  it("delivers full Teacher Portal core workflow: roster, timetable, attendance marking, exam marks entry, calendar/notices, and leave requests", async () => {
    const tenant = await seedTeacherPortalTenant("e2e");
    const workingDayIso = "2026-12-21";
    const sundayIso = "2026-12-20";

    // 1. Setup Personal Published Timetable + Unrelated Teacher Slot
    await academicsPost(
      new NextRequest("http://localhost:3000/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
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
    await academicsPost(
      new NextRequest("http://localhost:3000/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: "2026 – 2027",
          className: "Class VII",
          sectionName: "B",
          dayOfWeek: "MON",
          periodNumber: 2,
          startTime: "09:15",
          endTime: "10:00",
          subjectName: "History",
          subjectCode: "HIS",
          teacherName: "Other Faculty",
          roomNumber: "205",
        }),
      }),
    );
    await academicsPost(
      new NextRequest("http://localhost:3000/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({ action: "PUBLISH_TIMETABLE", status: "PUBLISHED" }),
      }),
    );

    // 2. Create Exam with Assigned Physics paper + Unassigned Mathematics paper
    const exRes = await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_EXAM",
          title: "Mid-Term Assessment",
          academicYear: "2026 – 2027",
          term: "Term 1",
          classScope: "ALL",
          startDate: "2026-09-10",
          endDate: "2026-09-20",
        }),
      }),
    );
    const { examId } = await exRes.json();

    await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_PAPER",
          examId,
          className: "Class V",
          sectionName: "A",
          subjectName: "Physics",
          examDate: "2026-09-12",
          startTime: "09:00",
          endTime: "11:00",
          roomName: "Hall 1",
          maxMarks: 100,
          passingMarks: 35,
        }),
      }),
    );
    await examsPost(
      new NextRequest("http://localhost:3000/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_PAPER",
          examId,
          className: "Class VII",
          sectionName: "B",
          subjectName: "History",
          examDate: "2026-09-14",
          startTime: "09:00",
          endTime: "11:00",
          roomName: "Hall 2",
          maxMarks: 100,
          passingMarks: 35,
        }),
      }),
    );

    const exWs = await (
      await examsGet(
        new NextRequest("http://localhost:3000/api/school/exams", {
          headers: { cookie: tenant.adminCookie },
        }),
      )
    ).json();
    const physicsPaper = exWs.workspace.papers.find(
      (p: { className: string; subjectName: string }) =>
        p.className === "Class V" && p.subjectName === "Physics",
    );
    const historyPaper = exWs.workspace.papers.find(
      (p: { className: string; subjectName: string }) =>
        p.className === "Class VII" && p.subjectName === "History",
    );
    expect(physicsPaper).toBeTruthy();
    expect(historyPaper).toBeTruthy();

    // 3. Teacher loads portal payload
    const initialGet = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenant.teacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(initialGet.status).toBe(200);
    const payload = (await initialGet.json()).data;

    expect(payload.linked).toBe(true);
    expect(payload.teacher.fullName).toBe("Dr. Kavita Iyer");
    expect(payload.schoolInfo.name).toContain("Teacher Portal School");
    // Only assigned Class V - A students should appear in roster
    const rosterIds = payload.rosterStudents.map((s: { studentId: string }) => s.studentId);
    expect(rosterIds).toContain(tenant.classVStudent1Id);
    expect(rosterIds).toContain(tenant.classVStudent2Id);
    expect(rosterIds).not.toContain(tenant.unassignedStudentId);
    // Personal timetable contains only Dr. Kavita Iyer slots
    expect(payload.timetableSlots).toHaveLength(1);
    expect(payload.timetableSlots[0].subjectName).toBe("Physics");
    // Assigned exam papers only include Class V Physics
    expect(payload.assignedExamPapers).toHaveLength(1);
    expect(payload.assignedExamPapers[0].paperId).toBe(physicsPaper.id);

    // 4. Teacher cannot save marks for unassigned History paper
    const forbiddenMarks = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_EXAM_MARKS",
          examId,
          paperId: historyPaper.id,
          entries: [{ studentId: tenant.unassignedStudentId, marksObtained: 80, isAbsent: false }],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(forbiddenMarks.status).toBe(403);

    // 5. Class Teacher marks attendance for assigned Class V - A on a working day
    const attPost = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: workingDayIso,
          className: "Class V",
          sectionName: "A",
          entries: [
            { studentId: tenant.classVStudent1Id, status: "PRESENT" },
            { studentId: tenant.classVStudent2Id, status: "ABSENT" },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(attPost.status).toBe(200);

    // 5b. Sunday is off by default unless overrideHoliday is true
    const sundayBlockedRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: sundayIso,
          className: "Class V",
          sectionName: "A",
          entries: [
            { studentId: tenant.classVStudent1Id, status: "PRESENT" },
            { studentId: tenant.classVStudent2Id, status: "ABSENT" },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(sundayBlockedRes.status).toBe(400);

    const sundayOverrideRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: sundayIso,
          className: "Class V",
          sectionName: "A",
          overrideHoliday: true,
          entries: [
            { studentId: tenant.classVStudent1Id, status: "PRESENT" },
            { studentId: tenant.classVStudent2Id, status: "ABSENT" },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(sundayOverrideRes.status).toBe(200);

    // 6. Teacher saves marks for assigned Class V - Physics paper
    const marksPost = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_EXAM_MARKS",
          examId,
          paperId: physicsPaper.id,
          entries: [
            { studentId: tenant.classVStudent1Id, marksObtained: 89, isAbsent: false },
            { studentId: tenant.classVStudent2Id, marksObtained: null, isAbsent: true },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(marksPost.status).toBe(200);

    // 7. Teacher submits basic leave request -> Admin approves -> Teacher marks notification read
    const leaveSubmit = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SUBMIT_LEAVE_REQUEST",
          leaveType: "CASUAL",
          fromDate: "2026-10-12",
          toDate: "2026-10-13",
          reason: "Attending national science curriculum seminar.",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(leaveSubmit.status).toBe(201);
    const leaveBody = await leaveSubmit.json();
    expect(leaveBody.leaveRequest.daysCount).toBe(2);
    expect(leaveBody.leaveRequest.status).toBe("PENDING");

    const leaveReview = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "REVIEW_LEAVE_REQUEST",
          requestId: leaveBody.leaveRequest.id,
          status: "APPROVED",
          reviewerNote: "Approved; substitute arranged.",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(leaveReview.status).toBe(200);

    // Verify all persisted updates in refreshed Teacher Portal payload
    const refreshedGet = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenant.teacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(refreshedGet.status).toBe(200);
    const refreshed = (await refreshedGet.json()).data;

    expect(refreshed.todayAttendanceSessions).toHaveLength(1);
    expect(refreshed.todayAttendanceSessions[0].presentCount).toBe(1);
    expect(refreshed.todayAttendanceSessions[0].absentCount).toBe(1);
    expect(refreshed.existingExamMarks).toHaveLength(2);
    expect(refreshed.leaveRequests[0].status).toBe("APPROVED");
    expect(refreshed.notifications.length).toBeGreaterThan(0);

    const markReadRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({ action: "MARK_NOTIFICATION_READ", notificationId: "ALL" }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(markReadRes.status).toBe(200);
  });

  it("routes student leave requests first to the respected Class Teacher and teacher leave requests to the Headmaster/Principal", async () => {
    const tenant = await seedTeacherPortalTenant("hierarchy");
    const cookieName = getSessionCookieName();
    const suffix = `${Date.now()}-${randomBytes(2).toString("hex")}`;

    // 1. Seed a Subject-Only Teacher (NOT Class Teacher for Class V-A) and a Principal (Headmaster)
    const subjectTeacherEmail = `subj-teacher-${suffix}@scholonix.example`;
    const subjectTeacherPhone = `+9191${Math.floor(10000000 + Math.random() * 89999999)}`;
    const subjectTeacherUser = await platformRepository.createSchoolUser(tenant.school.id, {
      name: "Mr. Suresh Rao",
      email: subjectTeacherEmail,
      phone: subjectTeacherPhone,
      password: tenant.password,
      role: "TEACHER",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    });
    await teachersPost(
      new NextRequest("http://localhost:3000/api/school/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          employeeCode: `EMP-${randomBytes(2).toString("hex").toUpperCase()}`,
          fullName: "Mr. Suresh Rao",
          phone: subjectTeacherPhone,
          email: subjectTeacherEmail,
          gender: "Male",
          department: "Mathematics",
          designation: "TGT Maths",
          qualification: "M.Sc. Maths",
          experienceYears: 4,
          subjects: ["Mathematics"],
          allocations: [
            {
              className: "Class V",
              sectionName: "A",
              subjectName: "Mathematics",
              isClassTeacher: false,
              weeklyPeriods: 5,
            },
          ],
        }),
      }),
    );

    const principalUser = await platformRepository.createSchoolUser(tenant.school.id, {
      name: "Headmaster Verma",
      email: `headmaster-${suffix}@scholonix.example`,
      phone: `+9190${Math.floor(10000000 + Math.random() * 89999999)}`,
      password: tenant.password,
      role: "PRINCIPAL",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    });

    const fullSubjectTeacher = await authRepository.findUserById(subjectTeacherUser.id);
    const subjectTeacherSess = await sessionService.createSession({
      ...fullSubjectTeacher!,
      school: tenant.school,
    });
    const subjectTeacherCookie = `${cookieName}=${subjectTeacherSess.token}`;

    const fullPrincipal = await authRepository.findUserById(principalUser.id);
    const principalSess = await sessionService.createSession({
      ...fullPrincipal!,
      school: tenant.school,
    });
    const principalCookie = `${cookieName}=${principalSess.token}`;

    // 2. Enroll a linked Parent + Student in Class V-A (Dr. Kavita Iyer's Class Teacher section)
    const parentEmail = `parent-ct-${suffix}@scholonix.example`;
    const parentUser = await platformRepository.createSchoolUser(tenant.school.id, {
      name: "Meera Nair",
      email: parentEmail,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      password: tenant.password,
      role: "PARENT",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    });
    const fullParent = await authRepository.findUserById(parentUser.id);
    const parentSess = await sessionService.createSession({
      ...fullParent!,
      school: tenant.school,
    });
    const parentCookie = `${cookieName}=${parentSess.token}`;

    const stuCreateRes = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          studentName: "Ananya Nair",
          email: `ananya-${suffix}@scholonix.example`,
          grade: "Class V",
          section: "A",
          academicYear: "2026 – 2027",
          guardianName: "Meera Nair",
          guardianRelation: "Mother",
          guardianPhone: "+919800011223",
          guardianEmail: parentEmail,
        }),
      }),
    );
    expect(stuCreateRes.status).toBe(201);
    const childId = String((await stuCreateRes.json()).student.id);

    // 3. Parent submits leave application for Class V-A child
    const stuLeaveSubmit = await leavePost(
      new NextRequest("http://localhost:3000/api/mobile/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: parentCookie },
        body: JSON.stringify({
          studentId: childId,
          leaveType: "Medical Leave",
          fromDate: "2026-12-20",
          toDate: "2026-12-21",
          reason: "Viral fever; doctor advised two days rest.",
        }),
      }),
    );
    expect(stuLeaveSubmit.status).toBe(201);
    const leaveId = String((await stuLeaveSubmit.json()).application.id);

    // 4. Subject-only teacher (NOT Class Teacher) sees 0 requests, is blocked from reviewing leaves, and blocked from marking daily attendance
    const subjectDailyAttBlocked = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: subjectTeacherCookie },
        body: JSON.stringify({
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate: "2026-12-21",
          className: "Class V",
          sectionName: "A",
          entries: [{ studentId: childId, status: "PRESENT" }],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(subjectDailyAttBlocked.status).toBe(403);
    const subjTeacherList = await leaveGet(
      new NextRequest("http://localhost:3000/api/mobile/leave", {
        headers: { cookie: subjectTeacherCookie },
      }),
    );
    expect(subjTeacherList.status).toBe(200);
    expect((await subjTeacherList.json()).applications).toHaveLength(0);

    const subjTeacherPortal = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: subjectTeacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(subjTeacherPortal.status).toBe(200);
    expect((await subjTeacherPortal.json()).data.studentLeaveRequests).toHaveLength(0);

    const subjApproveAttempt = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: subjectTeacherCookie },
        body: JSON.stringify({
          action: "REVIEW_STUDENT_LEAVE_REQUEST",
          requestId: leaveId,
          status: "APPROVED",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(subjApproveAttempt.status).toBe(403);

    // 5. Respected Class Teacher (Dr. Kavita Iyer) sees the leave in Teacher Portal & approves it
    const ctPortalRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenant.teacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(ctPortalRes.status).toBe(200);
    const ctData = (await ctPortalRes.json()).data;
    expect(ctData.studentLeaveRequests.some((r: { id: string }) => r.id === leaveId)).toBe(true);

    const ctApproveRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "REVIEW_STUDENT_LEAVE_REQUEST",
          requestId: leaveId,
          status: "APPROVED",
          reviewerNote: "Get well soon — Class Teacher",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(ctApproveRes.status).toBe(200);
    expect((await ctApproveRes.json()).leaveRequest.status).toBe("APPROVED");

    // 6. Teacher submits leave -> goes to Headmaster/Principal (other teachers blocked 403)
    const tLeaveSubmit = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SUBMIT_LEAVE_REQUEST",
          leaveType: "SICK",
          fromDate: "2026-12-23",
          toDate: "2026-12-24",
          reason: "Medical checkup appointment.",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(tLeaveSubmit.status).toBe(201);
    const tLeaveId = String((await tLeaveSubmit.json()).leaveRequest.id);

    const peerApproveAttempt = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: subjectTeacherCookie },
        body: JSON.stringify({
          action: "REVIEW_LEAVE_REQUEST",
          requestId: tLeaveId,
          status: "APPROVED",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(peerApproveAttempt.status).toBe(403);

    const headmasterQueue = await portalCoreStore.listTeacherLeaveRequests({
      schoolId: tenant.school.id,
      isLeadership: true,
    });
    expect(headmasterQueue.some((l) => l.id === tLeaveId && l.status === "PENDING")).toBe(true);

    const headmasterApprove = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: principalCookie },
        body: JSON.stringify({
          action: "REVIEW_LEAVE_REQUEST",
          requestId: tLeaveId,
          status: "APPROVED",
          reviewerNote: "Approved by Headmaster.",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(headmasterApprove.status).toBe(200);
    expect((await headmasterApprove.json()).leaveRequest.status).toBe("APPROVED");
  });

  it("supports daily class logs, mock exams, mock marks entry, term question papers, assignment checks, and tenant isolation", async () => {
    const tenant = await seedTeacherPortalTenant("assess");
    const otherTenant = await seedTeacherPortalTenant("assess-iso");
    const suffix = randomBytes(3).toString("hex");
    const todayIso = new Date().toISOString().slice(0, 10);

    // Enroll a student in Class V-A (Dr. Kavita Iyer's assigned class)
    const stuRes = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          studentName: "Vivaan Kulkarni",
          email: `vivaan-${suffix}@scholonix.example`,
          grade: "Class V",
          section: "A",
          academicYear: "2026 – 2027",
          guardianName: "Ramesh Kulkarni",
          guardianRelation: "Father",
          guardianPhone: "+919800055443",
          guardianEmail: `ramesh-${suffix}@scholonix.example`,
        }),
      }),
    );
    expect(stuRes.status).toBe(201);
    const studentId = String((await stuRes.json()).student.id);

    // 1. LOG_DAILY_CLASS on assigned class succeeds; unassigned class blocked 403
    const logOk = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "LOG_DAILY_CLASS",
          sessionDate: todayIso,
          periodNumber: 2,
          className: "Class V",
          sectionName: "A",
          subjectName: "Physics",
          topicTaught: "Force and Laws of Motion",
          summary: "Solved numerical examples from Exercise 2.",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(logOk.status).toBe(201);
    expect((await logOk.json()).dailyClassLog.topicTaught).toBe("Force and Laws of Motion");

    const logUnassigned = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "LOG_DAILY_CLASS",
          sessionDate: todayIso,
          periodNumber: 4,
          className: "Class IX",
          sectionName: "C",
          subjectName: "History",
          topicTaught: "Unauthorized Class Log",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(logUnassigned.status).toBe(403);

    // 2. SAVE_MOCK_EXAM (Draft with extended wizard metadata -> Publish update) + SAVE_MOCK_EXAM_MARKS + bounds & cross-tenant isolation
    const mockDraft = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM",
          title: "Unit Test – 2 Draft",
          examType: "Unit Test",
          className: "Class V",
          sectionName: "A",
          subjectName: "Physics",
          scheduledDate: todayIso,
          startTime: "09:00",
          endTime: "10:00",
          durationMinutes: 60,
          examMode: "Hybrid",
          totalMarks: 20,
          passingMarks: 8,
          gradingSystem: "Percentage",
          shuffleQuestions: true,
          showResultsToStudents: false,
          addToExamSchedule: true,
          status: "DRAFT",
          questions: [],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(mockDraft.status).toBe(201);
    const draftPayload = (await mockDraft.json()).mockExam;
    expect(draftPayload.status).toBe("DRAFT");
    expect(draftPayload.examType).toBe("Unit Test");
    expect(draftPayload.examMode).toBe("Hybrid");
    expect(draftPayload.startTime).toBe("09:00");
    expect(draftPayload.endTime).toBe("10:00");
    expect(draftPayload.gradingSystem).toBe("Percentage");
    expect(draftPayload.shuffleQuestions).toBe(true);
    expect(draftPayload.showResultsToStudents).toBe(false);
    expect(draftPayload.addToExamSchedule).toBe(true);

    const mockCreate = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM",
          id: draftPayload.id,
          title: "Weekly Kinematics Practice Test",
          examType: "Unit Test",
          className: "Class V",
          sectionName: "A",
          subjectName: "Physics",
          scheduledDate: todayIso,
          startTime: "09:00",
          endTime: "09:45",
          durationMinutes: 45,
          examMode: "Online",
          totalMarks: 20,
          passingMarks: 8,
          gradingSystem: "Grade (A–F)",
          shuffleQuestions: true,
          showResultsToStudents: true,
          addToExamSchedule: true,
          showInstructionsBeforeStart: true,
          allowAttachments: true,
          preventSwitching: true,
          instructionDisplayTime: "3 Minutes",
          examLanguage: "Bengali",
          additionalGuidelines: "Write roll number clearly.",
          instructions: "Attempt all questions neatly.",
          status: "PUBLISHED",
          questions: [
            {
              prompt: "SI unit of acceleration?",
              questionType: "MCQ",
              marks: 2,
              options: ["m/s", "m/s^2", "N", "J"],
              correctAnswer: "m/s^2",
            },
            {
              prompt: "Velocity is a vector quantity.",
              questionType: "TRUE_FALSE",
              marks: 2,
              options: ["True", "False"],
              correctAnswer: "True",
            },
            {
              prompt: "Rate of change of momentum equals net ________.",
              questionType: "FILL_BLANK",
              marks: 2,
              correctAnswer: "Force",
            },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(mockCreate.status).toBe(200);
    const createdMock = (await mockCreate.json()).mockExam;
    expect(createdMock.examMode).toBe("Online");
    expect(createdMock.gradingSystem).toBe("Grade (A–F)");
    expect(createdMock.showResultsToStudents).toBe(true);
    expect(createdMock.allowAttachments).toBe(true);
    expect(createdMock.preventSwitching).toBe(true);
    expect(createdMock.instructionDisplayTime).toBe("3 Minutes");
    expect(createdMock.examLanguage).toBe("Bengali");
    expect(createdMock.additionalGuidelines).toBe("Write roll number clearly.");
    const mockExamId = String(createdMock.id);

    const marksBadBounds = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM_MARKS",
          mockExamId,
          entries: [{ studentId, marksObtained: 25, isAbsent: false }],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(marksBadBounds.status).toBe(400);

    const marksOk = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM_MARKS",
          mockExamId,
          entries: [{ studentId, marksObtained: 18, isAbsent: false, remarks: "Well done" }],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(marksOk.status).toBe(200);
    expect((await marksOk.json()).mockExam.marks).toHaveLength(1);

    const crossTenantMockDelete = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otherTenant.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_MOCK_EXAM",
          mockExamId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect([400, 403, 404]).toContain(crossTenantMockDelete.status);

    // 3. SAVE_QUESTION_PAPER + cross-tenant isolation
    const qpCreate = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_QUESTION_PAPER",
          title: "Term 1 Summative Physics Paper",
          term: "Term 1",
          academicYear: "2026 – 2027",
          className: "Class V",
          sectionName: "A",
          subjectName: "Physics",
          durationMinutes: 120,
          maxMarks: 100,
          status: "FINALIZED",
          setType: "Practice Set",
          sections: [
            {
              title: "Section A - Objective",
              instructions: "Attempt all questions.",
              questions: [
                {
                  sourceQuestionBankId: "qb-src-1",
                  prompt: "Define inertia with one example.",
                  questionType: "SHORT",
                  marks: 5,
                  answerKey: "Tendency of an object to resist change in state of motion.",
                },
              ],
            },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(qpCreate.status).toBe(201);
    const qpPayload = await qpCreate.json();
    const qpId = String(qpPayload.questionPaper.id);
    expect(qpPayload.questionPaper.setType).toBe("Practice Set");
    expect(qpPayload.questionPaper.sections[0].questions[0].sourceQuestionBankId).toBe("qb-src-1");

    const portalGetRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenant.teacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(portalGetRes.status).toBe(200);
    const portalPayload = (await portalGetRes.json()).data;
    expect(portalPayload.dailyClassLogs.length).toBeGreaterThanOrEqual(1);
    expect(portalPayload.mockExams.some((m: { id: string }) => m.id === mockExamId)).toBe(true);
    expect(portalPayload.questionPapers.some((p: { id: string }) => p.id === qpId)).toBe(true);

    const crossTenantQpDelete = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otherTenant.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_QUESTION_PAPER",
          questionPaperId: qpId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect([400, 403, 404]).toContain(crossTenantQpDelete.status);

    // 3b. SAVE_QUESTION_BANK_ITEM + BULK_QUESTION_BANK_ACTION + cross-tenant isolation
    const qbCreate = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_QUESTION_BANK_ITEM",
          prompt: "What is the SI unit of work?",
          questionType: "MCQ",
          difficulty: "Easy",
          className: "Class V",
          sectionName: "A",
          subjectName: "Physics",
          marks: 2,
          options: ["Joule", "Newton", "Watt", "Pascal"],
          singleCorrect: true,
          correctOptionIndices: [0],
          answerKey: "Joule",
          explanation: "Work is measured in Joules (N·m).",
          tags: ["work", "energy"],
          category: "mine",
          isFavorite: true,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(qbCreate.status).toBe(201);
    const qbItem = (await qbCreate.json()).questionBankItem;
    expect(qbItem.isFavorite).toBe(true);
    expect(qbItem.difficulty).toBe("Easy");
    expect(qbItem.singleCorrect).toBe(true);
    expect(qbItem.correctOptionIndices).toEqual([0]);
    expect(qbItem.explanation).toBe("Work is measured in Joules (N·m).");

    const qbArchive = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "BULK_QUESTION_BANK_ACTION",
          questionIds: [qbItem.id],
          operation: "ARCHIVE",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(qbArchive.status).toBe(200);
    expect((await qbArchive.json()).affected).toBe(1);

    const qbUnfav = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "BULK_QUESTION_BANK_ACTION",
          questionIds: [qbItem.id],
          operation: "UNFAVORITE",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(qbUnfav.status).toBe(200);
    expect((await qbUnfav.json()).affected).toBe(1);

    const crossTenantQbDelete = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otherTenant.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_QUESTION_BANK_ITEM",
          questionId: qbItem.id,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect([400, 403, 404]).toContain(crossTenantQbDelete.status);

    const qbDeleteOk = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_QUESTION_BANK_ITEM",
          questionId: qbItem.id,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(qbDeleteOk.status).toBe(200);

    // 4. Owner cleanup
    const delMockOk = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({ action: "DELETE_MOCK_EXAM", mockExamId }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(delMockOk.status).toBe(200);

    const delQpOk = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({ action: "DELETE_QUESTION_PAPER", questionPaperId: qpId }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(delQpOk.status).toBe(200);

    // 5. Teacher Exam Schedule CRUD -> Main SaaS + Student Portal sync + conflict & tenant isolation
    const schedPubRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_EXAM_SCHEDULE",
          examName: "Half Yearly Examination",
          examType: "Written",
          academicYear: "2026 – 2027",
          className: "Class V",
          sectionName: "A",
          instructions: "Carry ID card and arrive 15 mins early.",
          targetStatus: "PUBLISHED",
          papers: [
            {
              subjectName: "Physics",
              examDate: "2027-01-12",
              startTime: "10:00",
              endTime: "12:30",
              roomName: "Exam Hall – A",
              maxMarks: 100,
              passingMarks: 35,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(schedPubRes.status).toBe(201);
    const schedPubBody = await schedPubRes.json();
    const schedExamId = String(schedPubBody.examId);
    const pubPaperId = String(schedPubBody.paperIds[0]);

    // Time overlap conflict in same class/section must fail cleanly
    const schedConflictRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_EXAM_SCHEDULE",
          examName: "Unit Test – II",
          examType: "Unit Test",
          academicYear: "2026 – 2027",
          className: "Class V",
          sectionName: "A",
          targetStatus: "DRAFT",
          papers: [
            {
              subjectName: "Physics",
              examDate: "2027-01-12",
              startTime: "11:00",
              endTime: "12:00",
              roomName: "Exam Hall – B",
              maxMarks: 50,
              passingMarks: 18,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(schedConflictRes.status).toBe(400);

    // Draft paper under an exam for an assigned subject remains hidden from Student portal
    const schedDraftRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_EXAM_SCHEDULE",
          examName: "Unit Test – II",
          examType: "Unit Test",
          academicYear: "2026 – 2027",
          className: "Class V",
          sectionName: "A",
          targetStatus: "DRAFT",
          papers: [
            {
              subjectName: "Physics",
              examDate: "2027-01-18",
              startTime: "10:00",
              endTime: "12:00",
              roomName: "Exam Hall – B",
              maxMarks: 100,
              passingMarks: 35,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(schedDraftRes.status).toBe(201);
    const draftBody = await schedDraftRes.json();
    const draftExamId = String(draftBody.examId);
    const draftPaperId = String(draftBody.paperIds[0]);

    // Student portal (linked Class V - A student) sees the published paper (and NOT the draft paper),
    // and main SaaS Examinations workspace sees the created exam & papers
    const linkedStuUser = await platformRepository.createSchoolUser(tenant.school.id, {
      name: "Vivaan Kulkarni",
      email: `vivaan-${suffix}@scholonix.example`,
      phone: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
      password: tenant.password,
      role: "STUDENT",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    });
    const fullLinkedStu = await authRepository.findUserById(linkedStuUser.id);
    const linkedStuSess = await sessionService.createSession({
      ...fullLinkedStu!,
      school: tenant.school,
    });
    const linkedStuCookie = `${getSessionCookieName()}=${linkedStuSess.token}`;

    const studentPortalAfterPub = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        headers: { cookie: linkedStuCookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(studentPortalAfterPub.status).toBe(200);
    const studentPortalPayload = (await studentPortalAfterPub.json()).data;
    expect(studentPortalPayload.linked).toBe(true);
    const studentSchedules = studentPortalPayload.publishedExamSchedules ?? [];
    expect(
      studentSchedules.some(
        (s: { id: string; roomName?: string | null; status?: string }) =>
          s.id === pubPaperId && s.roomName === "Exam Hall – A" && s.status === "Published",
      ),
    ).toBe(true);
    expect(studentSchedules.some((s: { id: string }) => s.id === draftPaperId)).toBe(false);

    // Main SaaS Examinations module sees the synced exam & timetable paper
    const mainExamsRes = await examsGet(
      new NextRequest("http://localhost:3000/api/school/exams", {
        headers: { cookie: tenant.adminCookie },
      }),
    );
    expect(mainExamsRes.status).toBe(200);
    const mainExamsData = (await mainExamsRes.json()).workspace;
    expect(mainExamsData.papers.some((p: { id: string }) => p.id === pubPaperId)).toBe(true);

    // Cleanup draft paper too
    const draftDelOk = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_EXAM_SCHEDULE",
          examId: draftExamId,
          paperId: draftPaperId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(draftDelOk.status).toBe(200);

    // Cross-tenant teacher cannot delete this exam schedule
    const crossTenantSchedDel = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otherTenant.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_EXAM_SCHEDULE",
          examId: schedExamId,
          paperId: pubPaperId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect([400, 403, 404]).toContain(crossTenantSchedDel.status);

    // Owning teacher deletes schedule
    const schedDelOk = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_EXAM_SCHEDULE",
          examId: schedExamId,
          paperId: pubPaperId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(schedDelOk.status).toBe(200);

    // 13. Conduct Exam Wizard (SAVE_MOCK_EXAM with academicSession, venue & addToExamSchedule sync)
    const conductPubRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM",
          title: "Unit Test – Algebra Conduct",
          examType: "Unit Test",
          academicSession: "2026 – 2027",
          className: "Class V",
          sectionName: "A",
          subjectName: "Physics",
          scheduledDate: "2027-02-02",
          startTime: "10:00",
          endTime: "11:00",
          venue: "Exam Hall – C",
          durationMinutes: 60,
          examMode: "Offline",
          totalMarks: 50,
          passingMarks: 18,
          addToExamSchedule: true,
          instructions: "Calculators are strictly prohibited.",
          status: "PUBLISHED",
          questions: [
            {
              prompt: "Solve 2x + 5 = 15",
              questionType: "MCQ",
              marks: 5,
              options: ["3", "5", "7", "10"],
              correctAnswer: "5",
            },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(conductPubRes.status).toBe(201);
    const conductExam = (await conductPubRes.json()).mockExam;
    expect(conductExam.venue).toBe("Exam Hall – C");
    expect(conductExam.academicSession).toBe("2026 – 2027");
    expect(conductExam.questions.length).toBe(1);

    // Student portal sees the published Conduct Exam in publishedExamSchedules
    const stuConductRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        headers: { cookie: linkedStuCookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(stuConductRes.status).toBe(200);
    const stuConductScheds = (await stuConductRes.json()).data.publishedExamSchedules ?? [];
    expect(
      stuConductScheds.some(
        (s: { id: string; roomName?: string | null; examTitle?: string }) =>
          s.id === `mock-paper-${conductExam.id}` &&
          s.roomName === "Exam Hall – C" &&
          s.examTitle === "Unit Test – Algebra Conduct",
      ),
    ).toBe(true);

    // Deleting the mock exam also removes its synced schedule paper
    const delConductRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_MOCK_EXAM",
          mockExamId: conductExam.id,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(delConductRes.status).toBe(200);
  });
});
