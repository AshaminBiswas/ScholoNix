import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as academicsGet, POST as academicsPost } from "@/app/api/school/academics/route";
import { GET as attendanceGet, POST as attendancePost } from "@/app/api/school/attendance/route";
import {
  DELETE as calendarDelete,
  POST as calendarPost,
} from "@/app/api/school/attendance/calendar/route";
import { GET as calendarIcsGet } from "@/app/api/school/attendance/calendar/ics/route";
import { PUT as attendanceSettingsPut } from "@/app/api/school/attendance/settings/route";
import { GET as parentsGet, POST as parentsPost } from "@/app/api/school/parents/route";
import { GET as guardianGet, PATCH as guardianPatch } from "@/app/api/school/parents/[guardianId]/route";
import { POST as guardianPortalPost } from "@/app/api/school/parents/[guardianId]/portal-invite/route";
import {
  DELETE as guardianWardDelete,
  POST as guardianWardPost,
} from "@/app/api/school/parents/[guardianId]/wards/route";
import { POST as parentsCommPost } from "@/app/api/school/parents/communications/route";
import { GET as parentsExportGet } from "@/app/api/school/parents/export/route";
import { POST as parentsAutoLinkPost } from "@/app/api/school/parents/households/auto-link/route";
import { POST as parentsMergePost } from "@/app/api/school/parents/merge/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { GET as teachersGet, POST as teachersPost } from "@/app/api/school/teachers/route";
import { GET as teacherGet, PATCH as teacherPatch } from "@/app/api/school/teachers/[teacherId]/route";
import { POST as teacherAssignPost } from "@/app/api/school/teachers/[teacherId]/assignments/route";
import { POST as teacherPortalPost } from "@/app/api/school/teachers/[teacherId]/portal/route";
import { GET as teachersExportGet } from "@/app/api/school/teachers/export/route";
import { AuthorizationError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import {
  attendanceRepository,
  seedInMemoryAttendanceForTests,
} from "@/server/school/attendance-repository";
import { hashPassword } from "@/server/security/crypto";

async function seedOpsActor(
  tag: string,
  role: "PRINCIPAL" | "TEACHER" | "STAFF" | "STUDENT" = "PRINCIPAL",
) {
  const unique = `${tag}-${Date.now()}-${randomBytes(4).toString("hex")}`.toLowerCase();
  const passwordHash = await hashPassword(`Ops!${randomBytes(8).toString("hex")}4`);
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Ops Academy ${tag} ${unique}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `OP-${randomBytes(3).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
    },
    user: {
      name: `Ops Actor ${tag}`,
      email: `ops.${unique}@scholonix.example`,
      phone: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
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

describe("Parents, Academics, Teachers & Attendance API Suites", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("handles parents/guardians CRUD, ward link/unlink, household auto-link, merge, portal invite, comms & export", async () => {
    const tenantA = await seedOpsActor("par-a", "PRINCIPAL");
    const tenantB = await seedOpsActor("par-b", "PRINCIPAL");
    const slugA = tenantA.school.slug;
    const slugB = tenantB.school.slug;

    // Seed two synthetic students in School A
    const stu1Res = await studentsPost(
      makeReq(`/api/school/students?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentName: "Ward Alpha Synthetic",
          guardianName: "Primary Parent Synthetic",
          guardianPhone: "+919888000001",
          academicYear: "2025-2026",
          grade: "Class IV",
        },
      }),
    );
    const student1Id = (await stu1Res.json()).student.id as string;

    const stu2Res = await studentsPost(
      makeReq(`/api/school/students?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentName: "Ward Beta Synthetic",
          guardianName: "Secondary Parent Synthetic",
          guardianPhone: "+919888000002",
          academicYear: "2025-2026",
          grade: "Class II",
        },
      }),
    );
    const student2Id = (await stu2Res.json()).student.id as string;

    // Create guardian A (formula name check for CSV sanitization) and duplicate-candidate guardian B
    const g1Res = await parentsPost(
      makeReq(`/api/school/parents?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          fullName: "=SUM(1+1) Guardian One",
          phone: "+919888110001",
          email: "g1@scholonix.example",
          wards: [{ studentId: student1Id, relation: "Father", isPrimary: true, isFeePayer: true }],
        },
      }),
    );
    expect(g1Res.status).toBe(201);
    const g1Id = (await g1Res.json()).guardian.id as string;

    const g2Res = await parentsPost(
      makeReq(`/api/school/parents?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          fullName: "Guardian Two Shared",
          phone: "+919888110001",
          allowSharedPhone: true,
          wards: [{ studentId: student2Id, relation: "Mother", isPrimary: false }],
        },
      }),
    );
    expect(g2Res.status).toBe(201);
    const g2Id = (await g2Res.json()).guardian.id as string;

    // List full + directory mode + detail + update
    const listRes = await parentsGet(makeReq(`/api/school/parents?schoolSlug=${slugA}`, tenantA.cookieHeader));
    expect(listRes.status).toBe(200);
    expect((await listRes.json()).total).toBeGreaterThanOrEqual(2);

    const dirRes = await parentsGet(
      makeReq(`/api/school/parents?schoolSlug=${slugA}&mode=directory`, tenantA.cookieHeader),
    );
    expect(dirRes.status).toBe(200);

    const detailRes = await guardianGet(
      makeReq(`/api/school/parents/${g1Id}?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ guardianId: g1Id }) },
    );
    expect(detailRes.status).toBe(200);

    const patchRes = await guardianPatch(
      makeReq(`/api/school/parents/${g1Id}?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "PATCH",
        body: { occupation: "Engineer" },
      }),
      { params: Promise.resolve({ guardianId: g1Id }) },
    );
    expect(patchRes.status).toBe(200);

    // Cross-tenant GET & PATCH denied
    const crossDetail = await guardianGet(
      makeReq(`/api/school/parents/${g1Id}?schoolSlug=${slugB}`, tenantB.cookieHeader),
      { params: Promise.resolve({ guardianId: g1Id }) },
    );
    expect([403, 404]).toContain(crossDetail.status);

    // Link & unlink ward on guardian
    const linkRes = await guardianWardPost(
      makeReq(`/api/school/parents/${g1Id}/wards?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { studentId: student2Id, relation: "Father", isEmergencyContact: true },
      }),
      { params: Promise.resolve({ guardianId: g1Id }) },
    );
    expect(linkRes.status).toBe(200);

    const unlinkRes = await guardianWardDelete(
      makeReq(`/api/school/parents/${g1Id}/wards?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "DELETE",
        body: { studentId: student2Id },
      }),
      { params: Promise.resolve({ guardianId: g1Id }) },
    );
    expect(unlinkRes.status).toBe(200);

    // Auto-link households + merge guardians
    const autoLinkRes = await parentsAutoLinkPost(
      makeReq(`/api/school/parents/households/auto-link?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { mode: "APPLY" },
      }),
    );
    expect(autoLinkRes.status).toBe(200);

    const mergeRes = await parentsMergePost(
      makeReq(`/api/school/parents/merge?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { targetGuardianId: g1Id, sourceGuardianIds: [g2Id] },
      }),
    );
    expect(mergeRes.status).toBe(200);

    // Portal invite + communications + CSV export escaping
    const inviteRes = await guardianPortalPost(
      makeReq(`/api/school/parents/${g1Id}/portal-invite?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { action: "INVITE" },
      }),
      { params: Promise.resolve({ guardianId: g1Id }) },
    );
    expect(inviteRes.status).toBe(200);

    const commRes = await parentsCommPost(
      makeReq(`/api/school/parents/communications?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          guardianIds: [g1Id],
          channel: "APP",
          subject: "PTM Schedule",
          body: "PTM scheduled for Saturday at 10 AM.",
        },
      }),
    );
    expect(commRes.status).toBe(201);

    const exportRes = await parentsExportGet(
      makeReq(`/api/school/parents/export?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-type")).toContain("text/csv");
    expect(await exportRes.text()).toContain("'=SUM(1+1) Guardian One");
  });

  it("runs academics session/class/section/subject lifecycle and teachers CRUD/allocations/portal/export", async () => {
    const tenantA = await seedOpsActor("aca-a", "PRINCIPAL");
    const tenantB = await seedOpsActor("aca-b", "PRINCIPAL");
    const teacherRole = await seedOpsActor("aca-t", "TEACHER");
    const slugA = tenantA.school.slug;
    const slugB = tenantB.school.slug;

    // 1. Academics CRUD: session -> class -> section -> subject -> assign
    const acadGet1 = await academicsGet(
      makeReq(`/api/school/academics?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(acadGet1.status).toBe(200);

    const createSessionRes = await academicsPost(
      makeReq(`/api/school/academics?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          action: "CREATE_SESSION",
          name: "2027-2028",
          startDate: "2027-04-01",
          endDate: "2028-03-31",
          isCurrent: true,
        },
      }),
    );
    expect(createSessionRes.status).toBe(200);

    const createClassRes = await academicsPost(
      makeReq(`/api/school/academics?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          action: "CREATE_CLASS",
          academicYear: "2027-2028",
          name: "Class X",
          code: "CLS-10",
          defaultSections: ["A"],
        },
      }),
    );
    expect(createClassRes.status).toBe(200);
    const acadSnap = (await createClassRes.json()).snapshot;
    const cls = acadSnap.classes.find((c: { name: string }) => c.name === "Class X");
    expect(cls).toBeTruthy();

    const createSubjectRes = await academicsPost(
      makeReq(`/api/school/academics?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          action: "CREATE_SUBJECT",
          code: "PHY-10",
          name: "Physics",
          category: "CORE",
          academicYear: "2027-2028",
          classIds: [cls.id],
        },
      }),
    );
    expect(createSubjectRes.status).toBe(200);

    // RBAC: TEACHER cannot mutate academics
    const tchAcadMut = await academicsPost(
      makeReq(`/api/school/academics?schoolSlug=${teacherRole.school.slug}`, teacherRole.cookieHeader, {
        method: "POST",
        body: {
          action: "CREATE_CLASS",
          academicYear: "2027-2028",
          name: "Unauthorized Class",
        },
      }),
    );
    expect(tchAcadMut.status).toBe(403);

    // 2. Teachers CRUD + allocations + portal + export + cross-tenant block
    const tCreateRes = await teachersPost(
      makeReq(`/api/school/teachers?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          fullName: "+Formula Teacher Synthetic",
          phone: "+919777000001",
          department: "Science",
          subjects: ["Physics"],
        },
      }),
    );
    expect(tCreateRes.status).toBe(201);
    const teacherId = (await tCreateRes.json()).teacher.id as string;

    const tListRes = await teachersGet(
      makeReq(`/api/school/teachers?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(tListRes.status).toBe(200);
    expect((await tListRes.json()).total).toBeGreaterThanOrEqual(1);

    const tGetRes = await teacherGet(
      makeReq(`/api/school/teachers/${teacherId}?schoolSlug=${slugA}`, tenantA.cookieHeader),
      { params: Promise.resolve({ teacherId }) },
    );
    expect(tGetRes.status).toBe(200);

    const tPatchRes = await teacherPatch(
      makeReq(`/api/school/teachers/${teacherId}?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "PATCH",
        body: { designation: "Senior PGT Physics" },
      }),
      { params: Promise.resolve({ teacherId }) },
    );
    expect(tPatchRes.status).toBe(200);

    const tAssignRes = await teacherAssignPost(
      makeReq(`/api/school/teachers/${teacherId}/assignments?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          allocations: [
            { className: "Class X", sectionName: "A", subjectName: "Physics", isClassTeacher: true },
          ],
        },
      }),
      { params: Promise.resolve({ teacherId }) },
    );
    expect(tAssignRes.status).toBe(200);

    const tPortalRes = await teacherPortalPost(
      makeReq(`/api/school/teachers/${teacherId}/portal?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: { action: "INVITE" },
      }),
      { params: Promise.resolve({ teacherId }) },
    );
    expect(tPortalRes.status).toBe(200);

    const tExportRes = await teachersExportGet(
      makeReq(`/api/school/teachers/export?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(tExportRes.status).toBe(200);
    expect(await tExportRes.text()).toContain("'+Formula Teacher Synthetic");

    // Cross-tenant B denied
    const crossTGet = await teacherGet(
      makeReq(`/api/school/teachers/${teacherId}?schoolSlug=${slugB}`, tenantB.cookieHeader),
      { params: Promise.resolve({ teacherId }) },
    );
    expect([403, 404]).toContain(crossTGet.status);

    // RBAC: TEACHER cannot create teacher or export teacher directory
    const tchWriteBlocked = await teachersPost(
      makeReq(`/api/school/teachers?schoolSlug=${teacherRole.school.slug}`, teacherRole.cookieHeader, {
        method: "POST",
        body: { fullName: "Blocked", phone: "+919777000099" },
      }),
    );
    expect(tchWriteBlocked.status).toBe(403);

    const tchExportBlocked = await teachersExportGet(
      makeReq(`/api/school/teachers/export?schoolSlug=${teacherRole.school.slug}`, teacherRole.cookieHeader),
    );
    expect(tchExportBlocked.status).toBe(403);
  });

  it("handles attendance settings, calendar CRUD, session marking, ICS feed security, and RBAC", async () => {
    const tenantA = await seedOpsActor("att-a", "PRINCIPAL");
    const tenantB = await seedOpsActor("att-b", "PRINCIPAL");
    const teacher = await seedOpsActor("att-t", "TEACHER");
    const studentRole = await seedOpsActor("att-s", "STUDENT");
    const slugA = tenantA.school.slug;

    // Seed synthetic student in School A
    const stRes = await studentsPost(
      makeReq(`/api/school/students?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          studentName: "Attendance Learner Synthetic",
          guardianName: "Guardian Att",
          guardianPhone: "+919666000001",
          academicYear: "2025-2026",
          grade: "Class VI",
          section: "A",
        },
      }),
    );
    const studentId = (await stRes.json()).student.id as string;
    seedInMemoryAttendanceForTests(tenantA.school.id, {
      classes: [{ name: "Class VI", sections: ["A"], subjects: ["Science"] }],
      students: [
        {
          id: studentId,
          admissionNumber: "ADM-SYN-ATT-1",
          studentName: "Attendance Learner Synthetic",
          currentGrade: "Class VI",
          currentSection: "A",
          rollNumber: "01",
        },
      ],
    });

    // 1. Update attendance settings
    const setRes = await attendanceSettingsPut(
      makeReq(`/api/school/attendance/settings?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "PUT",
        body: {
          attendanceMode: "BOTH",
          schoolTimezone: "Asia/Kolkata",
          requireReasonOnEdit: true,
          rotateCalendarToken: true,
        },
      }),
    );
    expect(setRes.status).toBe(200);

    // TEACHER denied settings change (attendance:settings) & calendar write
    const tchSetBlocked = await attendanceSettingsPut(
      makeReq(`/api/school/attendance/settings?schoolSlug=${teacher.school.slug}`, teacher.cookieHeader, {
        method: "PUT",
        body: { attendanceMode: "DAILY_START" },
      }),
    );
    expect(tchSetBlocked.status).toBe(403);

    const tchCalBlocked = await calendarPost(
      makeReq(`/api/school/attendance/calendar?schoolSlug=${teacher.school.slug}`, teacher.cookieHeader, {
        method: "POST",
        body: { title: "Unauthorized Event", startDate: "2026-11-15", endDate: "2026-11-15" },
      }),
    );
    expect(tchCalBlocked.status).toBe(403);

    // STUDENT denied marking attendance (attendance:write)
    const stuMarkBlocked = await attendancePost(
      makeReq(
        `/api/school/attendance?schoolSlug=${studentRole.school.slug}`,
        studentRole.cookieHeader,
        {
          method: "POST",
          body: {
            attendanceDate: "2026-11-10",
            mode: "DAILY_START",
            className: "Class VI",
            sectionName: "A",
            entries: [{ studentId, status: "PRESENT" }],
          },
        },
      ),
    );
    expect(stuMarkBlocked.status).toBe(403);

    // 2. Calendar create & cross-tenant delete block & owner delete
    const calRes = await calendarPost(
      makeReq(`/api/school/attendance/calendar?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          title: "Annual Sports Day",
          eventType: "ACTIVITY",
          startDate: "2026-11-20",
          endDate: "2026-11-20",
        },
      }),
    );
    expect(calRes.status).toBe(201);
    const eventId = (await calRes.json()).event.id as string;

    const crossCalDel = await calendarDelete(
      makeReq(
        `/api/school/attendance/calendar?schoolSlug=${tenantB.school.slug}&id=${eventId}`,
        tenantB.cookieHeader,
        { method: "DELETE" },
      ),
    );
    expect([403, 404]).toContain(crossCalDel.status);

    // 3. Save attendance session & fetch workspace
    const attSaveRes = await attendancePost(
      makeReq(`/api/school/attendance?schoolSlug=${slugA}`, tenantA.cookieHeader, {
        method: "POST",
        body: {
          attendanceDate: "2026-11-10",
          mode: "DAILY_START",
          className: "Class VI",
          sectionName: "A",
          entries: [{ studentId, status: "PRESENT" }],
        },
      }),
    );
    expect(attSaveRes.status).toBe(201);

    const attGetRes = await attendanceGet(
      makeReq(
        `/api/school/attendance?schoolSlug=${slugA}&date=2026-11-10&className=Class%20VI`,
        tenantA.cookieHeader,
      ),
    );
    expect(attGetRes.status).toBe(200);

    // 4. ICS feed: authenticated download, slug mismatch rejection, and token-based feed
    const authIcsRes = await calendarIcsGet(
      makeReq(`/api/school/attendance/calendar/ics?schoolSlug=${slugA}`, tenantA.cookieHeader),
    );
    expect(authIcsRes.status).toBe(200);
    expect(authIcsRes.headers.get("content-type")).toContain("text/calendar");
    const icsText = await authIcsRes.text();
    expect(icsText).toContain("BEGIN:VCALENDAR");
    expect(icsText).toContain("Annual Sports Day");

    const mismatchIcs = await calendarIcsGet(
      makeReq(
        `/api/school/attendance/calendar/ics?schoolSlug=${tenantB.school.slug}`,
        tenantA.cookieHeader,
      ),
    );
    expect(mismatchIcs.status).toBe(403);

    vi.spyOn(attendanceRepository, "loadCalendarFeedBySlugToken").mockResolvedValueOnce({
      schoolName: tenantA.school.name,
      schoolSlug: slugA,
      timezone: "Asia/Kolkata",
      events: [],
      sessions: [],
    });
    const tokenIcsRes = await calendarIcsGet(
      makeReq(`/api/school/attendance/calendar/ics?schoolSlug=${slugA}&token=valid-ics-token`),
    );
    expect(tokenIcsRes.status).toBe(200);
    expect(await tokenIcsRes.text()).toContain("BEGIN:VCALENDAR");

    vi.spyOn(attendanceRepository, "loadCalendarFeedBySlugToken").mockRejectedValueOnce(
      new AuthorizationError("Invalid calendar feed token."),
    );
    const badTokenIcs = await calendarIcsGet(
      makeReq(`/api/school/attendance/calendar/ics?schoolSlug=${slugA}&token=wrong-token`),
    );
    expect(badTokenIcs.status).toBe(403);

    // Cleanup calendar event
    const delCalRes = await calendarDelete(
      makeReq(`/api/school/attendance/calendar?schoolSlug=${slugA}&id=${eventId}`, tenantA.cookieHeader, {
        method: "DELETE",
      }),
    );
    expect(delCalRes.status).toBe(200);
  });
});
