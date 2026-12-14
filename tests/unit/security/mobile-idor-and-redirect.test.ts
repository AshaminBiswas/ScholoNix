import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockedState = vi.hoisted(() => ({
  studentPhotoKey: "https://evil.example/phish.png",
  homeworkStudentId: "stu-other",
  ownedStudentIds: new Set<string>(["stu-own"]),
}));

vi.mock("@/server/database/client", () => ({
  hasConfiguredDatabaseUrl: () => true,
  db: {
    $transaction: async (
      fn: (tx: {
        $queryRaw: (...args: unknown[]) => Promise<unknown[]>;
        student: {
          findFirst: () => Promise<{
            id: string;
            schoolId: string;
            photoKey: string;
          } | null>;
        };
        guardian: {
          findFirst: () => Promise<{ id: string } | null>;
        };
        studentGuardianLink: {
          findFirst: () => Promise<{
            student: { id: string; schoolId: string; photoKey: string };
          } | null>;
        };
        studentHomeworkItem: {
          findFirst: () => Promise<{ id: string; studentId: string } | null>;
          updateMany: () => Promise<{ count: number }>;
        };
      }) => Promise<unknown>,
    ) =>
      fn({
        $queryRaw: async () => [],
        student: {
          findFirst: async () => ({
            id: "stu-own",
            schoolId: "school-1",
            photoKey: mockedState.studentPhotoKey,
          }),
        },
        guardian: {
          findFirst: async () => ({ id: "guard-1" }),
        },
        studentGuardianLink: {
          findFirst: async () => ({
            student: {
              id: "stu-own",
              schoolId: "school-1",
              photoKey: mockedState.studentPhotoKey,
            },
          }),
        },
        studentHomeworkItem: {
          findFirst: async () => ({
            id: "hw-1",
            studentId: mockedState.homeworkStudentId,
          }),
          updateMany: async () => ({ count: 1 }),
        },
      }),
  },
}));

vi.mock("@/server/school/resolve-api-tenant", () => ({
  resolveApiTenantActor: async () => ({
    ctx: {
      userId: "user-student-1",
      userName: "Student One",
      role: "STUDENT",
      schoolId: "school-1",
      schoolSlug: "demo-school",
      schoolName: "Demo School",
      ipAddress: "127.0.0.1",
      userAgent: "vitest",
    },
  }),
}));

vi.mock("@/server/auth/session-service", () => ({
  sessionService: {
    getSessionFromRequest: async () => ({
      user: {
        id: "user-student-1",
        email: "student@scholonix.example",
        phone: "+919000000001",
      },
    }),
  },
}));

vi.mock("@/server/school/fees-service", () => ({
  resolveOwnedStudentIdsForPortalActor: async () => mockedState.ownedStudentIds,
}));

import { GET as mobilePhotoGet } from "@/app/api/mobile/student/photo/route";
import { POST as mobileHomeworkPost } from "@/app/api/mobile/homework/route";

describe("Mobile Student Photo Open-Redirect & Homework IDOR Guards", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects untrusted or non-HTTPS redirect URLs in GET /api/mobile/student/photo (400) and allows ImageKit HTTPS", async () => {
    mockedState.studentPhotoKey = "https://evil.example/redirect.png";
    const untrustedRes = await mobilePhotoGet(
      new NextRequest("https://app.scholonix.com/api/mobile/student/photo"),
    );
    expect(untrustedRes.status).toBe(400);

    mockedState.studentPhotoKey = "http://ik.imagekit.io/scholonix/avatar.png";
    const insecureHttpRes = await mobilePhotoGet(
      new NextRequest("https://app.scholonix.com/api/mobile/student/photo"),
    );
    expect(insecureHttpRes.status).toBe(400);

    mockedState.studentPhotoKey = "https://ik.imagekit.io/scholonix/avatar.png";
    const trustedRes = await mobilePhotoGet(
      new NextRequest("https://app.scholonix.com/api/mobile/student/photo"),
    );
    expect(trustedRes.status).toBe(307);
    expect(trustedRes.headers.get("location")).toBe(
      "https://ik.imagekit.io/scholonix/avatar.png",
    );
  });

  it("rejects homework submission IDOR when homework belongs to another student (403)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    mockedState.homeworkStudentId = "stu-other";
    mockedState.ownedStudentIds = new Set(["stu-own"]);

    const idorRes = await mobileHomeworkPost(
      new NextRequest("https://app.scholonix.com/api/mobile/homework", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeworkId: "hw-1" }),
      }),
    );
    expect(idorRes.status).toBe(403);
  });
});
