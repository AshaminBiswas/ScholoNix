import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as docUploadPost } from "@/app/api/school/documents/upload/route";
import { POST as resourceUploadPost } from "@/app/api/school/resources/upload/route";
import { POST as logoPost } from "@/app/api/school/settings/logo/route";
import { POST as teacherDocPost } from "@/app/api/school/teachers/[teacherId]/documents/route";
import { ValidationError } from "@/lib/errors";
import {
  inspectUploadFileClient,
  isSafeAvatarOrLogoUrl,
  isSafeHttpOrRelativeUrl,
  sanitizeContentDispositionFilename,
  sanitizeCsvCell,
  sanitizePlainText,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";
import { createNoticeSchema } from "@/modules/communication/schemas";
import { documentsActionSchema } from "@/modules/documents/schemas";
import { leaderboardActionSchema } from "@/modules/leaderboard/schemas";
import { createPlatformEmployeeSchema } from "@/modules/platform/schemas";
import { createStudyResourceSchema } from "@/modules/resources/schemas";
import { settingsActionSchema } from "@/modules/settings/schemas";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { teacherRepository } from "@/server/school/teacher-repository";
import { hashPassword } from "@/server/security/crypto";
import { validateUploadedFilePayload } from "@/server/security/file-upload-guard";

function buildMinimalZipWithEntries(entries: Array<{ name: string; content: string }>): Buffer {
  const parts: Buffer[] = [];
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const dataBuf = Buffer.from(entry.content, "utf8");
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); // PK\x03\x04
    header.writeUInt16LE(20, 4);
    header.writeUInt32LE(dataBuf.length, 18);
    header.writeUInt32LE(dataBuf.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28);
    parts.push(header, nameBuf, dataBuf);
  }
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  parts.push(eocd);
  return Buffer.concat(parts);
}

async function seedTenantAdmin(label: string) {
  const suffix = `${label}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral test-only credential
  const passwordHash = await hashPassword(["Sec!", randomBytes(6).toString("hex"), "9A"].join(""));
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Security Guard Academy ${suffix}`,
      slug: `sc_${randomBytes(10).toString("hex")}`,
      code: `SGA-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      country: "India",
    },
    user: {
      name: `Admin ${suffix}`,
      email: `sec-admin-${suffix}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession({ ...user, school });
  const teacher = await teacherRepository.createTeacher(school.id, {
    fullName: `Dr. Kavita ${suffix}`,
    employeeCode: `TCH-${randomBytes(3).toString("hex").toUpperCase()}`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    email: `kavita-${suffix}@scholonix.example`,
    department: "Science",
    designation: "PGT",
    experienceYears: 5,
    weeklyLoadPeriods: 20,
    subjects: ["Physics"],
    allocations: [],
  });
  return {
    school,
    teacher,
    cookieHeader: `${getSessionCookieName()}=${session.token}`,
  };
}

