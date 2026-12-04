import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as docsGet, POST as docsPost } from "@/app/api/school/documents/route";
import { POST as docUploadPost } from "@/app/api/school/documents/upload/route";
import { GET as docDownloadGet } from "@/app/api/school/documents/[docId]/download/route";
import { GET as certPdfGet } from "@/app/api/school/documents/certificates/[certificateId]/pdf/route";
import { GET as portalGet } from "@/app/api/school/portals/[portal]/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { hashPassword } from "@/server/security/crypto";

async function seedDocumentsTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Doc", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Heritage Academy ${unique}`,
      slug: `heritage-aca-${unique.toLowerCase()}`,
      code: `HA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Principal ${tag}`,
      email: `doc-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `doc-teacher-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9193${Math.floor(10000000 + Math.random() * 89999999)}`;
  const aaravEmail = `doc-aarav-${unique.toLowerCase()}@scholonix.example`;
  const riyaEmail = `doc-riya-${unique.toLowerCase()}@scholonix.example`;

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: "Mrs. Kavita Nair",
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const aaravUser = await platformRepository.createSchoolUser(school.id, {
    name: "Aarav Mehta",
    email: aaravEmail,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const riyaUser = await platformRepository.createSchoolUser(school.id, {
    name: "Riya Singh",
    email: riyaEmail,
    phone: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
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
  const riyaCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(riyaUser.id))!, school })).token}`;

  const tRes = await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Mrs. Kavita Nair",
        phone: teacherPhone,
        email: teacherEmail,
        department: "Mathematics",
        designation: "Senior Teacher",
        subjects: ["Mathematics"],
      }),
    }),
  );
  expect(tRes.status).toBe(201);
  const teacherId = String((await tRes.json()).teacher.id);

  async function enrollStudent(studentName: string, email: string) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName,
          email,
          grade: "Class VIII",
          section: "A",
          academicYear: "2026 – 2027",
          guardianName: "Guardian Mehta",
          guardianPhone: "+919500044444",
        }),
      }),
    );
    expect(res.status).toBe(201);
    return String((await res.json()).student.id);
  }

  const aaravId = await enrollStudent("Aarav Mehta", aaravEmail);
  const riyaId = await enrollStudent("Riya Singh", riyaEmail);

  return {
    school,
    adminCookie,
    teacherCookie,
    aaravCookie,
    riyaCookie,
    teacherId,
    aaravId,
    riyaId,
  };
}

