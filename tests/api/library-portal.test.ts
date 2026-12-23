import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  GET as LIB_GET,
  POST as LIB_POST,
} from "@/app/api/school/library-portal/route";
import { POST as LIB_UPLOAD } from "@/app/api/school/library-portal/upload/route";
import { GET as LIB_ASSET } from "@/app/api/school/library-portal/asset/route";
import { authRepository } from "@/server/auth/auth-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { platformRepository } from "@/server/platform/platform-repository";
import { computeLateFinePaise } from "@/server/school/library-portal-service";
import { libraryStore } from "@/server/school/library-store";
import { hashPassword } from "@/server/security/crypto";

function makeReq(
  url: string,
  options: { method?: string; cookie?: string; body?: unknown; formData?: FormData } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.formData
      ? options.formData
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });
}

async function seedTenant(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Library School ${unique}`,
      slug: `lib-${unique.toLowerCase()}`,
      code: `LB-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `lb-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Kavita ${tag}`,
    email: `lb-t-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9197${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Student ${tag}`,
    email: `lb-s-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9196${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const parentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Parent ${tag}`,
    email: `lb-p-${unique.toLowerCase()}@scholonix.example`,
    phone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
    password,
    role: "PARENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const driverUser = await platformRepository.createSchoolUser(school.id, {
    name: `Driver ${tag}`,
    email: `lb-d-${unique.toLowerCase()}@scholonix.example`,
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
    admin,
    teacherUser,
    adminCookie: await cookieFor(admin),
    teacherCookie: await cookieFor(teacherUser),
    studentCookie: await cookieFor(studentUser),
    parentCookie: await cookieFor(parentUser),
    driverCookie: await cookieFor(driverUser),
  };
}