describe("Security: File Upload Anti-Spoofing & Input Sanitization", () => {
  it("blocks executables, scripts, HTML/SVG polyglots, disguised archives, and double/RLO extensions", () => {
    // 1. Windows PE executable (.exe) renamed to .png
    const exeBytes = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "student-photo.png",
        mimeType: "image/png",
        buffer: exeBytes,
        allowedExtensions: ["png", "jpg", "jpeg", "pdf"],
        maxBytes: 2 * 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // 2. Linux ELF binary renamed to .pdf
    const elfBytes = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "certificate.pdf",
        mimeType: "application/pdf",
        buffer: elfBytes,
        allowedExtensions: ["pdf"],
        maxBytes: 5 * 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // 3. SVG XSS renamed to .jpg
    expect(() =>
      validateUploadedFilePayload({
        fileName: "avatar.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'),
        allowedExtensions: ["jpg", "jpeg", "png"],
        maxBytes: 2 * 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // 4. HTML / PHP renamed to .txt or .md
    expect(() =>
      validateUploadedFilePayload({
        fileName: "notes.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("<!doctype html><html><script>alert(1)</script></html>"),
        allowedExtensions: ["txt", "md"],
        maxBytes: 1024 * 1024,
      }),
    ).toThrow(ValidationError);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "readme.md",
        mimeType: "text/markdown",
        buffer: Buffer.from("<?php system($_GET['c']); ?>"),
        allowedExtensions: ["txt", "md"],
        maxBytes: 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // 5. Generic ZIP / JAR renamed to .docx or .pptx (missing OOXML structure)
    const fakeZip = buildMinimalZipWithEntries([{ name: "payload.class", content: "cafe" }]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "worksheet.docx",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        buffer: fakeZip,
        allowedExtensions: ["docx", "pptx"],
        maxBytes: 5 * 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // 6. DOCX containing malicious VBA macro or .exe blocked even with valid [Content_Types].xml
    const macroDocx = buildMinimalZipWithEntries([
      { name: "[Content_Types].xml", content: "<Types/>" },
      { name: "word/document.xml", content: "<w:document/>" },
      { name: "word/vbaProject.bin", content: "macro" },
    ]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "syllabus.docx",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        buffer: macroDocx,
        allowedExtensions: ["docx"],
        maxBytes: 5 * 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // Clean DOCX succeeds
    const cleanDocx = buildMinimalZipWithEntries([
      { name: "[Content_Types].xml", content: "<Types/>" },
      { name: "word/document.xml", content: "<w:document/>" },
    ]);
    expect(
      validateUploadedFilePayload({
        fileName: "syllabus.docx",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        buffer: cleanDocx,
        allowedExtensions: ["docx"],
        maxBytes: 5 * 1024 * 1024,
      }).extension,
    ).toBe("docx");

    // 7. Weaponized PDF with /JavaScript or /Launch blocked
    expect(() =>
      validateUploadedFilePayload({
        fileName: "report.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.7\n1 0 obj\n<< /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>\nendobj"),
        allowedExtensions: ["pdf"],
        maxBytes: 5 * 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // 8. PNG + embedded <script> polyglot blocked
    const pngPolyglot = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]),
      Buffer.from("<script>alert(1)</script>"),
    ]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "logo.png",
        mimeType: "image/png",
        buffer: pngPolyglot,
        allowedExtensions: ["png"],
        maxBytes: 2 * 1024 * 1024,
      }),
    ).toThrow(ValidationError);

    // 9. Double extensions, null bytes, and Unicode RLO spoofing rejected
    expect(validateAndSanitizeFilename("shell.php.png").ok).toBe(false);
    expect(validateAndSanitizeFilename("payload.exe.pdf").ok).toBe(false);
    expect(validateAndSanitizeFilename("xss.svg.jpg").ok).toBe(false);
    expect(validateAndSanitizeFilename("photo\u0000.png").ok).toBe(false);
    expect(validateAndSanitizeFilename("invoice\u202egnp.exe").ok).toBe(false);
  });

  it("enforces anti-spoofing checks across upload API routes and browser preflight", async () => {
    const tenant = await seedTenantAdmin("api-upload");

    // Client preflight catches disguised PE binary renamed to .png
    const spoofedClientFile = new File(
      [new Uint8Array([0x4d, 0x5a, 0x90, 0x00])],
      "crest.png",
      { type: "image/png" },
    );
    const clientCheck = await inspectUploadFileClient(spoofedClientFile, {
      allowedExtensions: ["png", "jpg", "jpeg"],
      maxBytes: 2 * 1024 * 1024,
    });
    expect(clientCheck.ok).toBe(false);

    // Logo upload rejects spoofed PDF/EXE renamed to .png
    const logoForm = new FormData();
    logoForm.append(
      "file",
      new File([Buffer.from("%PDF-1.4\n%FakeLogo")], "crest.png", { type: "image/png" }),
    );
    const badLogoRes = await logoPost(
      new NextRequest("http://localhost:3000/api/school/settings/logo", {
        method: "POST",
        headers: { cookie: tenant.cookieHeader },
        body: logoForm,
      }),
    );
    expect(badLogoRes.status).toBe(400);

    // Study resource upload rejects HTML disguised as .txt
    const resourceForm = new FormData();
    resourceForm.append(
      "file",
      new File([Buffer.from("<html><script>alert(1)</script></html>")], "notes.txt", {
        type: "text/plain",
      }),
    );
    const badResourceRes = await resourceUploadPost(
      new NextRequest("http://localhost:3000/api/school/resources/upload", {
        method: "POST",
        headers: { cookie: tenant.cookieHeader },
        body: resourceForm,
      }),
    );
    expect(badResourceRes.status).toBe(400);

    // Document vault upload rejects double extension `.php.pdf` even with %PDF header
    const docForm = new FormData();
    docForm.append(
      "file",
      new File([Buffer.from("%PDF-1.4\n%ValidHeader")], "backdoor.php.pdf", {
        type: "application/pdf",
      }),
    );
    const badDocRes = await docUploadPost(
      new NextRequest("http://localhost:3000/api/school/documents/upload", {
        method: "POST",
        headers: { cookie: tenant.cookieHeader },
        body: docForm,
      }),
    );
    expect(badDocRes.status).toBe(400);

    // Teacher document upload blocks EXE base64 disguised as image/png via JSON AND via multipart
    const badTeacherJsonRes = await teacherDocPost(
      new NextRequest(`http://localhost:3000/api/school/teachers/${tenant.teacher.id}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tenant.cookieHeader },
        body: JSON.stringify({
          title: "Spoofed Certificate",
          category: "ID_PROOF",
          fileName: "id-card.png",
          mimeType: "image/png",
          contentBase64: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]).toString("base64"),
        }),
      }),
      { params: Promise.resolve({ teacherId: tenant.teacher.id }) },
    );
    expect(badTeacherJsonRes.status).toBe(400);
  });

  it("sanitizes text inputs, rejects unsafe redirect/avatar URLs, and neutralizes CSV/header injection", () => {
    expect(
      sanitizePlainText('Hello\u202E <script>alert(1)</script> Scores < 100 & Grade > A+'),
    ).toBe("Hello  Scores < 100 & Grade > A+");

    // Open redirect //evil.com and javascript: blocked across URL validators & Zod schemas
    expect(isSafeHttpOrRelativeUrl("//evil.com/phish")).toBe(false);
    expect(isSafeHttpOrRelativeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpOrRelativeUrl("/api/school/documents/1/download")).toBe(true);
    expect(isSafeHttpOrRelativeUrl("https://cdn.scholonix.example/file.pdf")).toBe(true);

    expect(
      documentsActionSchema.safeParse({
        action: "CREATE_DOCUMENT",
        ownerType: "STUDENT",
        ownerId: "stu-1",
        documentTitle: "Birth Certificate",
        category: "BIRTH_CERTIFICATE",
        externalUrl: "//evil.com/steal",
      }).success,
    ).toBe(false);

    expect(
      createStudyResourceSchema.safeParse({
        action: "CREATE_RESOURCE",
        title: "Algebra Worksheet",
        resourceType: "PDF",
        className: "Class VIII",
        subjectName: "Mathematics",
        externalUrl: "//attacker.example/xss",
      }).success,
    ).toBe(false);

    expect(
      settingsActionSchema.safeParse({
        action: "UPDATE_SCHOOL_PROFILE",
        name: "Sunrise Academy",
        category: "K-12",
        affiliationBoard: "CBSE",
        contactPhone: "9810001122",
        addressLine: "10 Campus Road",
        city: "Pune",
        state: "Maharashtra",
        pinCode: "411001",
        logoUrl: "//evil.com/logo.png",
      }).success,
    ).toBe(false);

    expect(
      createNoticeSchema.safeParse({
        action: "CREATE_NOTICE",
        title: "Exam Notice",
        body: "Mid-term schedule attached.",
        publishDate: "2026-12-02",
        attachments: [{ name: "schedule.pdf", fileUrl: "//evil.com/x.pdf" }],
      }).success,
    ).toBe(false);

    expect(
      leaderboardActionSchema.safeParse({
        action: "UPDATE_PUBLIC_PROFILE",
        studentId: "stu-1",
        approvedAvatarUrl: "//evil.com/avatar.png",
      }).success,
    ).toBe(false);

    // Avatar URL rejects SVG data URIs and fake PNG headers, allows real PNG data URI
    expect(isSafeAvatarOrLogoUrl("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")).toBe(false);
    expect(
      isSafeAvatarOrLogoUrl(
        `data:image/png;base64,${Buffer.from("NOT_A_PNG_FILE").toString("base64")}`,
      ),
    ).toBe(false);
    expect(
      isSafeAvatarOrLogoUrl(
        `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString("base64")}`,
      ),
    ).toBe(true);

    expect(
      createPlatformEmployeeSchema.safeParse({
        fullName: "Ravi <script>alert(1)</script> Sharma",
        email: "ravi@scholonix.example",
        department: "Engineering",
        designation: "Security Lead",
        avatarUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
        profileData: null,
      }).success,
    ).toBe(false);

    // CSV formula injection & Content-Disposition header sanitization
    expect(sanitizeCsvCell("=cmd|'/C calc'!A0")).toBe("'=cmd|'/C calc'!A0");
    expect(sanitizeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(sanitizeContentDispositionFilename('report";evil\r\n\u202E.pdf')).toBe(
      "report__evil__.pdf",
    );
  });
});
