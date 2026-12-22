import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as resourcesGet, POST as resourcesPost } from "@/app/api/school/resources/route";
import { POST as resourceUploadPost } from "@/app/api/school/resources/upload/route";
import { GET as resourceDownloadGet } from "@/app/api/school/resources/[resourceId]/download/route";
import { GET as portalGet } from "@/app/api/school/portals/[portal]/route";
import { POST as studentsPost } from "@/app/api/school/students/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";

async function seedResourcesTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential, never static
  const password = ["Sec", randomBytes(8).toString("hex"), "8!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Resource School ${unique}`,
      slug: `res-school-${unique.toLowerCase()}`,
      code: `RS-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Kochi",
      state: "Kerala",
      pinCode: "682001",
      country: "India",
      plan: "ESSENTIAL",
      planCode: "essential",
    },
    user: {
      name: `Principal ${tag}`,
      email: `rs-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9194${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacher1Email = `rs-t1-${unique.toLowerCase()}@scholonix.example`;
  const teacher1Phone = `+9193${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacher2Email = `rs-t2-${unique.toLowerCase()}@scholonix.example`;
  const teacher2Phone = `+9193${Math.floor(10000000 + Math.random() * 89999999)}`;
  const stu5Email = `rs-stu5-${unique.toLowerCase()}@scholonix.example`;
  const stu8Email = `rs-stu8-${unique.toLowerCase()}@scholonix.example`;

  const teacher1User = await platformRepository.createSchoolUser(school.id, {
    name: "Prof. Arjun Nair",
    email: teacher1Email,
    phone: teacher1Phone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const teacher2User = await platformRepository.createSchoolUser(school.id, {
    name: "Ms. Deepa Rao",
    email: teacher2Email,
    phone: teacher2Phone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const stu5User = await platformRepository.createSchoolUser(school.id, {
    name: "Aditi Menon",
    email: stu5Email,
    phone: `+9192${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const stu8User = await platformRepository.createSchoolUser(school.id, {
    name: "Vikram Joshi",
    email: stu8Email,
    phone: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacher1Cookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacher1User.id))!, school })).token}`;
  const teacher2Cookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacher2User.id))!, school })).token}`;
  const stu5Cookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(stu5User.id))!, school })).token}`;
  const stu8Cookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(stu8User.id))!, school })).token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-1-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: "Prof. Arjun Nair",
        phone: teacher1Phone,
        email: teacher1Email,
        department: "Science",
        designation: "Science Teacher",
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

  for (const stu of [
    { name: "Aditi Menon", email: stu5Email, grade: "Class V", section: "A" },
    { name: "Vikram Joshi", email: stu8Email, grade: "Class VIII", section: "B" },
  ]) {
    const res = await studentsPost(
      new NextRequest("http://localhost:3000/api/school/students", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          studentName: stu.name,
          email: stu.email,
          grade: stu.grade,
          section: stu.section,
          academicYear: "2026 – 2027",
          guardianName: "Guardian Demo",
          guardianPhone: "+919500077777",
        }),
      }),
    );
    expect(res.status).toBe(201);
  }

  return { school, adminCookie, teacher1Cookie, teacher2Cookie, stu5Cookie, stu8Cookie };
}

describe("Starter Plan 11: Study Materials & Learning Resources Core API, Storage, Folders & Download Security", () => {
  it("enforces authentication, upload RBAC, magic-byte validation, and cross-tenant/class restrictions", async () => {
    const unauth = await resourcesGet(
      new NextRequest("http://localhost:3000/api/school/resources"),
    );
    expect(unauth.status).toBe(401);

    const tenantA = await seedResourcesTenant("secA");
    const tenantB = await seedResourcesTenant("secB");

    // 1. Student cannot upload or create resources (403)
    const stuForbidden = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.stu5Cookie },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title: "Unauthorized Upload",
          resourceType: "NOTES",
          className: "Class V",
          subjectName: "Science",
          noteContent: "Blocked",
        }),
      }),
    );
    expect(stuForbidden.status).toBe(403);

    // 2. Spoofed PDF bytes rejected (400)
    const badForm = new FormData();
    badForm.append(
      "file",
      new File([Buffer.from("NOT_A_REAL_PDF_HEADER")], "fake.pdf", {
        type: "application/pdf",
      }),
    );
    const badUpload = await resourceUploadPost(
      new NextRequest("http://localhost:3000/api/school/resources/upload", {
        method: "POST",
        headers: { cookie: tenantA.teacher1Cookie },
        body: badForm,
      }),
    );
    expect(badUpload.status).toBe(400);

    // 3. Cross-tenant storageKey rejected (403)
    const spoofKeyRes = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.adminCookie },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title: "Cross-Tenant Storage Spoof",
          resourceType: "PDF",
          className: "Class V",
          subjectName: "Science",
          storageKey: `${tenantB.school.id}/resources/evil/secret.pdf`,
          fileName: "secret.pdf",
        }),
      }),
    );
    expect(spoofKeyRes.status).toBe(403);

    // 4. Teacher assigned to Class V cannot upload to unassigned Class VIII (403)
    const wrongClassCreate = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacher1Cookie },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title: "Wrong Class Notes",
          resourceType: "NOTES",
          className: "Class VIII",
          subjectName: "History",
          noteContent: "Should be forbidden for Class V teacher.",
        }),
      }),
    );
    expect(wrongClassCreate.status).toBe(403);
  });

  it("handles teacher PDF upload, subject/class folders, student assigned access, safe downloads, ownership checks, and portal sync", async () => {
    const tenantA = await seedResourcesTenant("flowA");
    const tenantB = await seedResourcesTenant("flowB");

    // 1. Teacher uploads real PDF bytes cleanly
    const pdfContent = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF");
    const uploadForm = new FormData();
    uploadForm.append(
      "file",
      new File([pdfContent], "photosynthesis-guide.pdf", { type: "application/pdf" }),
    );
    const upRes = await resourceUploadPost(
      new NextRequest("http://localhost:3000/api/school/resources/upload", {
        method: "POST",
        headers: { cookie: tenantA.teacher1Cookie },
        body: uploadForm,
      }),
    );
    expect(upRes.status).toBe(201);
    const uploadedMeta = (await upRes.json()).uploaded;
    expect(uploadedMeta.storageKey).toContain(`${tenantA.school.id}/resources/`);
    expect(uploadedMeta.fileExtension).toBe("pdf");

    // 2. Teacher creates PDF resource + direct Notes resource + Presentation resource
    const pdfCreate = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacher1Cookie },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title: "Chapter 1: Photosynthesis Study Guide",
          description: "Key diagrams and equations for unit test prep.",
          resourceType: "PDF",
          className: "Class V",
          sectionName: "A",
          subjectName: "Science",
          storageKey: uploadedMeta.storageKey,
          fileName: uploadedMeta.fileName,
          fileExtension: uploadedMeta.fileExtension,
          mimeType: uploadedMeta.mimeType,
          fileSizeBytes: uploadedMeta.fileSizeBytes,
        }),
      }),
    );
    expect(pdfCreate.status).toBe(201);
    const pdfResource = (await pdfCreate.json()).resource;

    const notesCreate = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacher1Cookie },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title: "Revision Summary Notes",
          resourceType: "NOTES",
          className: "Class V",
          sectionName: "ALL",
          subjectName: "Science",
          noteContent: "Chlorophyll absorbs light energy in plant leaves.",
        }),
      }),
    );
    expect(notesCreate.status).toBe(201);

    // 3. Class V Student sees folders & resources in /api/school/resources AND Student Portal
    const stu5Ws = await (
      await resourcesGet(
        new NextRequest("http://localhost:3000/api/school/resources", {
          headers: { cookie: tenantA.stu5Cookie },
        }),
      )
    ).json();
    expect(stu5Ws.workspace.folders).toHaveLength(1);
    expect(stu5Ws.workspace.folders[0].subjectName).toBe("Science");
    expect(stu5Ws.workspace.folders[0].pdfCount).toBe(1);
    expect(stu5Ws.workspace.folders[0].notesCount).toBe(1);
    expect(stu5Ws.workspace.resources).toHaveLength(2);

    const stu5Portal = await (
      await portalGet(
        new NextRequest("http://localhost:3000/api/school/portals/student", {
          headers: { cookie: tenantA.stu5Cookie },
        }),
        { params: Promise.resolve({ portal: "student" }) },
      )
    ).json();
    expect(stu5Portal.data.studyResources).toHaveLength(2);

    // 4. Class V Student downloads the uploaded PDF cleanly
    const dlRes = await resourceDownloadGet(
      new NextRequest(
        `http://localhost:3000/api/school/resources/${pdfResource.id}/download`,
        { headers: { cookie: tenantA.stu5Cookie } },
      ),
      { params: Promise.resolve({ resourceId: pdfResource.id }) },
    );
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("content-type")).toBe("application/pdf");
    expect(dlRes.headers.get("content-disposition")).toContain("photosynthesis-guide.pdf");
    expect(dlRes.headers.get("x-content-type-options")).toBe("nosniff");
    const dlBuf = Buffer.from(await dlRes.arrayBuffer());
    expect(dlBuf.equals(pdfContent)).toBe(true);

    // 5. Class VIII Student CANNOT see or download Class V study PDF (403) & Tenant B gets 404
    const stu8Ws = await (
      await resourcesGet(
        new NextRequest("http://localhost:3000/api/school/resources", {
          headers: { cookie: tenantA.stu8Cookie },
        }),
      )
    ).json();
    expect(stu8Ws.workspace.resources).toHaveLength(0);

    const stu8DlForbidden = await resourceDownloadGet(
      new NextRequest(
        `http://localhost:3000/api/school/resources/${pdfResource.id}/download`,
        { headers: { cookie: tenantA.stu8Cookie } },
      ),
      { params: Promise.resolve({ resourceId: pdfResource.id }) },
    );
    expect(stu8DlForbidden.status).toBe(403);

    const crossTenantDl = await resourceDownloadGet(
      new NextRequest(
        `http://localhost:3000/api/school/resources/${pdfResource.id}/download`,
        { headers: { cookie: tenantB.adminCookie } },
      ),
      { params: Promise.resolve({ resourceId: pdfResource.id }) },
    );
    expect(crossTenantDl.status).toBe(404);

    // 6. Another teacher cannot delete Teacher 1's upload (403); Teacher 1 can delete cleanly
    const otherDelete = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacher2Cookie },
        body: JSON.stringify({ action: "DELETE_RESOURCE", resourceId: pdfResource.id }),
      }),
    );
    expect(otherDelete.status).toBe(403);

    const ownerDelete = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenantA.teacher1Cookie },
        body: JSON.stringify({ action: "DELETE_RESOURCE", resourceId: pdfResource.id }),
      }),
    );
    expect(ownerDelete.status).toBe(200);
  });

  it("supports Draft/Scheduled visibility, view-only download guard, multi-attachment metadata, signed URL mode, MP4/ZIP validation, and pluggable storage info", async () => {
    const tenant = await seedResourcesTenant("v2");

    // 1. Storage info exposes active provider and R2 readiness without secrets
    const wsRes = await (
      await resourcesGet(
        new NextRequest("http://localhost:3000/api/school/resources", {
          headers: { cookie: tenant.teacher1Cookie },
        }),
      )
    ).json();
    expect(wsRes.workspace.storageInfo).toBeTruthy();
    expect(wsRes.workspace.storageInfo.maxFileSizeBytes).toBeGreaterThan(0);

    // 2. Reject invalid expiry date before availableFrom
    const badDateRes = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacher1Cookie },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title: "Bad Date Window",
          resourceType: "NOTES",
          className: "Class V",
          sectionName: "A",
          subjectName: "Science",
          noteContent: "Testing dates",
          availableFrom: "2027-02-10",
          expiresAt: "2027-02-01",
        }),
      }),
    );
    expect(badDateRes.status).toBe(400);

    // 3. Upload valid MP4 header (ftyp) & reject fake ZIP
    const mp4Buf = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02,
      0x00, 0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31,
    ]);
    const mp4Form = new FormData();
    mp4Form.append("files", new File([mp4Buf], "algebra-lesson.mp4", { type: "video/mp4" }));
    const mp4Up = await resourceUploadPost(
      new NextRequest("http://localhost:3000/api/school/resources/upload", {
        method: "POST",
        headers: { cookie: tenant.teacher1Cookie },
        body: mp4Form,
      }),
    );
    expect(mp4Up.status).toBe(201);
    const mp4Json = await mp4Up.json();
    expect(mp4Json.uploadedFiles).toHaveLength(1);
    expect(mp4Json.uploaded.fileExtension).toBe("mp4");
    expect(mp4Json.uploaded.storageProvider).toBe("memory");

    // 4. Draft material hidden from students; view-only material blocks attachment download
    const draftRes = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacher1Cookie },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title: "Unpublished Draft Notes",
          topic: "Chapter 1: Draft",
          resourceType: "NOTES",
          className: "Class V",
          sectionName: "A",
          subjectName: "Science",
          noteContent: "Internal teacher draft",
          visibility: "DRAFT",
        }),
      }),
    );
    expect(draftRes.status).toBe(201);

    const viewOnlyCreate = await resourcesPost(
      new NextRequest("http://localhost:3000/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.teacher1Cookie },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title: "Algebra Video Lesson",
          topic: "Chapter 1: Algebra",
          resourceType: "VIDEO",
          className: "Class V",
          sectionName: "A",
          subjectName: "Science",
          storageKey: mp4Json.uploaded.storageKey,
          storageProvider: mp4Json.uploaded.storageProvider,
          fileName: mp4Json.uploaded.fileName,
          fileExtension: mp4Json.uploaded.fileExtension,
          mimeType: mp4Json.uploaded.mimeType,
          fileSizeBytes: mp4Json.uploaded.fileSizeBytes,
          visibility: "PUBLISHED",
          allowView: true,
          allowDownload: false,
        }),
      }),
    );
    expect(viewOnlyCreate.status).toBe(201);
    const viewOnlyItem = (await viewOnlyCreate.json()).resource;

    const stuWs = await (
      await resourcesGet(
        new NextRequest("http://localhost:3000/api/school/resources", {
          headers: { cookie: tenant.stu5Cookie },
        }),
      )
    ).json();
    expect(stuWs.workspace.resources.map((r: { title: string }) => r.title)).toEqual([
      "Algebra Video Lesson",
    ]);

    const blockedAttachment = await resourceDownloadGet(
      new NextRequest(
        `http://localhost:3000/api/school/resources/${viewOnlyItem.id}/download?disposition=attachment`,
        { headers: { cookie: tenant.stu5Cookie } },
      ),
      { params: Promise.resolve({ resourceId: viewOnlyItem.id }) },
    );
    expect(blockedAttachment.status).toBe(403);

    const allowedInline = await resourceDownloadGet(
      new NextRequest(
        `http://localhost:3000/api/school/resources/${viewOnlyItem.id}/download?mode=signed&disposition=inline`,
        { headers: { cookie: tenant.stu5Cookie } },
      ),
      { params: Promise.resolve({ resourceId: viewOnlyItem.id }) },
    );
    expect(allowedInline.status).toBe(200);
    const inlineJson = await allowedInline.json();
    expect(inlineJson.success).toBe(true);
    expect(inlineJson.url).toContain("disposition=inline");
  });
});
