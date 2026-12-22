import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as portalGet, POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedSyllabusTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `SYL School ${unique}`,
      slug: `syl-eco-${unique.toLowerCase()}`,
      code: `SYL-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Principal ${tag}`,
      email: `syl-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `syl-t-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Priya Nair",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-SYL-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Priya Nair",
        phone: teacherPhone,
        email: teacherEmail,
        department: "Mathematics",
        designation: "Math Teacher",
        subjects: ["Mathematics"],
        allocations: [
          {
            className: "Class IX",
            sectionName: "A",
            subjectName: "Mathematics",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  return { school, adminCookie, teacherCookie };
}

describe("Teacher Syllabus Lifecycle, Progress Updates, Schedule Planning, Class Scope & Tenant Isolation", () => {
  it("saves a syllabus unit, blocks unassigned class, cycles topic status, updates dates, enforces tenant isolation, and deletes cleanly", async () => {
    const tenantA = await seedSyllabusTenant("A");
    const tenantB = await seedSyllabusTenant("B");

    // 1. Save syllabus unit for assigned Class IX-A
    const createRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SYLLABUS_UNIT",
          academicYear: "2026-2027",
          className: "Class IX",
          sectionName: "A",
          subjectName: "Mathematics",
          subjectCode: "MATH-09",
          unitTitle: "Number Systems",
          targetDate: "2027-02-15",
          topics: [
            { title: "Irrational Numbers", periods: 3, status: "PENDING" },
            { title: "Real Numbers on Number Line", periods: 2, status: "PENDING" },
          ],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      unit: {
        id: string;
        targetDate: string | null;
        topics: Array<{ id: string; title: string; status: string }>;
      };
    };
    const unitId = created.unit.id;
    const firstTopicId = created.unit.topics[0]!.id;
    expect(created.unit.topics.length).toBe(2);
    expect(created.unit.topics[0]!.status).toBe("PENDING");

    // 2. Block unassigned class (Class XII-C -> 403)
    const unassignedRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "SAVE_SYLLABUS_UNIT",
          className: "Class XII",
          sectionName: "C",
          subjectName: "Physics",
          unitTitle: "Electrostatics",
          topics: [{ title: "Coulomb's Law", periods: 2, status: "PENDING" }],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(unassignedRes.status).toBe(403);

    // 3. Update topic status to IN_PROGRESS then COMPLETED
    const inProgressRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_SYLLABUS_TOPIC_STATUS",
          unitId,
          topicId: firstTopicId,
          status: "IN_PROGRESS",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(inProgressRes.status).toBe(200);
    const inProgressJson = (await inProgressRes.json()) as {
      unit: { topics: Array<{ id: string; status: string }> };
    };
    expect(inProgressJson.unit.topics.find((t) => t.id === firstTopicId)?.status).toBe("IN_PROGRESS");

    const completedRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_SYLLABUS_TOPIC_STATUS",
          unitId,
          topicId: firstTopicId,
          status: "COMPLETED",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(completedRes.status).toBe(200);
    const completedJson = (await completedRes.json()) as {
      unit: { topics: Array<{ id: string; status: string }> };
    };
    expect(completedJson.unit.topics.find((t) => t.id === firstTopicId)?.status).toBe("COMPLETED");

    // 4. Update syllabus unit target dates
    const datesRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_SYLLABUS_UNIT_DATES",
          updates: [{ unitId, targetDate: "2027-02-28" }],
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(datesRes.status).toBe(200);

    // 5. Verify Tenant A portal GET returns updated unit, and Tenant B does NOT see it
    const portalARes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenantA.teacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(portalARes.status).toBe(200);
    const portalAJson = (await portalARes.json()) as {
      data: {
        syllabusUnits: Array<{
          id: string;
          targetDate: string | null;
          topics: Array<{ id: string; status: string }>;
        }>;
      };
    };
    const foundA = portalAJson.data.syllabusUnits.find((u) => u.id === unitId);
    expect(foundA).toBeDefined();
    expect(foundA?.targetDate).toBe("2027-02-28");
    expect(foundA?.topics.find((t) => t.id === firstTopicId)?.status).toBe("COMPLETED");

    const portalBRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenantB.teacherCookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(portalBRes.status).toBe(200);
    const portalBJson = (await portalBRes.json()) as {
      data: { syllabusUnits: Array<{ id: string }> };
    };
    expect(portalBJson.data.syllabusUnits.some((u) => u.id === unitId)).toBe(false);

    // 6. Cross-tenant delete blocked (404)
    const crossDelRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_SYLLABUS_UNIT",
          unitId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(crossDelRes.status).toBe(404);

    // 7. Owner deletes cleanly (200)
    const delRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "DELETE_SYLLABUS_UNIT",
          unitId,
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(delRes.status).toBe(200);
  });
});
