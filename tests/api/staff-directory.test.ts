import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as DIR_GET } from "@/app/api/school/staff-directory/route";
import { POST as DIR_UPLOAD } from "@/app/api/school/staff-directory/upload/route";
import { GET as DIR_ASSET } from "@/app/api/school/staff-directory/asset/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { staffRepository } from "@/server/school/staff-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import { hashPassword } from "@/server/security/crypto";

function makeReq(
  url: string,
  options: { method?: string; cookie?: string; formData?: FormData } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.formData,
  });
}

async function seedTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Staff Dir School ${unique}`,
      slug: `sd-${unique.toLowerCase()}`,
      code: `SD-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `sd-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Priya ${tag}`,
    email: `sd-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `sd-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Parent ${tag}`,
    email: `sd-p-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "PARENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const driverUser = await platformRepository.createSchoolUser(school.id, {
    name: `Driver ${tag}`,
    email: `sd-d-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "DRIVER" as never,
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieFor = async (u: typeof admin | typeof teacherUser) => {
    const s = await sessionService.createSession({ ...(u as typeof admin), school });
    return `${getSessionCookieName()}=${s.token}`;
  };

  return {
    school,
    adminCookie: await cookieFor(admin),
    teacherCookie: await cookieFor(teacherUser),
    studentCookie: await cookieFor(studentUser),
    parentCookie: await cookieFor(parentUser),
    driverCookie: await cookieFor(driverUser),
  };
}

describe("Staff Directory API — RBAC, Privacy, Storage & Tenant Isolation", () => {
  it("enforces read-only teacher access, denies student/parent/driver, uploads via pluggable storage, and isolates tenants", async () => {
    const a = await seedTenant("Alpha");
    const b = await seedTenant("Beta");

    // Seed synthetic staff & teacher records in School A
    const staffRec = await staffRepository.createStaffMember(a.school.id, {
      employeeCode: "EMP-A01",
      fullName: "Mr. Rakesh Sharma",
      phone: "+919800000001",
      email: "rakesh.sharma@scholonix.example",
      gender: "Male",
      staffCategory: "ADMIN",
      department: "Administration",
      designation: "Principal",
      employmentType: "FULL_TIME",
      qualification: "Ph.D. Education",
      experienceYears: 18,
      joiningDate: "2018-04-01",
      bankAccountMasked: "XXXX9999",
      ifscCode: "SBIN0001234",
      panMasked: "ABCDE1234F",
      status: "ACTIVE",
    } as never);

    const teacherRec = await teacherRepository.createTeacher(a.school.id, {
      employeeCode: "TCH-A02",
      fullName: "Mr. Amit Verma",
      phone: "+919800000002",
      email: "amit.verma@scholonix.example",
      gender: "Male",
      department: "Academic",
      designation: "PGT – Mathematics",
      qualification: "M.Sc. Mathematics, B.Ed.",
      experienceYears: 7,
      joiningDate: "2021-01-10",
      subjects: ["Mathematics", "Calculus"],
      allocations: [
        { className: "Class 10", sectionName: "A", isClassTeacher: true, weeklyPeriods: 6 },
        { className: "Class 12", sectionName: "A", isClassTeacher: false, weeklyPeriods: 4 },
      ],
      weeklyLoadPeriods: 24,
    });

    // 1. Unauthenticated -> 401
    expect(
      (await DIR_GET(makeReq("http://localhost:3000/api/school/staff-directory"))).status,
    ).toBe(401);

    // 2. Student, Parent, Driver -> 403
    expect(
      (
        await DIR_GET(
          makeReq("http://localhost:3000/api/school/staff-directory", { cookie: a.studentCookie }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await DIR_GET(
          makeReq("http://localhost:3000/api/school/staff-directory", { cookie: a.parentCookie }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await DIR_GET(
          makeReq("http://localhost:3000/api/school/staff-directory", { cookie: a.driverCookie }),
        )
      ).status,
    ).toBe(403);

    // 3. Teacher -> 200 read-only, no sensitive banking/PAN fields leaked
    const tRes = await DIR_GET(
      makeReq("http://localhost:3000/api/school/staff-directory?pageSize=10", {
        cookie: a.teacherCookie,
      }),
    );
    expect(tRes.status).toBe(200);
    const tJson = await tRes.json();
    expect(tJson.canManage).toBe(false);
    expect(tJson.categoryCounts.all).toBeGreaterThanOrEqual(2);
    expect(tJson.categoryCounts.Teachers).toBeGreaterThanOrEqual(1);
    const serialized = JSON.stringify(tJson.items);
    expect(serialized).not.toContain("XXXX9999");
    expect(serialized).not.toContain("ABCDE1234F");
    expect(serialized).not.toContain("SBIN0001234");
    expect(
      tJson.items.some(
        (m: { id: string; teacherProfileId?: string | null }) =>
          m.id === teacherRec.id || m.teacherProfileId === teacherRec.id,
      ),
    ).toBe(true);

    // 4. Filter by search + category
    const fRes = await DIR_GET(
      makeReq(
        "http://localhost:3000/api/school/staff-directory?category=Teachers&search=Calculus",
        { cookie: a.teacherCookie },
      ),
    );
    expect(fRes.status).toBe(200);
    const fJson = await fRes.json();
    expect(fJson.items).toHaveLength(1);
    expect(fJson.items[0].name).toBe("Mr. Amit Verma");

    // 5. Teacher cannot upload assets -> 403
    const deniedForm = new FormData();
    deniedForm.append("staffId", staffRec.id);
    deniedForm.append("kind", "doc");
    deniedForm.append("file", new File([Buffer.from("%PDF-1.4 test")], "doc.pdf", { type: "application/pdf" }));
    expect(
      (
        await DIR_UPLOAD(
          makeReq("http://localhost:3000/api/school/staff-directory/upload", {
            method: "POST",
            cookie: a.teacherCookie,
            formData: deniedForm,
          }),
        )
      ).status,
    ).toBe(403);

    // 6. Admin uploads authorized PDF document -> 201
    const docForm = new FormData();
    docForm.append("staffId", staffRec.id);
    docForm.append("kind", "doc");
    docForm.append(
      "file",
      new File([Buffer.from("%PDF-1.4 policy")], "policy.pdf", { type: "application/pdf" }),
    );
    const upRes = await DIR_UPLOAD(
      makeReq("http://localhost:3000/api/school/staff-directory/upload", {
        method: "POST",
        cookie: a.adminCookie,
        formData: docForm,
      }),
    );
    expect(upRes.status).toBe(201);
    const upJson = await upRes.json();
    expect(upJson.asset.storageProvider).toBe("memory");

    // 7. Teacher reads document -> 200; School B cross-tenant -> 403
    const assetUrl = `http://localhost:3000${upJson.asset.previewUrl}`;
    const okAsset = await DIR_ASSET(makeReq(assetUrl, { cookie: a.teacherCookie }));
    expect(okAsset.status).toBe(200);
    const blockedAsset = await DIR_ASSET(makeReq(assetUrl, { cookie: b.adminCookie }));
    expect(blockedAsset.status).toBe(403);

    // 8. School B directory cannot see School A members
    const bRes = await DIR_GET(
      makeReq("http://localhost:3000/api/school/staff-directory", { cookie: b.teacherCookie }),
    );
    expect(bRes.status).toBe(200);
    const bJson = await bRes.json();
    expect(bJson.items.some((m: { id: string }) => m.id === staffRec.id)).toBe(false);
  });
});
