import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import {
  DELETE as employeesDelete,
  GET as employeesGet,
  PATCH as employeesPatch,
  POST as employeesPost,
} from "@/app/api/platform/employees/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { resetPlatformEmployeesMemoryForTests } from "@/server/platform/platform-employees-service";
import { hashPassword } from "@/server/security/crypto";

async function seedUser(role: "PLATFORM_SUPER_ADMIN" | "SCHOOL_ADMIN") {
  const unique = `${role.toLowerCase()}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const rawPassword = ["Tx", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(rawPassword);
  const { user } = await authRepository.createUserWithSchool({
    school: {
      name: `Platform Seed ${unique}`,
      slug: `sc_${randomBytes(8).toString("hex")}`,
      code: `PL-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
    },
    user: {
      name: `Actor ${unique}`,
      email: `${unique}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role,
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession(user);
  return `${getSessionCookieName()}=${session.token}`;
}

describe("Company Admin Platform Employees API", () => {
  beforeEach(() => {
    resetPlatformEmployeesMemoryForTests();
  });

  it("blocks unauthenticated and school-scoped users from platform employees directory", async () => {
    const anonRes = await employeesGet(
      new NextRequest("http://localhost:3000/api/platform/employees"),
    );
    expect(anonRes.status).toBe(401);

    const schoolCookie = await seedUser("SCHOOL_ADMIN");
    const schoolRes = await employeesGet(
      new NextRequest("http://localhost:3000/api/platform/employees", {
        headers: { cookie: schoolCookie },
      }),
    );
    expect(schoolRes.status).toBe(403);
  });

  it("supports CRUD lifecycle, auto EMP code sequencing, uniqueness validation, and status updates", async () => {
    const adminCookie = await seedUser("PLATFORM_SUPER_ADMIN");

    const create1 = await employeesPost(
      new NextRequest("http://localhost:3000/api/platform/employees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          fullName: "Synthetic Member One",
          email: "member.one@scholonix.example",
          phone: "+91 90000 00001",
          department: "Technology",
          designation: "Software Engineer",
          status: "ACTIVE",
          profileData: {
            gender: "Male",
            employmentType: "Full-Time",
            address: {
              line1: "42 Tech Park",
              city: "Pune",
              state: "Maharashtra",
              pinCode: "411001",
            },
          },
        }),
      }),
    );
    expect(create1.status).toBe(201);
    const json1 = await create1.json();
    expect(json1.success).toBe(true);
    expect(json1.employee.employeeCode).toBe("EMP001");
    expect(json1.employee.profileData?.employmentType).toBe("Full-Time");

    const create2 = await employeesPost(
      new NextRequest("http://localhost:3000/api/platform/employees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          fullName: "Synthetic Member Two",
          email: "member.two@scholonix.example",
          phone: "+91 90000 00002",
          department: "Design",
          designation: "UI/UX Designer",
          status: "ON_LEAVE",
          reportingToId: json1.employee.id,
        }),
      }),
    );
    expect(create2.status).toBe(201);
    const json2 = await create2.json();
    expect(json2.employee.employeeCode).toBe("EMP002");

    // Duplicate email rejected cleanly
    const dupRes = await employeesPost(
      new NextRequest("http://localhost:3000/api/platform/employees", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          fullName: "Duplicate User",
          email: "member.one@scholonix.example",
          department: "HR",
          designation: "HR Executive",
          status: "ACTIVE",
        }),
      }),
    );
    expect(dupRes.status).toBe(400);

    const listRes = await employeesGet(
      new NextRequest("http://localhost:3000/api/platform/employees", {
        headers: { cookie: adminCookie },
      }),
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.employees).toHaveLength(2);

    const patchRes = await employeesPatch(
      new NextRequest("http://localhost:3000/api/platform/employees", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          id: json2.employee.id,
          status: "INACTIVE",
          designation: "Senior Product Designer",
          profileData: {
            personalEmail: "personal.member2@scholonix.example",
            documents: [
              {
                id: "doc-1",
                title: "Offer Letter",
                category: "Offer & Appointment Letter",
                fileName: "offer-letter.pdf",
                sizeLabel: "240 KB",
                uploadedAt: "2026-12-01",
                verified: true,
              },
            ],
          },
        }),
      }),
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.employee.status).toBe("INACTIVE");
    expect(patchJson.employee.designation).toBe("Senior Product Designer");
    expect(patchJson.employee.profileData?.personalEmail).toBe("personal.member2@scholonix.example");
    expect(patchJson.employee.profileData?.documents).toHaveLength(1);

    const delRes = await employeesDelete(
      new NextRequest(
        `http://localhost:3000/api/platform/employees?id=${encodeURIComponent(json2.employee.id)}`,
        {
          method: "DELETE",
          headers: { cookie: adminCookie },
        },
      ),
    );
    expect(delRes.status).toBe(200);

    const afterList = await employeesGet(
      new NextRequest("http://localhost:3000/api/platform/employees", {
        headers: { cookie: adminCookie },
      }),
    );
    const afterJson = await afterList.json();
    expect(afterJson.employees).toHaveLength(1);
  });
});
