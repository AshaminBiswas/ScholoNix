import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  DELETE as HUB_DELETE,
  GET as HUB_GET,
  POST as HUB_POST,
} from "@/app/api/school/reports-hub/route";
import { GET as HUB_EXPORT_GET } from "@/app/api/school/reports-hub/export/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { studentRepository } from "@/server/school/student-repository";

function makeReq(
  url: string,
  options: { method?: string; cookie?: string; body?: unknown } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

async function seedHubTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Hub School ${unique}`,
      slug: `hub-${unique.toLowerCase()}`,
      code: `HB-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `hb-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Teacher ${tag}`,
    email: `hb-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const stuUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `hb-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const studentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(stuUser.id))!, school })).token}`;

  await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Student ${tag}`,
      admissionNumber: `ADM-HB-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class 10",
      section: "A",
      academicYear: "2026-2027",
      gender: "Female",
      dateOfBirth: "2011-06-15",
      email: stuUser.email,
      phone: stuUser.phone,
      guardianName: `Parent ${tag}`,
      guardianPhone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `hb-p-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "MOTHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "01",
    },
  );

  return { school, teacherCookie, studentCookie };
}

describe("Reports Hub API — Multi-section Exports, Download Tracking, RBAC & Isolation", () => {
  it("generates PDF/CSV reports on ImageKit/R2 adapter, tracks downloads, restricts students & isolates tenants", async () => {
    const tA = await seedHubTenant("A");
    const tB = await seedHubTenant("B");

    // 1. Unauth -> 401
    const unauth = await HUB_GET(makeReq("http://localhost:3000/api/school/reports-hub"));
    expect(unauth.status).toBe(401);

    // 2. Student cannot generate report -> 403
    const stuGen = await HUB_POST(
      makeReq("http://localhost:3000/api/school/reports-hub", {
        method: "POST",
        cookie: tA.studentCookie,
        body: { action: "GENERATE_REPORT", category: "CUSTOM", format: "PDF", title: "Blocked" },
      }),
    );
    expect(stuGen.status).toBe(403);

    // 3. Teacher generates 3 reports across Academic, Attendance, Other
    const r1 = await HUB_POST(
      makeReq("http://localhost:3000/api/school/reports-hub", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "GENERATE_REPORT",
          category: "CUSTOM",
          format: "PDF",
          title: "Class 10-A Term Summary",
          className: "Class 10",
          sectionName: "A",
        },
      }),
    );
    expect(r1.status).toBe(201);
    const a1 = ((await r1.json()) as { artifact: { id: string; storageKey: string } }).artifact;
    expect(a1.storageKey.startsWith(`${tA.school.id}/reports-hub/`)).toBe(true);

    const r2 = await HUB_POST(
      makeReq("http://localhost:3000/api/school/reports-hub", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "GENERATE_REPORT",
          category: "ATTENDANCE_LOW",
          format: "CSV",
          className: "Class 10",
          sectionName: "A",
        },
      }),
    );
    expect(r2.status).toBe(201);

    const r3 = await HUB_POST(
      makeReq("http://localhost:3000/api/school/reports-hub", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "GENERATE_REPORT",
          category: "SYLLABUS",
          format: "PDF",
          className: "Class 10",
          sectionName: "A",
        },
      }),
    );
    expect(r3.status).toBe(201);

    // 4. Download increments downloadCount
    const dl = await HUB_EXPORT_GET(
      makeReq(
        `http://localhost:3000/api/school/reports-hub/export?artifactId=${encodeURIComponent(a1.id)}`,
        { cookie: tA.teacherCookie },
      ),
    );
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-type")).toContain("application/pdf");

    // 5. Verify live workspace counts & sections
    const wsRes = await HUB_GET(
      makeReq("http://localhost:3000/api/school/reports-hub?className=Class+10&sectionName=A", {
        cookie: tA.teacherCookie,
      }),
    );
    const ws = (await wsRes.json()) as {
      stats: { totalStudents: number; generatedCount: number; downloadsCount: number; completionPct: number };
      academicReports: unknown[];
      attendanceReports: unknown[];
      otherReports: unknown[];
    };
    expect(ws.stats.totalStudents).toBe(1);
    expect(ws.stats.generatedCount).toBe(3);
    expect(ws.stats.downloadsCount).toBe(1);
    expect(ws.stats.completionPct).toBe(100);
    expect(ws.academicReports.length).toBe(1);
    expect(ws.attendanceReports.length).toBe(1);
    expect(ws.otherReports.length).toBe(1);

    // 6. Student sees learner-safe academic summary only (no class sheets/downloads)
    const stuWsRes = await HUB_GET(
      makeReq("http://localhost:3000/api/school/reports-hub", { cookie: tA.studentCookie }),
    );
    const stuWs = (await stuWsRes.json()) as {
      academicReports: unknown[];
      attendanceReports: unknown[];
      studentReports: Array<{ id: string }>;
    };
    expect(stuWs.academicReports.length).toBe(0);
    expect(stuWs.attendanceReports.length).toBe(0);
    expect(stuWs.studentReports.length).toBe(1);

    // 7. Student blocked from raw download -> 403
    const stuDl = await HUB_EXPORT_GET(
      makeReq(
        `http://localhost:3000/api/school/reports-hub/export?artifactId=${encodeURIComponent(a1.id)}`,
        { cookie: tA.studentCookie },
      ),
    );
    expect(stuDl.status).toBe(403);

    // 8. Cross-tenant download & delete -> 404; owner delete -> 200
    const crossDl = await HUB_EXPORT_GET(
      makeReq(
        `http://localhost:3000/api/school/reports-hub/export?artifactId=${encodeURIComponent(a1.id)}`,
        { cookie: tB.teacherCookie },
      ),
    );
    expect(crossDl.status).toBe(404);

    const crossDel = await HUB_DELETE(
      makeReq(
        `http://localhost:3000/api/school/reports-hub?artifactId=${encodeURIComponent(a1.id)}`,
        { method: "DELETE", cookie: tB.teacherCookie },
      ),
    );
    expect(crossDel.status).toBe(404);

    const ownerDel = await HUB_DELETE(
      makeReq(
        `http://localhost:3000/api/school/reports-hub?artifactId=${encodeURIComponent(a1.id)}`,
        { method: "DELETE", cookie: tA.teacherCookie },
      ),
    );
    expect(ownerDel.status).toBe(200);
  });
});