describe("Starter Plan 13: Documents & Certificates Core API, Upload Security, Templates, PDF & Isolation", () => {
  it("enforces authentication, upload magic-bytes, RBAC, owner-scoped downloads, and cross-tenant isolation", async () => {
    const unauthGet = await docsGet(new NextRequest("http://localhost:3000/api/school/documents"));
    expect(unauthGet.status).toBe(401);

    const unauthPost = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", { method: "POST" }),
    );
    expect(unauthPost.status).toBe(401);

    const tenantA = await seedDocumentsTenant("secA");
    const tenantB = await seedDocumentsTenant("secB");

    // 1. Student & Teacher cannot create documents, update templates, or upload repository files
    for (const cookie of [tenantA.aaravCookie, tenantA.teacherCookie]) {
      const forbiddenAction = await docsPost(
        new NextRequest("http://localhost:3000/api/school/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie },
          body: JSON.stringify({
            action: "GENERATE_CERTIFICATE",
            certificateType: "BONAFIDE",
            studentId: tenantA.aaravId,
          }),
        }),
      );
      expect(forbiddenAction.status).toBe(403);

      const badForm = new FormData();
      badForm.append(
        "file",
        new File([Buffer.from("%PDF-1.4\n%Valid")], "doc.pdf", { type: "application/pdf" }),
      );
      const uploadForbidden = await docUploadPost(
        new NextRequest("http://localhost:3000/api/school/documents/upload", {
          method: "POST",
          headers: { cookie },
          body: badForm,
        }),
      );
      expect(uploadForbidden.status).toBe(403);
    }

    // 2. Spoofed PDF magic bytes rejected (400)
    const spoofForm = new FormData();
    spoofForm.append(
      "file",
      new File([Buffer.from("FAKE_CONTENT_HEADER")], "fake.pdf", { type: "application/pdf" }),
    );
    const badUpload = await docUploadPost(
      new NextRequest("http://localhost:3000/api/school/documents/upload", {
        method: "POST",
        headers: { cookie: tenantA.adminCookie },
        body: spoofForm,
      }),
    );
    expect(badUpload.status).toBe(400);

    // 3. Cross-tenant storageKey rejected (403)
    const spoofKeyRes = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "CREATE_DOCUMENT",
          ownerType: "STUDENT",
          ownerId: tenantA.aaravId,
          documentTitle: "Cross-Tenant Storage Key Spoof",
          category: "IDENTITY_PROOF",
          storageKey: `${tenantB.school.id}/documents/evil/secret.pdf`,
          fileName: "secret.pdf",
          mimeType: "application/pdf",
          fileSizeBytes: 100,
        }),
      }),
    );
    expect(spoofKeyRes.status).toBe(403);
  });

  it("supports student & teacher repository upload/verification, customizable templates, Bonafide/Character/Transfer PDFs & portal downloads", async () => {
    const tenant = await seedDocumentsTenant("flow");
    const otherTenant = await seedDocumentsTenant("iso");

    // 1. Admin uploads Student PDF & Teacher PDF
    const stuPdfBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
    const stuForm = new FormData();
    stuForm.append("file", new File([stuPdfBytes], "aarav-birth-cert.pdf", { type: "application/pdf" }));
    const stuUpRes = await docUploadPost(
      new NextRequest("http://localhost:3000/api/school/documents/upload", {
        method: "POST",
        headers: { cookie: tenant.adminCookie },
        body: stuForm,
      }),
    );
    expect(stuUpRes.status).toBe(201);
    const stuUploaded = (await stuUpRes.json()).uploaded;

    const createStuDoc = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_DOCUMENT",
          ownerType: "STUDENT",
          ownerId: tenant.aaravId,
          documentTitle: "Aarav Birth Certificate",
          category: "BIRTH_CERTIFICATE",
          storageKey: stuUploaded.storageKey,
          fileName: stuUploaded.fileName,
          mimeType: stuUploaded.mimeType,
          fileSizeBytes: stuUploaded.fileSizeBytes,
        }),
      }),
    );
    expect(createStuDoc.status).toBe(201);
    const stuDocPayload = await createStuDoc.json();
    const stuDocId = stuDocPayload.document.id as string;

    const tchForm = new FormData();
    tchForm.append(
      "file",
      new File([Buffer.from("%PDF-1.4\n%MSc Degree")], "kavita-degree.pdf", {
        type: "application/pdf",
      }),
    );
    const tchUpRes = await docUploadPost(
      new NextRequest("http://localhost:3000/api/school/documents/upload", {
        method: "POST",
        headers: { cookie: tenant.adminCookie },
        body: tchForm,
      }),
    );
    expect(tchUpRes.status).toBe(201);
    const tchUploaded = (await tchUpRes.json()).uploaded;

    const createTchDoc = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_DOCUMENT",
          ownerType: "TEACHER",
          ownerId: tenant.teacherId,
          documentTitle: "MSc Mathematics Qualification",
          category: "DEGREE_QUALIFICATION",
          storageKey: tchUploaded.storageKey,
          fileName: tchUploaded.fileName,
          mimeType: tchUploaded.mimeType,
          fileSizeBytes: tchUploaded.fileSizeBytes,
        }),
      }),
    );
    expect(createTchDoc.status).toBe(201);
    const tchDocId = (await createTchDoc.json()).document.id as string;

    // 2. Verify student document
    const verifyRes = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "VERIFY_DOCUMENT",
          documentId: stuDocId,
          verificationStatus: "VERIFIED",
          remarks: "Verified with municipal original",
        }),
      }),
    );
    expect(verifyRes.status).toBe(200);
    expect((await verifyRes.json()).document.verificationStatus).toBe("VERIFIED");

    // 3. Customize BONAFIDE template
    const tplRes = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_TEMPLATE",
          type: "BONAFIDE",
          title: "Official Bonafide Certificate",
          headerLine: "To Whomsoever It May Concern",
          bodyTemplate:
            "Custom Certified: {{studentName}} ({{admissionNumber}}) of {{className}} - {{sectionName}} studies at {{schoolName}}. Purpose: {{reason}}.",
          signatoryName: "Dr. R. Sharma",
          signatoryTitle: "Principal",
        }),
      }),
    );
    expect(tplRes.status).toBe(200);

    await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_TEMPLATE",
          type: "CHARACTER",
          title: "Character & Conduct Certificate",
          headerLine: "OFFICIAL CHARACTER TESTIMONIAL",
          bodyTemplate:
            "{{studentName}} ({{admissionNumber}}) at {{schoolName}} in {{className}} ({{academicYear}}). Conduct: {{conductNote}}.",
          signatoryName: "Dr. R. Sharma",
          signatoryTitle: "Principal",
        }),
      }),
    );

    await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "UPDATE_TEMPLATE",
          type: "TRANSFER",
          title: "Transfer Certificate (TC)",
          headerLine: "OFFICIAL SCHOOL TRANSFER CERTIFICATE",
          bodyTemplate:
            "{{studentName}} ({{admissionNumber}}) in {{className}} - {{sectionName}} ({{academicYear}}). Leaving: {{leavingDate}}. Reason: {{reason}}.",
          signatoryName: "Dr. R. Sharma",
          signatoryTitle: "Principal",
        }),
      }),
    );

    // 4. Generate BONAFIDE, CHARACTER, and TRANSFER certificates for Aarav
    const genBon = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "GENERATE_CERTIFICATE",
          certificateType: "BONAFIDE",
          studentId: tenant.aaravId,
          issueDate: "2026-12-02",
          reason: "Passport renewal verification",
        }),
      }),
    );
    expect(genBon.status).toBe(201);
    const bonCert = (await genBon.json()).certificate;

    const genChar = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "GENERATE_CERTIFICATE",
          certificateType: "CHARACTER",
          studentId: tenant.aaravId,
          issueDate: "2026-12-02",
          conductNote: "Exemplary discipline and academic record",
        }),
      }),
    );
    expect(genChar.status).toBe(201);
    const charCert = (await genChar.json()).certificate;

    const genTc = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "GENERATE_CERTIFICATE",
          certificateType: "TRANSFER",
          studentId: tenant.aaravId,
          issueDate: "2026-12-02",
          leavingDate: "2026-12-15",
          reason: "Family relocation to Pune",
        }),
      }),
    );
    expect(genTc.status).toBe(201);
    const tcCert = (await genTc.json()).certificate;
    expect(bonCert.certificateNumber).toMatch(/^BON-2026-0001$/);
    expect(charCert.certificateNumber).toMatch(/^CHR-2026-0002$/);
    expect(bonCert.renderedBody).toContain("Custom Certified: Aarav Mehta");
    expect(bonCert.renderedBody).toContain("Passport renewal verification");
    expect(tcCert.certificateNumber).toMatch(/^TC-2026-0003$/);

    // 5. Aarav sees only own doc + 3 certificates in /api/school/documents & Student Portal
    const aaravDocs = await docsGet(
      new NextRequest("http://localhost:3000/api/school/documents", {
        headers: { cookie: tenant.aaravCookie },
      }),
    );
    expect(aaravDocs.status).toBe(200);
    const aaravDocsBody = await aaravDocs.json();
    expect(aaravDocsBody.workspace.documents).toHaveLength(1);
    expect(aaravDocsBody.workspace.certificates).toHaveLength(3);

    const portalRes = await portalGet(
      new NextRequest("http://localhost:3000/api/school/portals/student", {
        headers: { cookie: tenant.aaravCookie },
      }),
      { params: Promise.resolve({ portal: "student" }) },
    );
    expect(portalRes.status).toBe(200);
    const portalBody = await portalRes.json();
    expect(portalBody.data.studentDocuments).toHaveLength(1);
    expect(portalBody.data.issuedCertificates).toHaveLength(3);

    // 6. Aarav downloads own document and official Bonafide PDF
    const aaravDocDl = await docDownloadGet(
      new NextRequest(`http://localhost:3000/api/school/documents/${stuDocId}/download`, {
        headers: { cookie: tenant.aaravCookie },
      }),
      { params: Promise.resolve({ docId: stuDocId }) },
    );
    expect(aaravDocDl.status).toBe(200);
    expect(aaravDocDl.headers.get("content-type")).toBe("application/pdf");

    const aaravCertPdf = await certPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/documents/certificates/${bonCert.id}/pdf`,
        { headers: { cookie: tenant.aaravCookie } },
      ),
      { params: Promise.resolve({ certificateId: bonCert.id }) },
    );
    expect(aaravCertPdf.status).toBe(200);
    expect(aaravCertPdf.headers.get("content-type")).toBe("application/pdf");
    const pdfPrefix = Buffer.from(await aaravCertPdf.arrayBuffer()).subarray(0, 5).toString("utf8");
    expect(pdfPrefix).toBe("%PDF-");

    // 7. Riya (another student) gets 403 on Aarav's document and certificate PDF
    const riyaDocBlocked = await docDownloadGet(
      new NextRequest(`http://localhost:3000/api/school/documents/${stuDocId}/download`, {
        headers: { cookie: tenant.riyaCookie },
      }),
      { params: Promise.resolve({ docId: stuDocId }) },
    );
    expect(riyaDocBlocked.status).toBe(403);

    const riyaCertBlocked = await certPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/documents/certificates/${bonCert.id}/pdf`,
        { headers: { cookie: tenant.riyaCookie } },
      ),
      { params: Promise.resolve({ certificateId: bonCert.id }) },
    );
    expect(riyaCertBlocked.status).toBe(403);

    // 8. Teacher downloads own teacher doc (200), gets 403 on student doc and student cert PDF
    const teacherOwnDl = await docDownloadGet(
      new NextRequest(`http://localhost:3000/api/school/documents/${tchDocId}/download`, {
        headers: { cookie: tenant.teacherCookie },
      }),
      { params: Promise.resolve({ docId: tchDocId }) },
    );
    expect(teacherOwnDl.status).toBe(200);

    const teacherStuBlocked = await docDownloadGet(
      new NextRequest(`http://localhost:3000/api/school/documents/${stuDocId}/download`, {
        headers: { cookie: tenant.teacherCookie },
      }),
      { params: Promise.resolve({ docId: stuDocId }) },
    );
    expect(teacherStuBlocked.status).toBe(403);

    const teacherCertBlocked = await certPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/documents/certificates/${bonCert.id}/pdf`,
        { headers: { cookie: tenant.teacherCookie } },
      ),
      { params: Promise.resolve({ certificateId: bonCert.id }) },
    );
    expect(teacherCertBlocked.status).toBe(403);

    // 9. Cross-tenant admin gets 404
    const otherTenantDoc = await docDownloadGet(
      new NextRequest(`http://localhost:3000/api/school/documents/${stuDocId}/download`, {
        headers: { cookie: otherTenant.adminCookie },
      }),
      { params: Promise.resolve({ docId: stuDocId }) },
    );
    expect(otherTenantDoc.status).toBe(404);

    // 10. Revoke BONAFIDE cert -> Aarav cannot download revoked PDF (403)
    const revokeRes = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "REVOKE_CERTIFICATE",
          certificateId: bonCert.id,
          revokeReason: "Issued with incorrect spelling",
        }),
      }),
    );
    expect(revokeRes.status).toBe(200);

    const revokedPdfBlocked = await certPdfGet(
      new NextRequest(
        `http://localhost:3000/api/school/documents/certificates/${bonCert.id}/pdf`,
        { headers: { cookie: tenant.aaravCookie } },
      ),
      { params: Promise.resolve({ certificateId: bonCert.id }) },
    );
    expect(revokedPdfBlocked.status).toBe(403);

    // 11. Relative externalUrl download redirect & DELETE_DOCUMENT removes access (404)
    const extDocRes = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({
          action: "CREATE_DOCUMENT",
          ownerType: "STUDENT",
          ownerId: tenant.aaravId,
          documentTitle: "External Health Form",
          category: "MEDICAL_RECORD",
          externalUrl: "/vault/health-form.pdf",
        }),
      }),
    );
    expect(extDocRes.status).toBe(201);
    const extDocId = (await extDocRes.json()).document.id as string;

    const redirectDl = await docDownloadGet(
      new NextRequest(`http://localhost:3000/api/school/documents/${extDocId}/download`, {
        headers: { cookie: tenant.aaravCookie },
      }),
      { params: Promise.resolve({ docId: extDocId }) },
    );
    expect(redirectDl.status).toBe(307);
    expect(redirectDl.headers.get("location")).toBe("http://localhost:3000/vault/health-form.pdf");

    const delRes = await docsPost(
      new NextRequest("http://localhost:3000/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.adminCookie },
        body: JSON.stringify({ action: "DELETE_DOCUMENT", documentId: extDocId }),
      }),
    );
    expect(delRes.status).toBe(200);

    const deletedDl = await docDownloadGet(
      new NextRequest(`http://localhost:3000/api/school/documents/${extDocId}/download`, {
        headers: { cookie: tenant.adminCookie },
      }),
      { params: Promise.resolve({ docId: extDocId }) },
    );
    expect(deletedDl.status).toBe(404);
  });
});
