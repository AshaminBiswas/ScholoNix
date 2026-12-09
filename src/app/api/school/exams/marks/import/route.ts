import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { saveSubjectMarksSchema } from "@/modules/exams/schemas";

export const dynamic = "force-dynamic";

interface RawMarkImportRow {
  studentId?: string;
  admissionNumber?: string;
  marksObtained?: number | string | null;
  isAbsent?: boolean | string;
  remarks?: string | null;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCsvRows(csvText: string): RawMarkImportRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]!).map((h) => h.toLowerCase().replace(/\s+/g, ""));
  const rows: RawMarkImportRow[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]!);
    const get = (aliases: string[]): string => {
      const idx = headers.findIndex((h) => aliases.includes(h));
      return idx >= 0 ? (cols[idx] ?? "").trim() : "";
    };
    const studentId = get(["studentid", "id"]);
    const admissionNumber = get(["admissionnumber", "admissionno", "admno"]);
    const marksRaw = get(["marksobtained", "marks", "score"]);
    const absentRaw = get(["isabsent", "absent", "status"]);
    const remarks = get(["remarks", "remark", "note"]);

    const isAbsent =
      absentRaw.toLowerCase() === "true" ||
      absentRaw.toLowerCase() === "yes" ||
      absentRaw.toLowerCase() === "ab" ||
      marksRaw.toUpperCase() === "AB";

    rows.push({
      studentId: studentId || undefined,
      admissionNumber: admissionNumber || undefined,
      marksObtained: isAbsent || marksRaw === "" ? null : Number(marksRaw),
      isAbsent,
      remarks: remarks || null,
    });
  }
  return rows;
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const contentType = req.headers.get("content-type") ?? "";

    let examId = url.searchParams.get("examId")?.trim() || "";
    let paperId = url.searchParams.get("paperId")?.trim() || "";
    let reason: string | null = url.searchParams.get("reason")?.trim() || "Bulk marks import";
    let rawRows: RawMarkImportRow[] = [];

    if (contentType.includes("text/csv")) {
      const csvText = await req.text();
      rawRows = parseCsvRows(csvText);
    } else {
      const body = (await req.json()) as {
        examId?: string;
        paperId?: string;
        reason?: string | null;
        csvText?: string;
        rows?: RawMarkImportRow[];
      };
      examId = body.examId?.trim() || examId;
      paperId = body.paperId?.trim() || paperId;
      if (body.reason !== undefined) reason = body.reason;
      if (typeof body.csvText === "string" && body.csvText.trim()) {
        rawRows = parseCsvRows(body.csvText);
      } else if (Array.isArray(body.rows)) {
        rawRows = body.rows;
      }
    }

    if (!examId || !paperId) {
      throw new ValidationError("examId and paperId are required for bulk marks import.");
    }
    if (rawRows.length === 0) {
      throw new ValidationError("No mark rows found to import.");
    }

    const workspace = await examsService.getWorkspace(resolved.ctx);
    const byId = new Map(workspace.students.map((s) => [s.id, s]));
    const byAdmission = new Map(
      workspace.students.map((s) => [s.admissionNumber.trim().toLowerCase(), s]),
    );

    const entries: Array<{
      studentId: string;
      marksObtained: number | null;
      isAbsent: boolean;
      remarks: string | null;
    }> = [];
    const skippedRows: Array<{ index: number; identifier: string; reason: string }> = [];

    rawRows.forEach((row, idx) => {
      const student =
        (row.studentId ? byId.get(row.studentId.trim()) : undefined) ??
        (row.admissionNumber
          ? byAdmission.get(row.admissionNumber.trim().toLowerCase())
          : undefined);

      if (!student) {
        skippedRows.push({
          index: idx + 1,
          identifier: row.studentId || row.admissionNumber || "",
          reason: "Student not found in school roster.",
        });
        return;
      }

      const isAbsent =
        row.isAbsent === true ||
        String(row.isAbsent ?? "").toLowerCase() === "true" ||
        String(row.marksObtained ?? "").toUpperCase() === "AB";

      const numericMarks =
        isAbsent || row.marksObtained === null || row.marksObtained === undefined || row.marksObtained === ""
          ? null
          : Number(row.marksObtained);

      if (!isAbsent && (numericMarks === null || !Number.isFinite(numericMarks))) {
        skippedRows.push({
          index: idx + 1,
          identifier: student.admissionNumber,
          reason: "Invalid or missing numeric marks.",
        });
        return;
      }

      entries.push({
        studentId: student.id,
        marksObtained: isAbsent ? null : numericMarks,
        isAbsent,
        remarks: row.remarks ? String(row.remarks).trim().slice(0, 240) : null,
      });
    });

    if (entries.length === 0) {
      throw new ValidationError("None of the imported rows matched valid students and marks.");
    }

    const parsed = saveSubjectMarksSchema.parse({
      action: "SAVE_SUBJECT_MARKS",
      examId,
      paperId,
      reason,
      entries,
    });

    const result = await examsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({
      success: true,
      importedCount: entries.length,
      skippedRows,
      ...result,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
