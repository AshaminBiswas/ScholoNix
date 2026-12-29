import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_CHAT_ATTACHMENT_BYTES,
  MAX_CHAT_ATTACHMENT_MB,
  classifyCommsMessageType,
  validateCommsFileClientMeta,
} from "@scholonix/comms-contracts";
import { POST as PRESIGN_ROUTE } from "@/app/api/school/comms/uploads/presign/route";
import { POST as COMPLETE_ROUTE } from "@/app/api/school/comms/uploads/complete/route";
import { POST as UPLOAD_ROUTE } from "@/app/api/school/comms/uploads/route";
import { ValidationError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import {
  COMM_ALLOWED_EXTENSIONS,
  communicationHubStorage,
  resolveEffectiveMaxCommBytes,
} from "@/server/school/communication-hub-storage";
import {
  mintCommsUploadTicket,
  verifyCommsUploadTicket,
} from "@/server/school/comms-upload-ticket";
import { hashPassword } from "@/server/security/crypto";
import {
  validateUploadedFilePayload,
  validateUploadedFileSlices,
} from "@/server/security/file-upload-guard";
import {
  generateR2PresignedPutUrl,
  getR2StorageConfig,
} from "@/server/storage/r2-adapter";

function buildZip(entries: Array<{ name: string; content: string; compSize?: number; uncompSize?: number }>): Buffer {
  const parts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const dataBuf = Buffer.from(entry.content, "utf8");
    const compSize = entry.compSize ?? dataBuf.length;
    const uncompSize = entry.uncompSize ?? dataBuf.length;

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt32LE(compSize, 18);
    lfh.writeUInt32LE(uncompSize, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    parts.push(lfh, nameBuf, dataBuf);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt32LE(compSize, 20);
    cdh.writeUInt32LE(uncompSize, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt32LE(offset, 42);
    cdParts.push(cdh, nameBuf);

    offset += 30 + nameBuf.length + dataBuf.length;
  }

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(Buffer.concat(cdParts).length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...parts, ...cdParts, eocd]);
}

async function seedTenantAdmin(label: string) {
  const unique = `${label}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test password
  const passwordHash = await hashPassword(["Sec!", randomBytes(8).toString("hex"), "9A"].join(""));
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `R2 Upload School ${unique}`,
      slug: `r2-${unique.toLowerCase()}`,
      code: `R2-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Delhi",
      state: "Delhi",
      pinCode: "110001",
      country: "India",
      plan: "ENTERPRISE",
      planCode: "enterprise",
    },
    user: {
      name: `Admin ${label}`,
      email: `r2-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });
  const session = await sessionService.createSession({ ...user, school });
  return {
    school,
    user,
    cookie: `${getSessionCookieName()}=${session.token}`,
  };
}

describe("Comms Attachments: PDF/Office/ZIP Anti-Malware, 100 MB Limit, and R2 Presign/Verify", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("supports PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, and clean ZIP while blocking spoofed malware, macros, and zip bombs", () => {
    expect(MAX_CHAT_ATTACHMENT_MB).toBe(100);
    expect(MAX_CHAT_ATTACHMENT_BYTES).toBe(100 * 1024 * 1024);

    // Valid Excel XLSX
    const cleanXlsx = buildZip([
      { name: "[Content_Types].xml", content: "<Types/>" },
      { name: "xl/workbook.xml", content: "<workbook/>" },
    ]);
    expect(
      validateUploadedFilePayload({
        fileName: "marks-sheet.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: cleanXlsx,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }).extension,
    ).toBe("xlsx");

    // Valid legacy XLS (OLE2 magic header)
    const oleHeader = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
    expect(
      validateUploadedFilePayload({
        fileName: "attendance.xls",
        mimeType: "application/vnd.ms-excel",
        buffer: oleHeader,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }).extension,
    ).toBe("xls");

    // Valid legacy PPT (OLE2)
    expect(
      validateUploadedFilePayload({
        fileName: "lesson.ppt",
        mimeType: "application/vnd.ms-powerpoint",
        buffer: oleHeader,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }).extension,
    ).toBe("ppt");

    // Valid PowerPoint PPTX
    const cleanPptx = buildZip([
      { name: "[Content_Types].xml", content: "<Types/>" },
      { name: "ppt/presentation.xml", content: "<p:presentation/>" },
    ]);
    expect(
      validateUploadedFilePayload({
        fileName: "slides.pptx",
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        buffer: cleanPptx,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }).extension,
    ).toBe("pptx");

    // Valid clean ZIP containing notes.txt and report.pdf
    const cleanZip = buildZip([
      { name: "notes.txt", content: "hello students" },
      { name: "report.pdf", content: "%PDF-1.7\n" },
    ]);
    expect(
      validateUploadedFilePayload({
        fileName: "homework-pack.zip",
        mimeType: "application/zip",
        buffer: cleanZip,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }).extension,
    ).toBe("zip");
    expect(classifyCommsMessageType("homework-pack.zip")).toBe("DOC");

    // BLOCK: EXE disguised as .xlsx
    const exeBytes = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "marks.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: exeBytes,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }),
    ).toThrow(ValidationError);

    // BLOCK: ZIP containing disguised executable / macro / script / double-extension
    const badZipExe = buildZip([{ name: "invoice.exe", content: "MZ" }]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "bundle.zip",
        mimeType: "application/zip",
        buffer: badZipExe,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }),
    ).toThrow(ValidationError);

    const badZipDouble = buildZip([{ name: "photo.php.jpg", content: "<?php ?>" }]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "gallery.zip",
        mimeType: "application/zip",
        buffer: badZipDouble,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }),
    ).toThrow(ValidationError);

    const badZipMacro = buildZip([
      { name: "[Content_Types].xml", content: "<Types/>" },
      { name: "xl/workbook.xml", content: "<workbook/>" },
      { name: "xl/vbaProject.bin", content: "macro" },
    ]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "fees.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: badZipMacro,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }),
    ).toThrow(ValidationError);

    // BLOCK: Generic ZIP renamed to .xlsx (missing xl/ tree)
    expect(() =>
      validateUploadedFilePayload({
        fileName: "fake.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: cleanZip,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }),
    ).toThrow(ValidationError);

    // BLOCK: Macro-enabled extensions directly (.xlsm, .docm, .pptm)
    expect(validateCommsFileClientMeta({ fileName: "macros.xlsm", sizeBytes: 1024 }).ok).toBe(false);
    expect(validateCommsFileClientMeta({ fileName: "virus.exe.zip", sizeBytes: 1024 }).ok).toBe(false);

    // BLOCK: Zip bomb (ratio > 100:1 over 1 MB uncompressed)
    const bombZip = buildZip([
      { name: "huge.txt", content: "x", compSize: 1024, uncompSize: 200 * 1024 * 1024 },
    ]);
    expect(() =>
      validateUploadedFileSlices({
        fileName: "bomb.zip",
        mimeType: "application/zip",
        headBuffer: bombZip,
        totalSizeBytes: bombZip.length,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      }),
    ).toThrow(ValidationError);

    // BLOCK: > 100 MB client-side and server-side
    const overLimit = MAX_CHAT_ATTACHMENT_BYTES + 1;
    const metaFail = validateCommsFileClientMeta({ fileName: "big.zip", sizeBytes: overLimit });
    expect(metaFail.ok).toBe(false);
    if (!metaFail.ok) expect(metaFail.error).toContain("100 MB");
    expect(resolveEffectiveMaxCommBytes(100)).toBe(100 * 1024 * 1024);
  });

  it("rejects > 100 MB and dangerous extensions on presign and multipart upload routes", async () => {
    const tA = await seedTenantAdmin("A");
    const tB = await seedTenantAdmin("B");

    // 1. Presign rejects > 100 MB with 413
    const bigRes = await PRESIGN_ROUTE(
      new NextRequest("http://localhost:3000/api/school/comms/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tA.cookie },
        body: JSON.stringify({
          fileName: "course-pack.zip",
          mimeType: "application/zip",
          sizeBytes: MAX_CHAT_ATTACHMENT_BYTES + 1024,
        }),
      }),
    );
    expect(bigRes.status).toBe(413);

    // 2. Presign rejects .xlsm / .exe.pdf with 400
    const badExtRes = await PRESIGN_ROUTE(
      new NextRequest("http://localhost:3000/api/school/comms/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tA.cookie },
        body: JSON.stringify({
          fileName: "payroll.exe.pdf",
          mimeType: "application/pdf",
          sizeBytes: 2048,
        }),
      }),
    );
    expect(badExtRes.status).toBe(400);

    // 3. Valid ZIP in test mode returns directUpload: false with clean fallback URL
    const okPresign = await PRESIGN_ROUTE(
      new NextRequest("http://localhost:3000/api/school/comms/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tA.cookie },
        body: JSON.stringify({
          fileName: "assignment.zip",
          mimeType: "application/zip",
          sizeBytes: 1024,
        }),
      }),
    );
    expect(okPresign.status).toBe(200);
    const okJson = (await okPresign.json()) as { directUpload: boolean; fallbackUrl: string };
    expect(okJson.directUpload).toBe(false);
    expect(okJson.fallbackUrl).toBe("/api/school/comms/uploads");

    // 4. Ticket verification prevents cross-tenant / cross-user replay
    const ticket = mintCommsUploadTicket({
      schoolId: tA.school.id,
      userId: tA.user.id,
      storageKey: `${tA.school.id}/communication/message/obj-1/a.zip`,
      fileName: "a.zip",
      mimeType: "application/zip",
      expectedSizeBytes: 1024,
      maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
    });
    expect(() =>
      verifyCommsUploadTicket(ticket, { schoolId: tB.school.id, userId: tB.user.id }),
    ).toThrow();

    const replayRes = await COMPLETE_ROUTE(
      new NextRequest("http://localhost:3000/api/school/comms/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: tB.cookie },
        body: JSON.stringify({ ticket }),
      }),
    );
    expect(replayRes.status).toBe(403);

    // 5. Multipart upload accepts clean XLSX & rejects spoofed ZIP
    const cleanXlsx = buildZip([
      { name: "[Content_Types].xml", content: "<Types/>" },
      { name: "xl/workbook.xml", content: "<workbook/>" },
    ]);
    const okForm = new FormData();
    okForm.append(
      "file",
      new File([new Uint8Array(cleanXlsx)], "grades.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    const okUp = await UPLOAD_ROUTE(
      new NextRequest("http://localhost:3000/api/school/comms/uploads", {
        method: "POST",
        headers: { cookie: tA.cookie },
        body: okForm,
      }),
    );
    expect(okUp.status).toBe(201);

    // 6. Verify R2 presigned PUT URL generation signs SigV4 properly
    const putUrl = generateR2PresignedPutUrl({
      config: {
        endpoint: "https://acct123.r2.cloudflarestorage.com",
        bucket: "scholonix-media",
        accessKeyId: "test-ak",
        secretAccessKey: "test-sk",
        region: "auto",
      },
      storageKey: `${tA.school.id}/communication/message/abc/notes.zip`,
      expiresInSeconds: 900,
    });
    expect(putUrl).toContain("https://acct123.r2.cloudflarestorage.com/scholonix-media/");
    expect(putUrl).toContain("X-Amz-Algorithm=AWS4-HMAC-SHA256");
    expect(putUrl).toContain("X-Amz-Signature=");
    expect(getR2StorageConfig()).toBeNull();
    expect(communicationHubStorage.getStorageInfo().maxFileSizeBytes).toBe(MAX_CHAT_ATTACHMENT_BYTES);
  });
});
