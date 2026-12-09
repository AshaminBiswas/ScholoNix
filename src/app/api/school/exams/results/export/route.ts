import { NextRequest, NextResponse } from "next/server";
import { NotFoundError, ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { safePdfFilename } from "@/server/pdf/core";

export const dynamic = "force-dynamic";

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const examId = url.searchParams.get("examId")?.trim();
    const className = url.searchParams.get("className")?.trim() || undefined;
    const sectionName = url.searchParams.get("sectionName")?.trim() || undefined;

    const workspace = await examsService.getWorkspace(resolved.ctx);
    const exam = examId ? workspace.exams.find((e) => e.id === examId) : workspace.exams[0];
    if (!exam) {
      throw examId ? new NotFoundError("Exam") : new ValidationError("No exam available.");
    }

    const rawResults = workspace.calculatedResultsByExam[exam.id] ?? [];
    const results = rawResults.filter((r) => {
      if (className && r.className !== className) return false;
      if (sectionName && sectionName !== "ALL" && r.sectionName !== sectionName) return false;
      return true;
    });

    const subjectSet = new Set<string>();
    for (const r of results) {
      for (const s of r.subjects) {
        subjectSet.add(s.subjectName);
      }
    }
    const subjects = Array.from(subjectSet).sort();

    const headers = [
      "Admission No",
      "Student Name",
      "Class",
      "Section",
      ...subjects,
      "Total Obtained",
      "Total Max",
      "Percentage",
      "Grade",
      "Rank",
      "Status",
    ];

    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const r of results) {
      const subjMap = new Map(r.subjects.map((s) => [s.subjectName, s]));
      const subjCells = subjects.map((subjName) => {
        const subj = subjMap.get(subjName);
        if (!subj) return "";
        if (subj.isAbsent) return "AB";
        return subj.marksObtained ?? "";
      });

      lines.push(
        [
          r.admissionNumber,
          r.studentName,
          r.className,
          r.sectionName,
          ...subjCells,
          r.totalObtainedMarks,
          r.totalMaxMarks,
          `${r.percentage}%`,
          r.grade,
          r.classRank ?? "",
          r.overallStatus,
        ]
          .map(escapeCsvCell)
          .join(","),
      );
    }

    const csv = lines.join("\r\n");
    const filename = `${safePdfFilename(`exam-results-${exam.title}-${className || "all"}`)}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
