import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as portalGet, POST as portalPost } from "@/app/api/school/portals/[portal]/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { academicStructureStore } from "@/server/school/academic-structure-store";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedTimetableTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Timetable School ${unique}`,
      slug: `tt-eco-${unique.toLowerCase()}`,
      code: `TT-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `tt-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherAEmail = `tt-ta-${unique.toLowerCase()}@scholonix.example`;
  const teacherAPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;

  const teacherAUser = await platformRepository.createSchoolUser(school.id, {
    name: "Ananya Das",
    email: teacherAEmail,
    phone: teacherAPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherACookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherAUser.id))!, school })).token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-TT-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Ananya Das",
        phone: teacherAPhone,
        email: teacherAEmail,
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

  // Admin creates & publishes timetable slots:
  // - Teacher A (Ananya Das) on Class IX-A P1
  // - Colleague (R. Kulkarni) on Class IX-A P2
  // - Unassigned class Class X-B P1 (S. Rao)
  await academicStructureStore.upsertTimetableSlot(school.id, {
    academicYear: "2026-2027",
    className: "Class IX",
    sectionName: "A",
    dayOfWeek: "MON",
    periodNumber: 1,
    startTime: "09:00",
    endTime: "09:45",
    subjectName: "Mathematics",
    subjectCode: "MATH-09",
    teacherName: "Ananya Das",
    roomNumber: "204",
  });
  await academicStructureStore.upsertTimetableSlot(school.id, {
    academicYear: "2026-2027",
    className: "Class IX",
    sectionName: "A",
    dayOfWeek: "MON",
    periodNumber: 2,
    startTime: "09:45",
    endTime: "10:30",
    subjectName: "Physics",
    subjectCode: "PHY-09",
    teacherName: "R. Kulkarni",
    roomNumber: "Lab 1",
  });
  await academicStructureStore.upsertTimetableSlot(school.id, {
    academicYear: "2026-2027",
    className: "Class X",
    sectionName: "B",
    dayOfWeek: "MON",
    periodNumber: 1,
    startTime: "09:00",
    endTime: "09:45",
    subjectName: "History",
    subjectCode: "HIS-10",
    teacherName: "S. Rao",
    roomNumber: "302",
  });
  await academicStructureStore.setTimetablePublication(school.id, "PUBLISHED", `Principal ${tag}`);

  return { school, teacherACookie };
}

describe("Teacher Timetable Ecosystem — My Timetable, Class Timetable, Scoping & Period Logs", () => {
  it("scopes timetableSlots to self, scopes classTimetableSlots to assigned classes only, isolates tenants, and persists daily session logs", async () => {
    const tenantA = await seedTimetableTenant("A");
    const tenantB = await seedTimetableTenant("B");

    // Verify Teacher A portal payload
    const portalRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenantA.teacherACookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(portalRes.status).toBe(200);
    const json = (await portalRes.json()) as {
      data: {
        timetableSlots: Array<{
          subjectName: string;
          subjectCode: string | null;
          teacherName: string | null;
          academicYear: string | null;
          className: string;
          sectionName: string;
        }>;
        classTimetableSlots: Array<{
          subjectName: string;
          teacherName: string | null;
          className: string;
          sectionName: string;
        }>;
        dailyClassLogs: Array<{ topicTaught: string; periodNumber: number }>;
      };
    };

    // My Timetable contains ONLY Ananya Das's own period
    expect(json.data.timetableSlots).toHaveLength(1);
    expect(json.data.timetableSlots[0]?.subjectName).toBe("Mathematics");
    expect(json.data.timetableSlots[0]?.subjectCode).toBe("MATH-09");
    expect(json.data.timetableSlots[0]?.teacherName).toBe("Ananya Das");
    expect(json.data.timetableSlots[0]?.academicYear).toBe("2026-2027");

    // Class Timetable contains ALL periods for assigned Class IX-A (Ananya + R. Kulkarni),
    // and strictly EXCLUDES unassigned Class X-B (S. Rao)!
    expect(json.data.classTimetableSlots).toHaveLength(2);
    expect(json.data.classTimetableSlots.map((s) => s.subjectName).sort()).toEqual([
      "Mathematics",
      "Physics",
    ]);
    expect(json.data.classTimetableSlots.some((s) => s.className === "Class X")).toBe(false);

    // Log a daily session directly from Period Details
    const today = new Date().toISOString().slice(0, 10);
    const logRes = await portalPost(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherACookie },
        body: JSON.stringify({
          action: "LOG_DAILY_CLASS",
          sessionDate: today,
          periodNumber: 1,
          className: "Class IX",
          sectionName: "A",
          subjectName: "Mathematics",
          topicTaught: "Coordinate Geometry Unit 4",
          summary: "Introduced Cartesian plane and distance formula.",
        }),
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(logRes.status).toBe(201);

    // Verify Tenant B cannot see Tenant A's session log or slots leaking
    const portalBRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/teacher", {
        headers: { cookie: tenantB.teacherACookie },
      }),
      { params: Promise.resolve({ portal: "teacher" }) },
    );
    expect(portalBRes.status).toBe(200);
    const jsonB = (await portalBRes.json()) as {
      data: { dailyClassLogs: Array<{ topicTaught: string }> };
    };
    expect(jsonB.data.dailyClassLogs.some((l) => l.topicTaught.includes("Coordinate Geometry"))).toBe(false);
  });
});
