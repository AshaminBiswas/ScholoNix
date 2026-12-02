import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";

export const dynamic = "force-dynamic";

function sanitizePdfText(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim();
    const examId = url.searchParams.get("examId")?.trim() || null;
    const term = url.searchParams.get("term")?.trim() || null;
    const previewDraft = url.searchParams.get("preview") === "draft";

    if (!studentId) {
      throw new ValidationError("studentId query parameter is required.");
    }

    const { schoolName, exam, result, gradingScale } = await examsService.getReportCardData({
      actor: resolved.ctx,
      examId,
      term,
      studentId,
      allowDraftPreview: previewDraft,
    });

    const pdf = await PDFDocument.create();
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);

    const pageWidth = 595.28; // A4 portrait
    const pageHeight = 841.89;
    const marginX = 40;
    const page = pdf.addPage([pageWidth, pageHeight]);

    // Header band
    page.drawRectangle({
      x: marginX,
      y: pageHeight - 108,
      width: pageWidth - marginX * 2,
      height: 70,
      color: rgb(0.35, 0.21, 0.85),
    });

    page.drawText(sanitizePdfText(schoolName).slice(0, 48), {
      x: marginX + 16,
      y: pageHeight - 64,
      size: 15,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(
      `OFFICIAL REPORT CARD  |  ${sanitizePdfText(exam.title)} (${sanitizePdfText(exam.term)})`,
      {
        x: marginX + 16,
        y: pageHeight - 84,
        size: 9.5,
        font: regular,
        color: rgb(0.92, 0.93, 1),
      },
    );
    page.drawText(`AY ${sanitizePdfText(exam.academicYear)}`, {
      x: pageWidth - marginX - 110,
      y: pageHeight - 64,
      size: 10,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(exam.status === "PUBLISHED" ? "OFFICIAL PUBLISHED" : "DRAFT PREVIEW", {
      x: pageWidth - marginX - 110,
      y: pageHeight - 84,
      size: 8.5,
      font: bold,
      color: rgb(0.85, 0.98, 0.88),
    });

    // Student Profile Card
    const cardTop = pageHeight - 124;
    page.drawRectangle({
      x: marginX,
      y: cardTop - 72,
      width: pageWidth - marginX * 2,
      height: 72,
      color: rgb(0.97, 0.975, 1),
      borderColor: rgb(0.83, 0.85, 0.94),
      borderWidth: 1,
    });

    page.drawText(`Student: ${sanitizePdfText(result.studentName)}`, {
      x: marginX + 14,
      y: cardTop - 22,
      size: 11,
      font: bold,
      color: rgb(0.05, 0.06, 0.25),
    });
    page.drawText(`Admission No: ${sanitizePdfText(result.admissionNumber)}`, {
      x: marginX + 14,
      y: cardTop - 40,
      size: 9.5,
      font: regular,
      color: rgb(0.28, 0.3, 0.45),
    });
    page.drawText(
      `Class & Section: ${sanitizePdfText(result.className)} - ${sanitizePdfText(result.sectionName)}`,
      {
        x: marginX + 14,
        y: cardTop - 56,
        size: 9.5,
        font: regular,
        color: rgb(0.28, 0.3, 0.45),
      },
    );

    const statusColor =
      result.overallStatus === "PASS"
        ? rgb(0.06, 0.52, 0.32)
        : result.overallStatus === "FAIL"
          ? rgb(0.76, 0.14, 0.2)
          : rgb(0.68, 0.42, 0.05);

    page.drawText(`Result: ${result.overallStatus}`, {
      x: pageWidth - marginX - 155,
      y: cardTop - 22,
      size: 11,
      font: bold,
      color: statusColor,
    });
    page.drawText(`Overall Grade: ${result.grade} (${result.percentage}%)`, {
      x: pageWidth - marginX - 155,
      y: cardTop - 40,
      size: 9.5,
      font: bold,
      color: rgb(0.15, 0.17, 0.38),
    });
    page.drawText(
      `Class Rank: ${result.classRank ? `#${result.classRank}` : "N/A"}`,
      {
        x: pageWidth - marginX - 155,
        y: cardTop - 56,
        size: 9.5,
        font: regular,
        color: rgb(0.28, 0.3, 0.45),
      },
    );

    // Subject Marks Table Header
    let cursorY = cardTop - 102;
    const tableWidth = pageWidth - marginX * 2;
    page.drawRectangle({
      x: marginX,
      y: cursorY - 24,
      width: tableWidth,
      height: 24,
      color: rgb(0.93, 0.94, 0.99),
    });

    const cols = {
      subject: marginX + 10,
      max: marginX + 205,
      pass: marginX + 265,
      obtained: marginX + 325,
      pct: marginX + 395,
      grade: marginX + 445,
      status: marginX + 485,
    };

    const headerY = cursorY - 16;
    page.drawText("Subject", { x: cols.subject, y: headerY, size: 9, font: bold, color: rgb(0.1, 0.12, 0.32) });
    page.drawText("Max", { x: cols.max, y: headerY, size: 9, font: bold, color: rgb(0.1, 0.12, 0.32) });
    page.drawText("Pass", { x: cols.pass, y: headerY, size: 9, font: bold, color: rgb(0.1, 0.12, 0.32) });
    page.drawText("Obtained", { x: cols.obtained, y: headerY, size: 9, font: bold, color: rgb(0.1, 0.12, 0.32) });
    page.drawText("%", { x: cols.pct, y: headerY, size: 9, font: bold, color: rgb(0.1, 0.12, 0.32) });
    page.drawText("Grade", { x: cols.grade, y: headerY, size: 9, font: bold, color: rgb(0.1, 0.12, 0.32) });
    page.drawText("Status", { x: cols.status, y: headerY, size: 9, font: bold, color: rgb(0.1, 0.12, 0.32) });

    cursorY -= 26;
    for (const subj of result.subjects.slice(0, 16)) {
      cursorY -= 24;
      page.drawLine({
        start: { x: marginX, y: cursorY },
        end: { x: marginX + tableWidth, y: cursorY },
        thickness: 0.6,
        color: rgb(0.88, 0.9, 0.95),
      });
      const textY = cursorY + 7;
      page.drawText(sanitizePdfText(subj.subjectName).slice(0, 30), {
        x: cols.subject,
        y: textY,
        size: 9.5,
        font: regular,
        color: rgb(0.08, 0.1, 0.26),
      });
      page.drawText(String(subj.maxMarks), {
        x: cols.max,
        y: textY,
        size: 9.5,
        font: regular,
        color: rgb(0.28, 0.3, 0.45),
      });
      page.drawText(String(subj.passingMarks), {
        x: cols.pass,
        y: textY,
        size: 9.5,
        font: regular,
        color: rgb(0.28, 0.3, 0.45),
      });
      page.drawText(subj.isAbsent ? "AB" : subj.marksObtained !== null ? String(subj.marksObtained) : "-", {
        x: cols.obtained,
        y: textY,
        size: 9.5,
        font: bold,
        color: rgb(0.08, 0.1, 0.26),
      });
      page.drawText(subj.percentage !== null ? `${subj.percentage}%` : "-", {
        x: cols.pct,
        y: textY,
        size: 9.5,
        font: regular,
        color: rgb(0.28, 0.3, 0.45),
      });
      page.drawText(sanitizePdfText(subj.grade), {
        x: cols.grade,
        y: textY,
        size: 9.5,
        font: bold,
        color: rgb(0.24, 0.18, 0.68),
      });
      page.drawText(subj.status, {
        x: cols.status,
        y: textY,
        size: 8.5,
        font: bold,
        color:
          subj.status === "PASS"
            ? rgb(0.06, 0.52, 0.32)
            : subj.status === "FAIL" || subj.status === "ABSENT"
              ? rgb(0.76, 0.14, 0.2)
              : rgb(0.45, 0.48, 0.6),
      });
    }

    // Total Row
    cursorY -= 32;
    page.drawRectangle({
      x: marginX,
      y: cursorY,
      width: tableWidth,
      height: 26,
      color: rgb(0.96, 0.965, 1),
      borderColor: rgb(0.78, 0.8, 0.92),
      borderWidth: 0.8,
    });
    page.drawText("TOTAL / OVERALL SUMMARY", {
      x: cols.subject,
      y: cursorY + 9,
      size: 9.5,
      font: bold,
      color: rgb(0.08, 0.1, 0.26),
    });
    page.drawText(String(result.totalMaxMarks), {
      x: cols.max,
      y: cursorY + 9,
      size: 9.5,
      font: bold,
      color: rgb(0.08, 0.1, 0.26),
    });
    page.drawText(`${result.totalObtainedMarks}`, {
      x: cols.obtained,
      y: cursorY + 9,
      size: 9.5,
      font: bold,
      color: rgb(0.08, 0.1, 0.26),
    });
    page.drawText(`${result.percentage}%`, {
      x: cols.pct,
      y: cursorY + 9,
      size: 9.5,
      font: bold,
      color: rgb(0.08, 0.1, 0.26),
    });
    page.drawText(result.grade, {
      x: cols.grade,
      y: cursorY + 9,
      size: 9.5,
      font: bold,
      color: rgb(0.35, 0.21, 0.85),
    });
    page.drawText(result.overallStatus, {
      x: cols.status,
      y: cursorY + 9,
      size: 9,
      font: bold,
      color: statusColor,
    });

    // Grading scale legend
    const scaleLine = gradingScale.bands
      .map((b) => `${b.grade}: ${b.minPercentage}-${b.maxPercentage}%`)
      .join("   |   ");
    page.drawText(`Grading Scale (Pass >= ${gradingScale.overallPassPercentage}%): ${sanitizePdfText(scaleLine)}`.slice(0, 98), {
      x: marginX,
      y: 112,
      size: 7.5,
      font: regular,
      color: rgb(0.4, 0.43, 0.55),
    });

    // Signature footer
    page.drawLine({
      start: { x: marginX, y: 78 },
      end: { x: marginX + 145, y: 78 },
      thickness: 0.8,
      color: rgb(0.55, 0.58, 0.7),
    });
    page.drawText("Class Teacher Signature", {
      x: marginX,
      y: 64,
      size: 8.5,
      font: regular,
      color: rgb(0.35, 0.38, 0.5),
    });

    page.drawLine({
      start: { x: pageWidth - marginX - 145, y: 78 },
      end: { x: pageWidth - marginX, y: 78 },
      thickness: 0.8,
      color: rgb(0.55, 0.58, 0.7),
    });
    page.drawText("Principal / Controller of Exams", {
      x: pageWidth - marginX - 145,
      y: 64,
      size: 8.5,
      font: regular,
      color: rgb(0.35, 0.38, 0.5),
    });

    const bytes = await pdf.save();
    const fileSlug = sanitizePdfText(result.admissionNumber || result.studentName)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-");

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="report-card-${fileSlug || "student"}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
