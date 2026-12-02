import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as leaderboardGet, POST as leaderboardPost } from "@/app/api/school/leaderboard/route";
import { GET as portalGet } from "@/app/api/school/portals/[portal]/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedLeaderboardTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Merit Academy ${unique}`,
      slug: `merit-aca-${unique.toLowerCase()}`,
      code: `MA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Ahmedabad",
      state: "Gujarat",
      pinCode: "380001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Principal ${tag}`,
      email: `lb-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `lb-teacher-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9193${Math.floor(10000000 + Math.random() * 89999999)}`;
  const aaravEmail = `lb-aarav-${unique.toLowerCase()}@scholonix.example`;

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Mrs. Priya Desai",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const aaravUser = await platformRepository.createSchoolUser(school.id, {
    name: "Aarav Sharma",
    email: aaravEmail,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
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

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Mrs. Priya Desai",
        phone: teacherPhone,
        email: teacherEmail,
        department: "Science",
        designation: "Class V Mentor",
        subjects: ["Science"],
        allocations: [
          {
            className: "Class V",
            sectionName: "A",
            subjectName: "Science",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  async function enrollStudent(studentName: string, email: string, grade: string) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName,
          email,
          grade,
          section: "A",
          academicYear: "2026 – 2027",
          guardianName: "Private Guardian Name",
          guardianPhone: "+919500066666",
        }),
      }),
    );
    expect(res.status).toBe(201);
    return String((await res.json()).student.id);
  }

  const aaravId = await enrollStudent("Aarav Sharma", aaravEmail, "Class V");
  const riyaId = await enrollStudent("Riya Gupta", `riya-${unique.toLowerCase()}@scholonix.example`, "Class V");
  const kabirId = await enrollStudent("Kabir Verma", `kabir-${unique.toLowerCase()}@scholonix.example`, "Class VI");

  return { school, adminCookie, teacherCookie, aaravCookie, aaravId, riyaId, kabirId };
}

describe("Starter Plan 12: Leaderboard & Student Recognition API, RBAC, Display Privacy & Visibility Periods", () => {
  it("enforces authentication, write/settings RBAC, class assignment checks, and tenant isolation", async () => {
    const unauth = await leaderboardGet(
      new NextRequest("http://localhost:3000/api/school/leaderboard"),
    );
    expect(unauth.status).toBe(401);

    const tenantA = await seedLeaderboardTenant("secA");
    const tenantB = await seedLeaderboardTenant("secB");

    // 1. Student cannot award points or moderate profiles (403)
    const stuAward = await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.aaravCookie },
        body: JSON.stringify({
          action: "AWARD_RECOGNITION",
          studentId: tenantA.aaravId,
          title: "Self Award",
          badgeCode: "ACADEMIC_STAR",
          points: 100,
        }),
      }),
    );
    expect(stuAward.status).toBe(403);

    // 2. Teacher cannot change school visibility settings (403)
    const teacherSettings = await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "UPDATE_SETTINGS",
          enabled: false,
          visibilityMode: "ADMIN_ONLY",
          allowParentVisibility: false,
          periodType: "TERM",
          activePeriodLabel: "Hacked",
          periodStartDate: "2026-01-01",
          maxDisplayCount: 10,
        }),
      }),
    );
    expect(teacherSettings.status).toBe(403);

    // 3. Teacher assigned to Class V cannot award points to unassigned Class VI student (403)
    const teacherWrongClass = await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacherCookie },
        body: JSON.stringify({
          action: "AWARD_RECOGNITION",
          studentId: tenantA.kabirId,
          title: "Wrong Class Award",
          badgeCode: "ACADEMIC_STAR",
          points: 50,
        }),
      }),
    );
    expect(teacherWrongClass.status).toBe(403);

    // 4. Tenant B admin cannot award points to Tenant A student (404)
    const crossTenantAward = await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantB.adminCookie },
        body: JSON.stringify({
          action: "AWARD_RECOGNITION",
          studentId: tenantA.aaravId,
          title: "Cross Tenant Award",
          badgeCode: "ACADEMIC_STAR",
          points: 50,
        }),
      }),
    );
    expect(crossTenantAward.status).toBe(404);
  });

  it("supports school-wide & class-wise rankings, badges, approved display names/avatars without PII leaks, configurable visibility, and periods", async () => {
    const tenant = await seedLeaderboardTenant("flow");

    // 1. Teacher awards Class V students; Admin awards Class VI student
    const award1 = await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "AWARD_RECOGNITION",
          studentId: tenant.aaravId,
          title: "STEM Model Winner",
          badgeCode: "STEAM_INNOVATOR",
          points: 50,
        }),
      }),
    );
    expect(award1.status).toBe(201);

    const award2 = await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacherCookie },
        body: JSON.stringify({
          action: "AWARD_RECOGNITION",
          studentId: tenant.riyaId,
          title: "100% Monthly Attendance",
          badgeCode: "PERFECT_ATTENDANCE",
          points: 30,
        }),
      }),
    );
    expect(award2.status).toBe(201);

    const award3 = await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "AWARD_RECOGNITION",
          studentId: tenant.kabirId,
          title: "Math Olympiad Gold",
          badgeCode: "ACADEMIC_STAR",
          points: 80,
        }),
      }),
    );
    expect(award3.status).toBe(201);

    // 2. Admin approves published display name + ROCKET avatar for Aarav (Riya stays safe default "Riya G.")
    const profRes = await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_PUBLIC_PROFILE",
          studentId: tenant.aaravId,
          publishedDisplayName: "Captain Aarav",
          displayApproved: true,
          avatarPreset: "ROCKET",
          avatarApproved: true,
        }),
      }),
    );
    expect(profRes.status).toBe(200);

    // 3. Authenticated Student loads school-wide & class-wise leaderboard and Student Portal summary
    const stuGet = await leaderboardGet(
      new NextRequest("http://localhost:3000/api/school/leaderboard?className=Class%20V", {
        headers: { cookie: tenant.aaravCookie },
      }),
    );
    expect(stuGet.status).toBe(200);
    const stuWs = (await stuGet.json()).workspace;

    // School-wide ranking: #1 Kabir V. (80), #2 Captain Aarav (50), #3 Riya G. (30)
    expect(stuWs.schoolLeaderboard).toHaveLength(3);
    expect(stuWs.schoolLeaderboard[0].displayName).toBe("Kabir V.");
    expect(stuWs.schoolLeaderboard[0].rank).toBe(1);
    expect(stuWs.schoolLeaderboard[1].displayName).toBe("Captain Aarav");
    expect(stuWs.schoolLeaderboard[1].avatarPreset).toBe("ROCKET");
    expect(stuWs.schoolLeaderboard[1].rank).toBe(2);
    expect(stuWs.schoolLeaderboard[2].displayName).toBe("Riya G.");

    // Class-wise ranking for Class V: #1 Captain Aarav, #2 Riya G.
    expect(stuWs.classLeaderboard).toHaveLength(2);
    expect(stuWs.classLeaderboard[0].displayName).toBe("Captain Aarav");
    expect(stuWs.classLeaderboard[0].rank).toBe(1);

    // Zero PII leaks in student payload
    const serialized = JSON.stringify(stuWs);
    expect(serialized).not.toContain("Private Guardian Name");
    expect(serialized).not.toContain("+919500066666");
    expect(stuWs.rosterOptions).toBeUndefined();

    // Verify Student Portal includes leaderboardSummary
    const stuPortal = await (
      await portalGet(
        new NextRequest("http://localhost:3000/api/school/portals/student", {
          headers: { cookie: tenant.aaravCookie },
        }),
        { params: Promise.resolve({ portal: "student" }) },
      )
    ).json();
    expect(stuPortal.data.leaderboardSummary.schoolRank).toBe(2);
    expect(stuPortal.data.leaderboardSummary.classRank).toBe(1);
    expect(stuPortal.data.leaderboardSummary.totalPoints).toBe(50);

    // 4. Configure CLASS_ONLY visibility -> Student hides school-wide & locks class to Class V
    await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_SETTINGS",
          enabled: true,
          visibilityMode: "CLASS_ONLY",
          allowParentVisibility: true,
          periodType: "MONTHLY",
          activePeriodLabel: "December 2026",
          periodStartDate: "2026-01-01",
          maxDisplayCount: 25,
        }),
      }),
    );

    const classOnlyWs = (
      await (
        await leaderboardGet(
          new NextRequest("http://localhost:3000/api/school/leaderboard?className=Class%20VI", {
            headers: { cookie: tenant.aaravCookie },
          }),
        )
      ).json()
    ).workspace;
    expect(classOnlyWs.schoolLeaderboard).toHaveLength(0);
    expect(classOnlyWs.selectedClassName).toBe("Class V");
    expect(classOnlyWs.classLeaderboard).toHaveLength(2);

    // 5. Configure ADMIN_ONLY -> Student gets hidden policy response with 0 rows
    await leaderboardPost(
      new NextRequest("http://localhost:3000/api/school/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_SETTINGS",
          enabled: true,
          visibilityMode: "ADMIN_ONLY",
          allowParentVisibility: false,
          periodType: "TERM",
          activePeriodLabel: "Term 2",
          periodStartDate: "2099-01-01",
          maxDisplayCount: 25,
        }),
      }),
    );

    const hiddenWs = (
      await (
        await leaderboardGet(
          new NextRequest("http://localhost:3000/api/school/leaderboard", {
            headers: { cookie: tenant.aaravCookie },
          }),
        )
      ).json()
    ).workspace;
    expect(hiddenWs.isHiddenByPolicy).toBe(true);
    expect(hiddenWs.schoolLeaderboard).toHaveLength(0);
    expect(hiddenWs.classLeaderboard).toHaveLength(0);
  });
});
