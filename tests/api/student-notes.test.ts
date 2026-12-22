import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  DELETE as NOTES_DELETE,
  GET as NOTES_GET,
  PATCH as NOTES_PATCH,
  POST as NOTES_POST,
} from "@/app/api/school/student-notes/route";
import { POST as NOTES_UPLOAD } from "@/app/api/school/student-notes/upload/route";
import { GET as NOTES_ASSET } from "@/app/api/school/student-notes/asset/route";
import { POST as teachersPost } from "@/app/api/school/teachers/route";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { getSessionCookieName, sessionService } from "@/server/auth/session-service";
import { hashPassword } from "@/server/security/crypto";
import { studentRepository } from "@/server/school/student-repository";

function makeReq(
  url: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
    formData?: FormData;
  } = {},
): NextRequest {
  const headers = new Headers();
  if (options.cookie) {
    headers.set("cookie", options.cookie);
  }
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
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

async function seedTenantWithUsers(tag: string) {
  const unique = `${tag}-${Date.now()}-${randomBytes(3).toString("hex")}`;
  // gitleaks:allow — ephemeral randomized test credential
  const password = ["Sec", randomBytes(8).toString("hex"), "9!"].join("");
  const passwordHash = await hashPassword(password);

  const { school, user: admin } = await authRepository.createUserWithSchool({
    school: {
      name: `Notes School ${unique}`,
      slug: `notes-${unique.toLowerCase()}`,
      code: `SN-${randomBytes(2).toString("hex").toUpperCase()}`,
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
      email: `sn-admin-${unique.toLowerCase()}@scholonix.example`,
      phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
      passwordHash,
      role: "SCHOOL_ADMIN",
      phoneVerified: true,
      emailVerified: true,
    },
  });

  const teacherEmail = `sn-t-${unique.toLowerCase()}@scholonix.example`;
  const teacherPhone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
  const teacherUser = await platformRepository.createSchoolUser(school.id, {
    name: `Ms. Teacher ${tag}`,
    email: teacherEmail,
    phone: teacherPhone,
    password,
    role: "TEACHER",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const studentEmail = `sn-stu-${unique.toLowerCase()}@scholonix.example`;
  const studentPhone = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
  const studentUser = await platformRepository.createSchoolUser(school.id, {
    name: `Aarav Student ${tag}`,
    email: studentEmail,
    phone: studentPhone,
    password,
    role: "STUDENT",
    status: "ACTIVE",
    emailVerified: true,
    phoneVerified: true,
  });

  const cookieName = getSessionCookieName();
  const adminCookie = `${cookieName}=${(await sessionService.createSession({ ...admin, school })).token}`;
  const teacherCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(teacherUser.id))!, school })).token}`;
  const studentCookie = `${cookieName}=${(await sessionService.createSession({ ...(await authRepository.findUserById(studentUser.id))!, school })).token}`;

  await teachersPost(
    new NextRequest("http://localhost:3000/api/school/teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        employeeCode: `EMP-SN-${randomBytes(2).toString("hex").toUpperCase()}`,
        fullName: `Ms. Teacher ${tag}`,
        phone: teacherPhone,
        email: teacherEmail,
        department: "Mathematics",
        designation: "Senior Teacher",
        subjects: ["Mathematics"],
        allocations: [
          {
            className: "Class 10",
            sectionName: "A",
            subjectName: "Mathematics",
            isClassTeacher: true,
            weeklyPeriods: 6,
          },
        ],
      }),
    }),
  );

  const student = await studentRepository.createStudent(
    school.id,
    { userId: admin.id, userName: admin.name },
    {
      studentName: `Aarav Student ${tag}`,
      admissionNumber: `ADM-SN-${randomBytes(3).toString("hex").toUpperCase()}`,
      grade: "Class 10",
      section: "A",
      academicYear: "2026-2027",
      gender: "Male",
      dateOfBirth: "2011-04-12",
      email: studentEmail,
      phone: studentPhone,
      guardianName: `Parent ${tag}`,
      guardianPhone: `+9195${Math.floor(10000000 + Math.random() * 89999999)}`,
      guardianEmail: `sn-par-${unique.toLowerCase()}@scholonix.example`,
      guardianRelation: "MOTHER",
      admissionDate: "2026-04-01",
      admissionType: "FRESH",
      status: "ACTIVE",
      rollNumber: "1",
    },
  );

  return { school, student, adminCookie, teacherCookie, studentCookie };
}

describe("Student Notes API — RBAC, Storage, Read Receipts, Lifecycle & Isolation", () => {
  it("enforces auth, student mutation block, storage isolation, read receipts, archive/restore & cross-tenant delete", async () => {
    const tA = await seedTenantWithUsers("A");
    const tB = await seedTenantWithUsers("B");

    // 1. Unauthenticated -> 401
    const unauth = await NOTES_GET(makeReq("http://localhost:3000/api/school/student-notes"));
    expect(unauth.status).toBe(401);

    // 2. Student cannot create/save notes -> 403
    const forbiddenStudent = await NOTES_POST(
      makeReq("http://localhost:3000/api/school/student-notes", {
        method: "POST",
        cookie: tA.studentCookie,
        body: {
          action: "SAVE_NOTE",
          academicYear: "2026-2027",
          className: "Class 10",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "Unauthorized Note",
          chapter: "Chapter 1",
          format: "TXT",
          status: "PUBLISHED",
        },
      }),
    );
    expect(forbiddenStudent.status).toBe(403);

    // 3. Upload valid .txt file -> 201 and tenant-scoped key
    const txtBytes = Buffer.from("Quadratic equations summary notes for Class 10 A.\n", "utf8");
    const form = new FormData();
    form.append("file", new File([txtBytes], "quadratic-notes.txt", { type: "text/plain" }));
    const uploadRes = await NOTES_UPLOAD(
      makeReq("http://localhost:3000/api/school/student-notes/upload", {
        method: "POST",
        cookie: tA.teacherCookie,
        formData: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as {
      asset: {
        storageKey: string;
        storageProvider: string;
        fileUrl: string;
        fileName: string;
        mimeType: string;
        fileSizeBytes: number;
      };
    };
    expect(uploadJson.asset.storageKey.startsWith(`${tA.school.id}/student-notes/`)).toBe(true);

    // 4. Owner can read/download (200); cross-tenant read -> 403
    const ownAsset = await NOTES_ASSET(
      makeReq(
        `http://localhost:3000/api/school/student-notes/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${encodeURIComponent(uploadJson.asset.storageProvider)}&download=1`,
        { cookie: tA.teacherCookie },
      ),
    );
    expect(ownAsset.status).toBe(200);
    expect(ownAsset.headers.get("x-content-type-options")).toBe("nosniff");
    expect(ownAsset.headers.get("content-disposition")).toContain("attachment");

    const crossAsset = await NOTES_ASSET(
      makeReq(
        `http://localhost:3000/api/school/student-notes/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${encodeURIComponent(uploadJson.asset.storageProvider)}`,
        { cookie: tB.teacherCookie },
      ),
    );
    expect(crossAsset.status).toBe(403);

    // 5. Create DRAFT note -> hidden from student feed
    const draftRes = await NOTES_POST(
      makeReq("http://localhost:3000/api/school/student-notes", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: {
          action: "SAVE_NOTE",
          academicYear: "2026-2027",
          className: "Class 10",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "Quadratic Equations Notes",
          chapter: "Chapter 4",
          format: "TXT",
          status: "DRAFT",
          pageCount: 6,
          parentsEnabled: true,
          storageProvider: uploadJson.asset.storageProvider,
          storageKey: uploadJson.asset.storageKey,
          fileUrl: uploadJson.asset.fileUrl,
          fileName: uploadJson.asset.fileName,
          mimeType: uploadJson.asset.mimeType,
          fileSizeBytes: uploadJson.asset.fileSizeBytes,
        },
      }),
    );
    expect(draftRes.status).toBe(201);
    const draftJson = (await draftRes.json()) as {
      note: { id: string; status: string; downloadCount: number };
    };
    expect(draftJson.note.status).toBe("DRAFT");
    expect(draftJson.note.downloadCount).toBe(0);

    const studentBefore = await NOTES_GET(
      makeReq("http://localhost:3000/api/school/student-notes", { cookie: tA.studentCookie }),
    );
    expect(studentBefore.status).toBe(200);
    const beforeJson = (await studentBefore.json()) as { studentFeed: unknown[] };
    expect(beforeJson.studentFeed.length).toBe(0);

    // 6. Update note to ASSIGNED via PATCH -> visible in student feed
    const assignRes = await NOTES_PATCH(
      makeReq("http://localhost:3000/api/school/student-notes", {
        method: "PATCH",
        cookie: tA.teacherCookie,
        body: {
          id: draftJson.note.id,
          academicYear: "2026-2027",
          className: "Class 10",
          sectionName: "A",
          subjectName: "Mathematics",
          title: "Quadratic Equations Notes",
          chapter: "Chapter 4",
          format: "TXT",
          status: "ASSIGNED",
          pageCount: 6,
          dueDate: "2027-02-15",
          shareScope: "CLASSES",
          parentsEnabled: true,
          storageProvider: uploadJson.asset.storageProvider,
          storageKey: uploadJson.asset.storageKey,
          fileUrl: uploadJson.asset.fileUrl,
          fileName: uploadJson.asset.fileName,
          mimeType: uploadJson.asset.mimeType,
          fileSizeBytes: uploadJson.asset.fileSizeBytes,
        },
      }),
    );
    expect(assignRes.status).toBe(200);

    const studentAfter = await NOTES_GET(
      makeReq("http://localhost:3000/api/school/student-notes", { cookie: tA.studentCookie }),
    );
    const afterJson = (await studentAfter.json()) as {
      studentFeed: Array<{ id: string; status: string }>;
    };
    expect(afterJson.studentFeed.length).toBe(1);
    expect(afterJson.studentFeed[0]?.id).toBe(draftJson.note.id);

    // 7. Download with download=1 increments downloadCount (0 -> 1)
    const dlRes = await NOTES_ASSET(
      makeReq(
        `http://localhost:3000/api/school/student-notes/asset?key=${encodeURIComponent(uploadJson.asset.storageKey)}&provider=${encodeURIComponent(uploadJson.asset.storageProvider)}&download=1`,
        { cookie: tA.studentCookie },
      ),
    );
    expect(dlRes.status).toBe(200);

    const wsAfterDl = await NOTES_GET(
      makeReq("http://localhost:3000/api/school/student-notes?className=Class+10&sectionName=A", {
        cookie: tA.teacherCookie,
      }),
    );
    const dlWsJson = (await wsAfterDl.json()) as {
      stats: { totalDownloads: number };
      assignedNotes: Array<{ id: string; downloadCount: number; readCount: number }>;
    };
    expect(dlWsJson.assignedNotes[0]?.downloadCount).toBe(1);
    expect(dlWsJson.stats.totalDownloads).toBe(1);
    expect(dlWsJson.assignedNotes[0]?.readCount).toBe(0);

    // 8. Student marks note read -> teacher assignedNotes[0].readCount becomes 1
    const readRes = await NOTES_POST(
      makeReq("http://localhost:3000/api/school/student-notes", {
        method: "POST",
        cookie: tA.studentCookie,
        body: { action: "MARK_NOTE_READ", noteId: draftJson.note.id },
      }),
    );
    expect(readRes.status).toBe(200);

    const wsAfterRead = await NOTES_GET(
      makeReq("http://localhost:3000/api/school/student-notes?className=Class+10&sectionName=A", {
        cookie: tA.teacherCookie,
      }),
    );
    const readWsJson = (await wsAfterRead.json()) as {
      assignedNotes: Array<{ readCount: number }>;
      sharedNotes: Array<{ id: string }>;
    };
    expect(readWsJson.assignedNotes[0]?.readCount).toBe(1);
    expect(readWsJson.sharedNotes.some((n) => n.id === draftJson.note.id)).toBe(true);

    // 9. Archive note -> moves to archivedNotes, hidden from student feed
    const archiveRes = await NOTES_POST(
      makeReq("http://localhost:3000/api/school/student-notes", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "ARCHIVE_NOTE", noteId: draftJson.note.id },
      }),
    );
    expect(archiveRes.status).toBe(200);

    const wsArchived = await NOTES_GET(
      makeReq("http://localhost:3000/api/school/student-notes?className=Class+10&sectionName=A", {
        cookie: tA.teacherCookie,
      }),
    );
    const archivedJson = (await wsArchived.json()) as {
      myNotes: unknown[];
      archivedNotes: Array<{ id: string }>;
    };
    expect(archivedJson.myNotes.length).toBe(0);
    expect(archivedJson.archivedNotes.map((n) => n.id)).toContain(draftJson.note.id);

    const studentArchived = await NOTES_GET(
      makeReq("http://localhost:3000/api/school/student-notes", { cookie: tA.studentCookie }),
    );
    const studentArchivedJson = (await studentArchived.json()) as { studentFeed: unknown[] };
    expect(studentArchivedJson.studentFeed.length).toBe(0);

    // 10. Restore note -> returns to myNotes
    const restoreRes = await NOTES_POST(
      makeReq("http://localhost:3000/api/school/student-notes", {
        method: "POST",
        cookie: tA.teacherCookie,
        body: { action: "RESTORE_NOTE", noteId: draftJson.note.id },
      }),
    );
    expect(restoreRes.status).toBe(200);

    const wsRestored = await NOTES_GET(
      makeReq("http://localhost:3000/api/school/student-notes?className=Class+10&sectionName=A", {
        cookie: tA.teacherCookie,
      }),
    );
    const restoredJson = (await wsRestored.json()) as {
      myNotes: Array<{ id: string; status: string }>;
      archivedNotes: unknown[];
    };
    expect(restoredJson.archivedNotes.length).toBe(0);
    expect(restoredJson.myNotes.map((n) => n.id)).toContain(draftJson.note.id);

    // 11. Cross-tenant delete -> 404; owner delete -> 200
    const crossDel = await NOTES_DELETE(
      makeReq(
        `http://localhost:3000/api/school/student-notes?noteId=${encodeURIComponent(draftJson.note.id)}`,
        { method: "DELETE", cookie: tB.teacherCookie },
      ),
    );
    expect(crossDel.status).toBe(404);

    const ownerDel = await NOTES_DELETE(
      makeReq(
        `http://localhost:3000/api/school/student-notes?noteId=${encodeURIComponent(draftJson.note.id)}`,
        { method: "DELETE", cookie: tA.teacherCookie },
      ),
    );
    expect(ownerDel.status).toBe(200);
  });
});
