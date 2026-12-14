import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { hasPermission } from "@/server/authorization/permissions";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export interface GlobalSearchRecordItem {
  id: string;
  category: "student" | "staff" | "guardian" | "admission" | "exam";
  title: string;
  subtitle: string;
  badge?: string;
  subPath: string;
}

export interface GlobalSearchApiResponse {
  success: true;
  query: string;
  results: {
    students: GlobalSearchRecordItem[];
    staff: GlobalSearchRecordItem[];
    guardians: GlobalSearchRecordItem[];
    admissions: GlobalSearchRecordItem[];
    exams: GlobalSearchRecordItem[];
  };
}

const EMPTY_RESULTS: GlobalSearchApiResponse["results"] = {
  students: [],
  staff: [],
  guardians: [],
  admissions: [],
  exams: [],
};

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const rawQuery = (url.searchParams.get("q") ?? "").trim();
    const query = rawQuery.slice(0, 80);

    if (query.length < 2) {
      return NextResponse.json({
        success: true,
        query,
        results: EMPTY_RESULTS,
      } satisfies GlobalSearchApiResponse);
    }

    if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
      return NextResponse.json({
        success: true,
        query,
        results: EMPTY_RESULTS,
      } satisfies GlobalSearchApiResponse);
    }

    const schoolId = resolved.ctx.schoolId;
    const permActor = {
      id: resolved.ctx.userId,
      role: resolved.ctx.role,
      schoolId,
    };
    const canReadStudents = hasPermission(permActor, "students:read");
    const canReadStaff = hasPermission(permActor, "staff:read");
    const canReadGuardians = hasPermission(permActor, "parents:read");
    const canReadAdmissions = hasPermission(permActor, "admissions:read");
    const canReadExams = hasPermission(permActor, "exams:read");

    const [studentRows, staffRows, guardianRows, admissionRows, examRows] =
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;

        return Promise.all([
          canReadStudents
            ? tx.student.findMany({
                where: {
                  schoolId,
                  OR: [
                    { studentName: { contains: query, mode: "insensitive" } },
                    { admissionNumber: { contains: query, mode: "insensitive" } },
                    { studentIdNumber: { contains: query, mode: "insensitive" } },
                    { currentGrade: { contains: query, mode: "insensitive" } },
                    ...(canReadGuardians
                      ? [
                          { guardianName: { contains: query, mode: "insensitive" as const } },
                          { phone: { contains: query, mode: "insensitive" as const } },
                        ]
                      : []),
                  ],
                },
                select: {
                  id: true,
                  studentName: true,
                  admissionNumber: true,
                  currentGrade: true,
                  currentSection: true,
                  guardianName: true,
                  status: true,
                },
                orderBy: { studentName: "asc" },
                take: 6,
              })
            : Promise.resolve([]),
          canReadStaff
            ? tx.staffMember.findMany({
                where: {
                  schoolId,
                  OR: [
                    { fullName: { contains: query, mode: "insensitive" } },
                    { employeeCode: { contains: query, mode: "insensitive" } },
                    { department: { contains: query, mode: "insensitive" } },
                    { designation: { contains: query, mode: "insensitive" } },
                    { email: { contains: query, mode: "insensitive" } },
                    { phone: { contains: query, mode: "insensitive" } },
                  ],
                },
                select: {
                  id: true,
                  fullName: true,
                  employeeCode: true,
                  designation: true,
                  department: true,
                  status: true,
                },
                orderBy: { fullName: "asc" },
                take: 6,
              })
            : Promise.resolve([]),
          canReadGuardians
            ? tx.guardian.findMany({
                where: {
                  schoolId,
                  OR: [
                    { fullName: { contains: query, mode: "insensitive" } },
                    { phone: { contains: query, mode: "insensitive" } },
                    { email: { contains: query, mode: "insensitive" } },
                  ],
                },
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                  email: true,
                  status: true,
                },
                orderBy: { fullName: "asc" },
                take: 5,
              })
            : Promise.resolve([]),
          canReadAdmissions
            ? tx.admissionEnquiry.findMany({
                where: {
                  schoolId,
                  OR: [
                    { studentName: { contains: query, mode: "insensitive" } },
                    { enquiryCode: { contains: query, mode: "insensitive" } },
                    { guardianName: { contains: query, mode: "insensitive" } },
                    { guardianPhone: { contains: query, mode: "insensitive" } },
                    { gradeApplied: { contains: query, mode: "insensitive" } },
                  ],
                },
                select: {
                  id: true,
                  enquiryCode: true,
                  studentName: true,
                  guardianName: true,
                  gradeApplied: true,
                  status: true,
                },
                orderBy: { createdAt: "desc" },
                take: 5,
              })
            : Promise.resolve([]),
          canReadExams
            ? tx.exam.findMany({
                where: {
                  schoolId,
                  OR: [
                    { title: { contains: query, mode: "insensitive" } },
                    { academicYear: { contains: query, mode: "insensitive" } },
                    { term: { contains: query, mode: "insensitive" } },
                    { classScope: { contains: query, mode: "insensitive" } },
                  ],
                },
                select: {
                  id: true,
                  title: true,
                  academicYear: true,
                  term: true,
                  classScope: true,
                  status: true,
                },
                orderBy: { startDate: "desc" },
                take: 5,
              })
            : Promise.resolve([]),
        ]);
      });

    const students: GlobalSearchRecordItem[] = studentRows.map((s) => ({
      id: s.id,
      category: "student",
      title: s.studentName,
      subtitle: `${s.admissionNumber} · ${s.currentGrade}${s.currentSection ? ` - ${s.currentSection}` : ""}${canReadGuardians && s.guardianName ? ` · Guardian: ${s.guardianName}` : ""}`,
      badge: s.status,
      subPath: `students/${s.id}/edit`,
    }));

    const staff: GlobalSearchRecordItem[] = staffRows.map((m) => ({
      id: m.id,
      category: "staff",
      title: m.fullName,
      subtitle: `${m.employeeCode} · ${m.designation} (${m.department})`,
      badge: m.status,
      subPath: "staff",
    }));

    const guardians: GlobalSearchRecordItem[] = guardianRows.map((g) => ({
      id: g.id,
      category: "guardian",
      title: g.fullName,
      subtitle: `${g.phone}${g.email ? ` · ${g.email}` : ""}`,
      badge: g.status,
      subPath: "parents",
    }));

    const admissions: GlobalSearchRecordItem[] = admissionRows.map((a) => ({
      id: a.id,
      category: "admission",
      title: a.studentName,
      subtitle: `${a.enquiryCode} · Class ${a.gradeApplied} · Guardian: ${a.guardianName}`,
      badge: a.status,
      subPath: "admissions?tab=enquiries",
    }));

    const exams: GlobalSearchRecordItem[] = examRows.map((e) => ({
      id: e.id,
      category: "exam",
      title: e.title,
      subtitle: `${e.academicYear} · ${e.term} · Scope: ${e.classScope}`,
      badge: e.status,
      subPath: "exams?tab=manage",
    }));

    return NextResponse.json({
      success: true,
      query,
      results: {
        students,
        staff,
        guardians,
        admissions,
        exams,
      },
    } satisfies GlobalSearchApiResponse);
  } catch (error) {
    return toErrorResponse(error);
  }
}
