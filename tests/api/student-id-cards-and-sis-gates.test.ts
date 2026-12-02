import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as studentsImportPost } from "@/app/api/school/students/import/route";
import {
  GET as idCardsPdfGet,
  POST as idCardsPdfPost,
} from "@/app/api/school/students/id-cards/pdf/route";
import { POST as directAdmitPost } from "@/app/api/school/admissions/admitted/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function createTenantAdmin(tag: string, maxStudentsLimit?: number) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  const passphrase = `Tenant!${randomBytes(8).toString("hex")}5`;
  const passwordHash = await hashPassword(passphrase);

  return authRepository.createUserWithSchool({
    school: {
      name: `SIS School ${unique}`,
      slug: `sis-school-${unique.toLowerCase()}`,
      code: `SIS-${randomBytes(3).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560001",
      country: "India",
      ...(typeof maxStudentsLimit === "number" ? { maxStudentsLimit } : {}),
    },
    user: {
      name: `SIS Admin ${tag}`,
      email: `sis.${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });
}

describe("SIS ID Cards PDF, Quota Limits & Cross-Tenant Security", () => {
  it("generates tenant-scoped PDF ID cards with House/Emergency details and blocks cross-tenant access", async () => {
    const tenantA = await createTenantAdmin("SisA");
    const tenantB = await createTenantAdmin("SisB");
    const sessionA = await sessionService.createSession(tenantA.user);
    const sessionB = await sessionService.createSession(tenantB.user);
    const cookieName = getSessionCookieName();

    const unauthRes = await idCardsPdfGet(
      new NextRequest("http://localhost/api/school/students/id-cards/pdf"),
    );
    expect(unauthRes.status).toBe(401);

    const createRes = await studentsPost(
      new NextRequest("http://localhost/api/school/students", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${cookieName}=${sessionA.token}`,
        },
        body: JSON.stringify({
          studentName: "Synthetic Aryan",
          academicYear: "2026 – 2027",
          grade: "Class V",
          section: "A",
          houseName: "Emerald House",
          bloodGroup: "B+",
          guardianName: "Synthetic Parent",
          guardianPhone: "+919800001122",
          emergencyContactName: "Synthetic Uncle",
          emergencyContactPhone: "+919800001133",
          address: { addressLine1: "45 Knowledge Park", city: "Bengaluru" },
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.student.houseName).toBe("Emerald House");
    expect(createdJson.student.emergencyContactPhone).toBe("+919800001133");

    const pdfRes = await idCardsPdfGet(
      new NextRequest(
        `http://localhost/api/school/students/id-cards/pdf?studentId=${encodeURIComponent(
          createdJson.student.id,
        )}`,
        {
          headers: { cookie: `${cookieName}=${sessionA.token}` },
        },
      ),
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
    const buf = Buffer.from(await pdfRes.arrayBuffer());
    expect(buf.subarray(0, 5).toString("utf8")).toBe("%PDF-");

    // Cross-tenant attempt by tenantB for tenantA's student returns 404 NotFound (tenant isolated)
    const crossTenantPdf = await idCardsPdfPost(
      new NextRequest("http://localhost/api/school/students/id-cards/pdf", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${cookieName}=${sessionB.token}`,
        },
        body: JSON.stringify({ studentIds: [createdJson.student.id] }),
      }),
    );
    expect(crossTenantPdf.status).toBe(404);
  });

  it("enforces maxStudents quota on bulk import and direct admit", async () => {
    const tenant = await createTenantAdmin("Quota", 1);
    const session = await sessionService.createSession(tenant.user);
    const cookieName = getSessionCookieName();

    // Bulk import of 2 students exceeds limit of 1
    const bulkOverRes = await studentsImportPost(
      new NextRequest("http://localhost/api/school/students/import", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${cookieName}=${session.token}`,
        },
        body: JSON.stringify({
          rows: [
            {
              studentName: "Row One",
              academicYear: "2026 – 2027",
              grade: "Class I",
              section: "A",
              guardianName: "Guardian One",
              guardianPhone: "+919000010001",
            },
            {
              studentName: "Row Two",
              academicYear: "2026 – 2027",
              grade: "Class I",
              section: "A",
              guardianName: "Guardian Two",
              guardianPhone: "+919000010002",
            },
          ],
        }),
      }),
    );
    expect(bulkOverRes.status).toBe(403);

    // Import 1 student succeeds
    const bulkOkRes = await studentsImportPost(
      new NextRequest("http://localhost/api/school/students/import", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${cookieName}=${session.token}`,
        },
        body: JSON.stringify({
          rows: [
            {
              studentName: "Row One",
              academicYear: "2026 – 2027",
              grade: "Class I",
              section: "A",
              guardianName: "Guardian One",
              guardianPhone: "+919000010001",
            },
          ],
        }),
      }),
    );
    expect(bulkOkRes.status).toBe(201);

    // Subsequent direct admit exceeds maxStudents = 1 -> 403
    const directOverRes = await directAdmitPost(
      new NextRequest("http://localhost/api/school/admissions/admitted", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${cookieName}=${session.token}`,
        },
        body: JSON.stringify({
          studentName: "Over Limit Student",
          academicYear: "2026 – 2027",
          gradeApplied: "Class I",
          sectionName: "A",
          guardianName: "Guardian Three",
          guardianRelation: "Mother",
          guardianPhone: "+919000010003",
        }),
      }),
    );
    expect(directOverRes.status).toBe(403);
  });
});
