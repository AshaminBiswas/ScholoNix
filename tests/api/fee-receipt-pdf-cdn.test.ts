import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET as RECEIPT_PDF_ROUTE } from "@/app/api/school/fees/receipt/pdf/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { feesService } from "@/server/school/fees-service";
import { studentRepository } from "@/server/school/student-repository";
import { schoolJobsService } from "@/server/jobs/school-jobs";
import { buildPdfArtifactKey, pdfArtifactStore } from "@/server/pdf/artifact-store";
import { generateR2PresignedUrl } from "@/server/storage/r2-adapter";
import { hashPassword } from "@/server/security/crypto";

async function seedTenantAdmin(label: string) {
  const unique = `${label}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test password
  const passwordHash = await hashPassword(["Sec!", randomBytes(8).toString("hex"), "9A"].join(""));
  const { school, user } = await authRepository.createUserWithSchool({
    school: {
      name: `Receipt CDN School ${unique}`,
      slug: `rcpt-${unique.toLowerCase()}`,
      code: `RC-${randomBytes(2).toString("hex").toUpperCase()}`,
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: "302001",
      country: "India",
      plan: "ENTERPRISE",
      planCode: "enterprise",
    },
    user: {
      name: `Principal ${label}`,
      email: `rcpt-${unique.toLowerCase()}@scholonix.example`,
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
    actor: {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      userPhone: user.phone,
      role: user.role,
      schoolId: school.id,
      schoolSlug: school.slug,
      schoolName: school.name,
    },
  };
}

describe("Automatic Fee Receipt PDF Generator & R2/CDN Artifact Cache", () => {
  it("auto-generates receipt PDF on payment, caches on R2/artifact store, versions reversals, and enforces tenant isolation", async () => {
    const tA = await seedTenantAdmin("A");
    const tB = await seedTenantAdmin("B");

    const student = await studentRepository.createStudent(
      tA.school.id,
      {
        userId: tA.user.id,
        userName: tA.user.name,
      },
      {
        studentName: "Aarav Sharma",
        admissionNumber: `ADM-${randomBytes(3).toString("hex").toUpperCase()}`,
        currentGrade: "Class 8",
        currentSection: "A",
        currentAcademicYear: "2026-27",
        guardianName: "Ramesh Sharma",
        guardianPhone: "+919811112233",
        guardianEmail: "ramesh@scholonix.example",
        gender: "Male",
        dateOfBirth: "2012-05-10",
      } as never,
    );

    const headRes = await feesService.applyAction(tA.actor, {
      action: "CREATE_FEE_HEAD",
      name: "Tuition Fee Q1",
      code: "TUIQ1",
      category: "TUITION",
      frequency: "QUARTERLY",
      defaultAmountPaise: 500_000,
    } as never);

    const ws = await feesService.getWorkspace(tA.actor);
    const feeHeadId = headRes.feeHeadId || ws.feeHeads[0]?.id || "";
    expect(feeHeadId).toBeTruthy();

    await feesService.applyAction(tA.actor, {
      action: "ASSIGN_STUDENT_FEE",
      studentId: student.id,
      academicYear: "2026-27",
      feeHeadId,
      amountPaise: 500_000,
      dueDate: "2026-12-31",
    });

    const posted = await feesService.applyAction(tA.actor, {
      action: "RECORD_COUNTER_PAYMENT",
      studentId: student.id,
      feeHeadLabel: "Tuition Fee Q1",
      paymentType: "FULL",
      amountPaise: 500_000,
      paymentDate: "2026-12-29",
      paymentMode: "UPI",
      referenceNo: "UTR412345678901",
      idempotencyKey: `idem-${randomBytes(6).toString("hex")}`,
    });

    expect(posted.receiptNumber).toBeTruthy();
    expect(posted.payment?.id).toBeTruthy();

    // Wait briefly for in-process auto-generation job in test mode
    const jobs = await schoolJobsService.listRecent(tA.actor);
    expect(jobs.some((j) => j.jobType === "FEE_RECEIPT_PDF_GENERATE")).toBe(true);

    // First download (or immediately after job finishes) serves valid PDF bytes
    const reqUrl = `http://localhost:3000/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(posted.receiptNumber!)}`;
    const firstRes = await RECEIPT_PDF_ROUTE(
      new NextRequest(reqUrl, { headers: { cookie: tA.cookie } }),
    );
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers.get("content-type")).toBe("application/pdf");
    const firstSha = firstRes.headers.get("x-pdf-sha256");
    expect(firstSha).toBeTruthy();
    const firstBytes = Buffer.from(await firstRes.arrayBuffer());
    expect(firstBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // Second request is a guaranteed cache HIT with identical SHA-256
    const secondRes = await RECEIPT_PDF_ROUTE(
      new NextRequest(reqUrl, { headers: { cookie: tA.cookie } }),
    );
    expect(secondRes.status).toBe(200);
    expect(secondRes.headers.get("x-pdf-cache")).toBe("HIT");
    expect(secondRes.headers.get("x-pdf-sha256")).toBe(firstSha);

    // JSON metadata mode returns structured CDN download info without double rendering
    const jsonRes = await RECEIPT_PDF_ROUTE(
      new NextRequest(`${reqUrl}&format=json`, { headers: { cookie: tA.cookie } }),
    );
    expect(jsonRes.status).toBe(200);
    const json = (await jsonRes.json()) as {
      success: boolean;
      cacheStatus: string;
      sha256: string;
      downloadUrl: string;
      pageCount: number;
    };
    expect(json.success).toBe(true);
    expect(json.cacheStatus).toBe("HIT");
    expect(json.sha256).toBe(firstSha);
    expect(json.pageCount).toBeGreaterThanOrEqual(1);
    expect(json.downloadUrl).toContain(encodeURIComponent(posted.receiptNumber!));

    // Cross-tenant isolation: Tenant B CANNOT download Tenant A's cached receipt PDF
    const crossRes = await RECEIPT_PDF_ROUTE(
      new NextRequest(reqUrl, { headers: { cookie: tB.cookie } }),
    );
    expect([403, 404]).toContain(crossRes.status);

    // Reversing payment produces a distinct versioned `reversed` PDF artifact
    await feesService.applyAction(tA.actor, {
      action: "REVERSE_PAYMENT",
      paymentId: posted.payment!.id,
      reason: "Duplicate entry test",
    });

    const revRes = await RECEIPT_PDF_ROUTE(
      new NextRequest(reqUrl, { headers: { cookie: tA.cookie } }),
    );
    expect(revRes.status).toBe(200);
    const revSha = revRes.headers.get("x-pdf-sha256");
    expect(revSha).toBeTruthy();
    expect(revSha).not.toBe(firstSha);

    // Verify single-flight dedup when 3 concurrent callers ask for an uncached key
    let renderCalls = 0;
    const key = buildPdfArtifactKey({
      schoolId: tA.school.id,
      documentType: "FEE_RECEIPT",
      entityKey: "SINGLE-FLIGHT-TEST",
      versionTag: "v1",
    });
    expect(key).toBe(`${tA.school.id}/pdf-artifacts/fee_receipt/SINGLE-FLIGHT-TEST-v1.pdf`);

    const makeResult = async () => {
      renderCalls += 1;
      await new Promise((r) => setTimeout(r, 30));
      return {
        buffer: Buffer.from("%PDF-1.7\n%single-flight\n"),
        filename: "sf.pdf",
        pageCount: 1,
        documentType: "FEE_RECEIPT" as const,
        auditEntityType: "FeePayment",
        auditEntityId: "sf-1",
      };
    };
    const [a, b, c] = await Promise.all([
      pdfArtifactStore.getOrCreateArtifact({
        schoolId: tA.school.id,
        documentType: "FEE_RECEIPT",
        entityKey: "SINGLE-FLIGHT-TEST",
        generate: makeResult,
      }),
      pdfArtifactStore.getOrCreateArtifact({
        schoolId: tA.school.id,
        documentType: "FEE_RECEIPT",
        entityKey: "SINGLE-FLIGHT-TEST",
        generate: makeResult,
      }),
      pdfArtifactStore.getOrCreateArtifact({
        schoolId: tA.school.id,
        documentType: "FEE_RECEIPT",
        entityKey: "SINGLE-FLIGHT-TEST",
        generate: makeResult,
      }),
    ]);
    expect(renderCalls).toBe(1);
    expect(a.sha256).toBe(b.sha256);
    expect(b.sha256).toBe(c.sha256);

    // Verify R2 Presigned GET URL generates valid private attachment download URL
    const signed = generateR2PresignedUrl({
      config: {
        endpoint: "https://acct.r2.cloudflarestorage.com",
        bucket: "scholonix-video-audio",
        accessKeyId: "test-ak",
        secretAccessKey: "test-sk",
        region: "auto",
      },
      storageKey: key,
      options: { expiresInSeconds: 300, disposition: "attachment", downloadFilename: "receipt.pdf" },
    });
    expect(signed).toContain("response-content-disposition=attachment");
    expect(signed).toContain("X-Amz-Signature=");

    vi.restoreAllMocks();
  });
});