describe("Library Portal API — RBAC, Storage, Fines & Tenant Isolation", () => {
  it("keeps teachers/students/parents read-only, denies drivers, syncs with libraryStore, and isolates tenants", async () => {
    const a = await seedTenant("Alpha");
    const b = await seedTenant("Beta");

    const nowIso = new Date().toISOString();
    const bookId = `book-${randomBytes(4).toString("hex")}`;
    await libraryStore.saveState(a.school.id, (cur) => ({
      ...cur,
      categories: [
        {
          id: "cat-fic",
          schoolId: a.school.id,
          code: "FIC",
          name: "Fiction",
          description: "Novels & stories",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      books: [
        {
          id: bookId,
          schoolId: a.school.id,
          accessionCode: "ACC-00001",
          isbn: "978-0062315007",
          title: "The Alchemist",
          author: "Paulo Coelho",
          publisher: "HarperOne",
          categoryId: "cat-fic",
          categoryName: "Fiction",
          shelfLocation: "S-04",
          rackLocation: "A-12",
          totalCopies: 6,
          availableCopies: 5,
          issuedCopies: 1,
          year: 2014,
          language: "English",
          bookType: "Fiction",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      members: [
        {
          id: "mem-t1",
          schoolId: a.school.id,
          cardNumber: "LIB-2026-0001",
          memberType: "TEACHER",
          linkedProfileId: null,
          memberName: a.teacherUser.name,
          memberCode: "TCH-001",
          departmentOrClass: "Academic",
          maxBooksAllowed: 5,
          activeIssuedCount: 1,
          status: "ACTIVE",
          joinedAt: "2026-04-01",
          updatedAt: nowIso,
        },
      ],
      circulations: [
        {
          id: "cir-1",
          schoolId: a.school.id,
          circulationRef: "CIR-2026-0001",
          bookId,
          bookTitle: "The Alchemist",
          accessionCode: "ACC-00001",
          categoryName: "Fiction",
          memberId: "mem-t1",
          memberCardNumber: "LIB-2026-0001",
          memberName: a.teacherUser.name,
          memberType: "TEACHER",
          memberSubLabel: "Academic",
          issueDate: "2026-01-01",
          dueDate: "2026-01-15",
          returnDate: null,
          status: "OVERDUE",
          overdueDays: 5,
          returnCondition: null,
          remarks: null,
          issuedByUserId: a.admin.id,
          issuedByName: a.admin.name,
          returnedByUserId: null,
          returnedByName: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
    }));

    // 1. Unauthenticated -> 401
    expect(
      (await LIB_GET(makeReq("http://localhost:3000/api/school/library-portal"))).status,
    ).toBe(401);

    // 2. Driver -> 403
    expect(
      (
        await LIB_GET(
          makeReq("http://localhost:3000/api/school/library-portal", { cookie: a.driverCookie }),
        )
      ).status,
    ).toBe(403);

    // 3. Teacher, Student, Parent -> 200 read-only
    for (const cookie of [a.teacherCookie, a.studentCookie, a.parentCookie]) {
      const r = await LIB_GET(
        makeReq("http://localhost:3000/api/school/library-portal?view=browse", { cookie }),
      );
      expect(r.status).toBe(200);
      const j = await r.json();
      expect(j.canManageLibrary).toBe(false);
      expect(j.books).toHaveLength(1);
      expect(j.books[0].title).toBe("The Alchemist");
    }

    // 4. Teacher sees own overdue loan & exact minor-unit fine (>0 paise)
    const tLoansRes = await LIB_GET(
      makeReq("http://localhost:3000/api/school/library-portal?view=loans&loanTab=overdue", {
        cookie: a.teacherCookie,
      }),
    );
    expect(tLoansRes.status).toBe(200);
    const tLoans = await tLoansRes.json();
    expect(tLoans.loanCounts.overdue).toBe(1);
    expect(tLoans.mySummary.unpaidFinesPaise).toBeGreaterThan(0);

    // 5. Teacher, Student, Parent, Driver cannot write -> 403
    for (const cookie of [a.teacherCookie, a.studentCookie, a.parentCookie, a.driverCookie]) {
      const denied = await LIB_POST(
        makeReq("http://localhost:3000/api/school/library-portal", {
          method: "POST",
          cookie,
          body: {
            action: "CREATE_REQUEST",
            bookTitle: "Clean Code",
            author: "Robert Martin",
            category: "Computer Science",
            reason: "Workshop reference",
          },
        }),
      );
      expect(denied.status).toBe(403);
    }

    // 6. Admin creates & approves book request -> 200
    const reqCreate = await LIB_POST(
      makeReq("http://localhost:3000/api/school/library-portal", {
        method: "POST",
        cookie: a.adminCookie,
        body: {
          action: "CREATE_REQUEST",
          bookTitle: "Clean Code",
          author: "Robert Martin",
          category: "Computer Science",
          reason: "Senior CS lab reference",
          requestedForUserId: a.teacherUser.id,
          requestedForName: a.teacherUser.name,
        },
      }),
    );
    expect(reqCreate.status).toBe(200);
    const createdJson = await reqCreate.json();
    expect(createdJson.request.status).toBe("pending");

    const reqReview = await LIB_POST(
      makeReq("http://localhost:3000/api/school/library-portal", {
        method: "POST",
        cookie: a.adminCookie,
        body: {
          action: "REVIEW_REQUEST",
          requestId: createdJson.request.id,
          decision: "approved",
          remarks: "Added to Teachers Reference shelf.",
        },
      }),
    );
    expect(reqReview.status).toBe(200);
    expect((await reqReview.json()).request.status).toBe("approved");

    // 7. Admin uploads book cover via pluggable storage; teacher cannot upload (403)
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    ]);
    const tUploadForm = new FormData();
    tUploadForm.append("bookId", bookId);
    tUploadForm.append("kind", "cover");
    tUploadForm.append("file", new File([pngBytes], "cover.png", { type: "image/png" }));
    expect(
      (
        await LIB_UPLOAD(
          makeReq("http://localhost:3000/api/school/library-portal/upload", {
            method: "POST",
            cookie: a.teacherCookie,
            formData: tUploadForm,
          }),
        )
      ).status,
    ).toBe(403);

    const aUploadForm = new FormData();
    aUploadForm.append("bookId", bookId);
    aUploadForm.append("kind", "cover");
    aUploadForm.append("file", new File([pngBytes], "cover.png", { type: "image/png" }));
    const upRes = await LIB_UPLOAD(
      makeReq("http://localhost:3000/api/school/library-portal/upload", {
        method: "POST",
        cookie: a.adminCookie,
        formData: aUploadForm,
      }),
    );
    expect(upRes.status).toBe(201);
    const upJson = await upRes.json();
    expect(upJson.asset.storageProvider).toBe("memory");

    // 8. Teacher can read cover (200); School B cross-tenant blocked (403)
    const assetUrl = `http://localhost:3000${upJson.asset.previewUrl}`;
    expect((await LIB_ASSET(makeReq(assetUrl, { cookie: a.teacherCookie }))).status).toBe(200);
    expect((await LIB_ASSET(makeReq(assetUrl, { cookie: b.adminCookie }))).status).toBe(403);

    // 9. School B catalog does not see School A book
    const bRes = await LIB_GET(
      makeReq("http://localhost:3000/api/school/library-portal?view=browse", {
        cookie: b.teacherCookie,
      }),
    );
    expect(bRes.status).toBe(200);
    expect((await bRes.json()).books).toHaveLength(0);
  });

  it("enforces exact grace-period & cap paise math, renewed/fines/desk views, and admin-only fine actions", async () => {
    // Exact minor-unit formula checks (₹10/day, 1-day grace, ₹500 max cap)
    expect(computeLateFinePaise(0)).toEqual({ chargeableDays: 0, amountPaise: 0, capped: false });
    expect(computeLateFinePaise(1)).toEqual({ chargeableDays: 0, amountPaise: 0, capped: false });
    expect(computeLateFinePaise(5)).toEqual({ chargeableDays: 4, amountPaise: 4000, capped: false });
    expect(computeLateFinePaise(80)).toEqual({ chargeableDays: 79, amountPaise: 50000, capped: true });

    const a = await seedTenant("Fines");
    const nowIso = new Date().toISOString();
    const bookId = `book-${randomBytes(4).toString("hex")}`;
    await libraryStore.saveState(a.school.id, (cur) => ({
      ...cur,
      books: [
        {
          id: bookId,
          schoolId: a.school.id,
          accessionCode: "ACC-00010",
          isbn: "978-0743273565",
          title: "The Great Gatsby",
          author: "F. Scott Fitzgerald",
          publisher: "Scribner",
          categoryId: "cat-classic",
          categoryName: "Classic",
          shelfLocation: "B-02",
          rackLocation: "R-01",
          totalCopies: 3,
          availableCopies: 2,
          issuedCopies: 1,
          year: 1925,
          language: "English",
          bookType: "Fiction",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      members: [
        {
          id: "mem-t2",
          schoolId: a.school.id,
          cardNumber: "LIB-2026-0002",
          memberType: "TEACHER",
          linkedProfileId: null,
          memberName: a.teacherUser.name,
          memberCode: "TCH-002",
          departmentOrClass: "English",
          maxBooksAllowed: 5,
          activeIssuedCount: 1,
          status: "ACTIVE",
          joinedAt: "2026-04-01",
          updatedAt: nowIso,
        },
      ],
      circulations: [
        {
          id: "cir-renewed",
          schoolId: a.school.id,
          circulationRef: "CIR-2026-0010",
          bookId,
          bookTitle: "The Great Gatsby",
          accessionCode: "ACC-00010",
          categoryName: "Classic",
          memberId: "mem-t2",
          memberCardNumber: "LIB-2026-0002",
          memberName: a.teacherUser.name,
          memberType: "TEACHER",
          memberSubLabel: "English",
          issueDate: "2026-01-01",
          dueDate: "2026-01-15",
          returnDate: null,
          status: "OVERDUE",
          overdueDays: 5,
          returnCondition: null,
          remarks: null,
          issuedByUserId: a.admin.id,
          issuedByName: a.admin.name,
          returnedByUserId: null,
          returnedByName: null,
          renewalCount: 1,
          maxRenewals: 2,
          renewalStatus: "Approved",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
    }));

    // Teacher sees renewed tab & pending fine capped at ₹500 (50000 paise)
    const renewedRes = await LIB_GET(
      makeReq("http://localhost:3000/api/school/library-portal?view=loans&loanTab=renewed&loanSearch=Gatsby", {
        cookie: a.teacherCookie,
      }),
    );
    expect(renewedRes.status).toBe(200);
    const renewedJson = await renewedRes.json();
    expect(renewedJson.loanCounts.renewed).toBe(1);
    expect(renewedJson.loans).toHaveLength(1);
    expect(renewedJson.finePolicy.gracePeriodDays).toBe(1);
    expect(renewedJson.finePolicy.maxLateCapPaise).toBe(50000);
    expect(renewedJson.fineCounts.pending).toBe(1);
    expect(renewedJson.fineSummary.totalOutstandingPaise).toBe(50000);

    // Desk summary endpoint accessible read-only for Teacher
    const deskRes = await LIB_GET(
      makeReq("http://localhost:3000/api/school/library-portal?view=desk", {
        cookie: a.teacherCookie,
      }),
    );
    expect(deskRes.status).toBe(200);
    expect((await deskRes.json()).deskSummary.overdueLoans).toBe(1);

    // Teacher blocked (403) from UPDATE_FINE_POLICY & RECORD_FINE_PAYMENT
    expect(
      (
        await LIB_POST(
          makeReq("http://localhost:3000/api/school/library-portal", {
            method: "POST",
            cookie: a.teacherCookie,
            body: { action: "UPDATE_FINE_POLICY", gracePeriodDays: 3 },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await LIB_POST(
          makeReq("http://localhost:3000/api/school/library-portal", {
            method: "POST",
            cookie: a.teacherCookie,
            body: {
              action: "RECORD_FINE_PAYMENT",
              loanId: "cir-renewed",
              paidAmountPaise: 50000,
              paymentMethod: "UPI",
              paymentRef: "TXN-12345",
            },
          }),
        )
      ).status,
    ).toBe(403);

    // Admin updates fine policy & records full fine payment
    const policyRes = await LIB_POST(
      makeReq("http://localhost:3000/api/school/library-portal", {
        method: "POST",
        cookie: a.adminCookie,
        body: { action: "UPDATE_FINE_POLICY", gracePeriodDays: 2 },
      }),
    );
    expect(policyRes.status).toBe(200);
    expect((await policyRes.json()).finePolicy.gracePeriodDays).toBe(2);

    const payRes = await LIB_POST(
      makeReq("http://localhost:3000/api/school/library-portal", {
        method: "POST",
        cookie: a.adminCookie,
        body: {
          action: "RECORD_FINE_PAYMENT",
          loanId: "cir-renewed",
          paidAmountPaise: 50000,
          paymentMethod: "UPI (GPay)",
          paymentRef: "TXN-88492014",
        },
      }),
    );
    expect(payRes.status).toBe(200);
    expect((await payRes.json()).finePaid).toBe(true);

    // Teacher now sees fine under Paid tab with receipt ref & zero outstanding
    const paidRes = await LIB_GET(
      makeReq("http://localhost:3000/api/school/library-portal?view=fines&fineTab=paid", {
        cookie: a.teacherCookie,
      }),
    );
    expect(paidRes.status).toBe(200);
    const paidJson = await paidRes.json();
    expect(paidJson.fineCounts.paid).toBe(1);
    expect(paidJson.fineSummary.totalOutstandingPaise).toBe(0);
    expect(paidJson.fines[0].paymentRef).toBe("TXN-88492014");
    expect(paidJson.finePolicy.gracePeriodDays).toBe(2);
  });
});
