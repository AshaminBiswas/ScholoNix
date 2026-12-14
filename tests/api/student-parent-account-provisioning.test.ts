import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as directAdmitPost } from "@/app/api/school/admissions/admitted/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { hasPermission } from "@/server/authorization/permissions";

async function seedSchoolAdmin(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(4).toString("hex")}`.toLowerCase();
  const passwordHash = await hashPassword(`Adm!${randomBytes(8).toString("hex")}9`);
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Provisioning School ${tag}`,
      slug: `prov_${randomBytes(8).toString("hex")}`,
      code: `PR-${randomBytes(3).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Kolkata",
      state: "West Bengal",
      pinCode: "700001",
      country: "India",
    },
    user: {
      name: `Admin ${tag}`,
      email: `admin.${unique}@scholonix.example`,
      phone: `91${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession(user);
  return { school, user, token: session.token };
}

describe("Student & Parent Auto-Account Provisioning + RBAC", () => {
  it("automatically provisions both STUDENT and PARENT accounts when creating a student directly", async () => {
    const { school, token } = await seedSchoolAdmin("direct-create");
    const cookie = `${getSessionCookieName()}=${token}`;

    const req = new NextRequest("http://localhost:3000/api/school/students", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        studentName: "Aarav Sen",
        gender: "Male",
        academicYear: "2025 – 2026",
        grade: "Class X",
        section: "A",
        rollNumber: "01",
        guardianName: "Suman Sen",
        guardianRelation: "Father",
        guardianPhone: "+919876543210",
        guardianEmail: "suman.sen@scholonix.example",
      }),
    });

    const res = await studentsPost(req);
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.success).toBe(true);
    expect(json.student.userId).toBeTruthy();

    const users = authRepository.listUsersBySchoolInMemory(school.id);
    const studentAccount = users.find((u) => u.role === "STUDENT" && u.name === "Aarav Sen");
    const parentAccount = users.find((u) => u.role === "PARENT" && u.name === "Suman Sen");

    expect(studentAccount).toBeDefined();
    expect(studentAccount?.id).toBe(json.student.userId);
    expect(parentAccount).toBeDefined();
    expect(parentAccount?.phone).toBe("+919876543210");
  });

  it("enforces minor-policy on first-time admission below Class IX (parent account only) and provisions both for Class X with personal contact", async () => {
    const { school, token } = await seedSchoolAdmin("admit-flow");
    const cookie = `${getSessionCookieName()}=${token}`;

    const req = new NextRequest("http://localhost:3000/api/school/admissions/admitted", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        studentName: "Ananya Das",
        gender: "Female",
        academicYear: "2025 – 2026",
        gradeApplied: "Class V",
        guardianName: "Rina Das",
        guardianRelation: "Mother",
        guardianPhone: "+919123456789",
      }),
    });

    const res = await directAdmitPost(req);
    expect(res.status).toBe(201);

    // Trigger admitted sync via student overview or getSnapshot
    const { studentRepository } = await import("@/server/school/student-repository");
    const snap = await studentRepository.getSnapshot(school.id);
    const ananya = snap.students.find((s) => s.studentName === "Ananya Das");
    expect(ananya).toBeDefined();
    // Minor policy: below Class IX without personal contact only provisions Parent login
    expect(ananya?.userId).toBeNull();

    const users = authRepository.listUsersBySchoolInMemory(school.id);
    expect(users.some((u) => u.role === "STUDENT" && u.name === "Ananya Das")).toBe(false);
    expect(users.some((u) => u.role === "PARENT" && u.name === "Rina Das")).toBe(true);

    // Class X student with personal contact gets both STUDENT and PARENT accounts
    const seniorReq = new NextRequest("http://localhost:3000/api/school/students", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        studentName: "Rohan Verma",
        gender: "Male",
        academicYear: "2025 – 2026",
        grade: "Class X",
        section: "A",
        rollNumber: "02",
        email: "rohan.verma@scholonix.example",
        phone: "+919811112233",
        guardianName: "Meera Verma",
        guardianRelation: "Mother",
        guardianPhone: "+919811112244",
      }),
    });
    const seniorRes = await studentsPost(seniorReq);
    expect(seniorRes.status).toBe(201);
    const updatedUsers = authRepository.listUsersBySchoolInMemory(school.id);
    expect(updatedUsers.some((u) => u.role === "STUDENT" && u.name === "Rohan Verma")).toBe(true);
    expect(updatedUsers.some((u) => u.role === "PARENT" && u.name === "Meera Verma")).toBe(true);
  });

  it("enforces complete role-based access control across Admin, Teacher, Accountant, Parent, and Student", () => {
    expect(hasPermission({ id: "1", role: "SCHOOL_ADMIN" }, "students:write")).toBe(true);
    expect(hasPermission({ id: "1", role: "SCHOOL_ADMIN" }, "parents:portal")).toBe(true);

    expect(hasPermission({ id: "2", role: "TEACHER" }, "students:read")).toBe(true);
    expect(hasPermission({ id: "2", role: "TEACHER" }, "parents:communicate")).toBe(true);
    expect(hasPermission({ id: "2", role: "TEACHER" }, "students:write")).toBe(false);
    expect(hasPermission({ id: "2", role: "TEACHER" }, "students:promote")).toBe(false);
    expect(hasPermission({ id: "2", role: "TEACHER" }, "students:transfer")).toBe(false);

    expect(hasPermission({ id: "3", role: "ACCOUNTANT" }, "students:read")).toBe(true);
    expect(hasPermission({ id: "3", role: "ACCOUNTANT" }, "fees:write")).toBe(true);
    expect(hasPermission({ id: "3", role: "ACCOUNTANT" }, "students:write")).toBe(false);

    expect(hasPermission({ id: "4", role: "PARENT" }, "parents:read")).toBe(true);
    expect(hasPermission({ id: "4", role: "PARENT" }, "students:write")).toBe(false);
    expect(hasPermission({ id: "4", role: "PARENT" }, "parents:write")).toBe(false);

    expect(hasPermission({ id: "5", role: "STUDENT" }, "attendance:read")).toBe(true);
    expect(hasPermission({ id: "5", role: "STUDENT" }, "students:write")).toBe(false);
    expect(hasPermission({ id: "5", role: "STUDENT" }, "parents:read")).toBe(false);
  });
});
