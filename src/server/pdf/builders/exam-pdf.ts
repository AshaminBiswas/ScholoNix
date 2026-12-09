import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type {
  ExamRecord,
  ExamTimetablePaperRecord,
  ExamsRosterStudentOption,
} from "@/modules/exams/types";
import {
  PDF_COLORS,
  UnifiedPdfComposer,
  resolveSchoolBrand,
  safePdfFilename,
  sanitizePdfText,
} from "../core";
import type { PdfGenerationResult } from "../types";

export async function buildExamTimetablePdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  exam: ExamRecord;
  papers: ExamTimetablePaperRecord[];
  className?: string;
  sectionName?: string;
}): Promise<PdfGenerationResult> {
  const { schoolId, schoolName, schoolSlug, exam, papers, className, sectionName } = params;
  const school = await resolveSchoolBrand({
    schoolId,
    fallbackName: schoolName,
    fallbackSlug: schoolSlug,
  });

  const sorted = [...papers].sort((a, b) =>
    `${a.examDate} ${a.startTime} ${a.className}`.localeCompare(
      `${b.examDate} ${b.startTime} ${b.className}`,
    ),
  );

  const scopeLabel = className
    ? `${className}${sectionName && sectionName !== "ALL" ? ` - Sec ${sectionName}` : ""}`
    : exam.classScope;

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: `Examination Timetable - ${exam.title}`,
    documentSubtitle: `${exam.term}  |  Academic Year ${exam.academicYear}  |  Scope: ${scopeLabel}`,
    documentBadge: exam.status === "PUBLISHED" ? "PUBLISHED" : exam.status,
    rightMetaLines: [
      `Schedule: ${exam.startDate} to ${exam.endDate}`,
      `Papers Scheduled: ${sorted.length}`,
    ],
    paperSize: "A4",
    orientation: "PORTRAIT",
  });

  composer.drawSectionTitle("Scheduled Examination Papers");
  const cw = composer.contentWidth;
  const rows =
    sorted.length > 0
      ? sorted.map((p) => [
          p.examDate,
          `${p.startTime} - ${p.endTime}`,
          `${p.className}${p.sectionName && p.sectionName !== "ALL" ? ` (${p.sectionName})` : ""}`,
          p.subjectName,
          p.roomName || "-",
          `${p.maxMarks} / ${p.passingMarks}`,
        ])
      : [["-", "-", "-", "No papers scheduled", "-", "-"]];

  composer.drawDataTable({
    headers: ["Date", "Time", "Class", "Subject", "Room", "Max / Pass"],
    colWidths: [cw * 0.14, cw * 0.17, cw * 0.17, cw * 0.26, cw * 0.13, cw * 0.13],
    rows,
  });

  composer.drawSignatureBlocks([
    { title: "Examination Coordinator", subtitle: exam.title },
    { title: "Principal Signature", subtitle: school.name },
  ]);

  const finalized = await composer.finalize(
    `${school.name}  |  Exam Timetable: ${exam.title}`,
    exam.academicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`exam-timetable-${exam.title}-${exam.academicYear}`),
    documentType: "CLASS_TIMETABLE",
    auditEntityType: "ExamTimetable",
    auditEntityId: exam.id,
    auditDetails: { examId: exam.id, paperCount: sorted.length, className: className ?? "ALL" },
  };
}

export async function buildExamAdmitCardsPdf(params: {
  schoolName: string;
  exam: ExamRecord;
  students: ExamsRosterStudentOption[];
  papers: ExamTimetablePaperRecord[];
}): Promise<PdfGenerationResult> {
  const { schoolName, exam, students, papers } = params;
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 34;
  const cardHeight = 360;
  const cardGap = 28;
  const cardWidth = pageWidth - marginX * 2;

  let page = pdf.addPage([pageWidth, pageHeight]);

  students.forEach((student, idx) => {
    const slot = idx % 2;
    if (idx > 0 && slot === 0) {
      page = pdf.addPage([pageWidth, pageHeight]);
    }

    const yTop = pageHeight - 40 - slot * (cardHeight + cardGap);
    const yBottom = yTop - cardHeight;

    // Outer card border
    page.drawRectangle({
      x: marginX,
      y: yBottom,
      width: cardWidth,
      height: cardHeight,
      color: rgb(0.99, 0.992, 1),
      borderColor: PDF_COLORS.primary,
      borderWidth: 1.2,
    });

    // Header band
    page.drawRectangle({
      x: marginX,
      y: yTop - 44,
      width: cardWidth,
      height: 44,
      color: PDF_COLORS.primary,
    });

    page.drawText(sanitizePdfText(schoolName).slice(0, 44), {
      x: marginX + 14,
      y: yTop - 19,
      size: 11.5,
      font: bold,
      color: PDF_COLORS.white,
    });
    page.drawText(
      sanitizePdfText(`ADMIT CARD / HALL TICKET  |  ${exam.title} (${exam.term})`).slice(0, 68),
      {
        x: marginX + 14,
        y: yTop - 34,
        size: 8.5,
        font: regular,
        color: rgb(0.88, 0.86, 1),
      },
    );

    // Student details box
    page.drawText(`Student Name: ${sanitizePdfText(student.studentName).slice(0, 34)}`, {
      x: marginX + 14,
      y: yTop - 64,
      size: 10,
      font: bold,
      color: PDF_COLORS.ink,
    });
    page.drawText(`Admission No: ${sanitizePdfText(student.admissionNumber)}`, {
      x: marginX + 320,
      y: yTop - 64,
      size: 9.5,
      font: bold,
      color: PDF_COLORS.primary,
    });
    page.drawText(
      `Class & Section: ${sanitizePdfText(student.className)} - ${sanitizePdfText(student.sectionName)}`,
      {
        x: marginX + 14,
        y: yTop - 80,
        size: 9,
        font: regular,
        color: PDF_COLORS.muted,
      },
    );
    page.drawText(`Academic Year: ${sanitizePdfText(exam.academicYear)}`, {
      x: marginX + 320,
      y: yTop - 80,
      size: 9,
      font: regular,
      color: PDF_COLORS.muted,
    });

    // Student papers
    const studentPapers = papers
      .filter(
        (p) =>
          p.examId === exam.id &&
          (p.className === "ALL" || p.className === student.className) &&
          (p.sectionName === "ALL" || p.sectionName === student.sectionName),
      )
      .sort((a, b) => `${a.examDate} ${a.startTime}`.localeCompare(`${b.examDate} ${b.startTime}`))
      .slice(0, 8);

    const tableTop = yTop - 98;
    page.drawRectangle({
      x: marginX + 14,
      y: tableTop - 18,
      width: cardWidth - 28,
      height: 18,
      color: PDF_COLORS.soft,
    });

    page.drawText("Date", { x: marginX + 20, y: tableTop - 12, size: 8, font: bold, color: PDF_COLORS.primary });
    page.drawText("Time", { x: marginX + 95, y: tableTop - 12, size: 8, font: bold, color: PDF_COLORS.primary });
    page.drawText("Subject", { x: marginX + 190, y: tableTop - 12, size: 8, font: bold, color: PDF_COLORS.primary });
    page.drawText("Room", { x: marginX + 380, y: tableTop - 12, size: 8, font: bold, color: PDF_COLORS.primary });
    page.drawText("Invigilator", { x: marginX + 445, y: tableTop - 12, size: 8, font: bold, color: PDF_COLORS.primary });

    let rowY = tableTop - 32;
    if (studentPapers.length === 0) {
      page.drawText("No examination papers scheduled for this class.", {
        x: marginX + 20,
        y: rowY,
        size: 8.5,
        font: regular,
        color: PDF_COLORS.muted,
      });
    } else {
      for (const p of studentPapers) {
        page.drawText(sanitizePdfText(p.examDate), {
          x: marginX + 20,
          y: rowY,
          size: 8,
          font: regular,
          color: PDF_COLORS.ink,
        });
        page.drawText(`${p.startTime} - ${p.endTime}`, {
          x: marginX + 95,
          y: rowY,
          size: 8,
          font: regular,
          color: PDF_COLORS.ink,
        });
        page.drawText(sanitizePdfText(p.subjectName).slice(0, 30), {
          x: marginX + 190,
          y: rowY,
          size: 8,
          font: bold,
          color: PDF_COLORS.ink,
        });
        page.drawText(sanitizePdfText(p.roomName || "-").slice(0, 12), {
          x: marginX + 380,
          y: rowY,
          size: 8,
          font: regular,
          color: PDF_COLORS.muted,
        });
        page.drawText("_________", {
          x: marginX + 445,
          y: rowY,
          size: 8,
          font: regular,
          color: PDF_COLORS.light,
        });
        rowY -= 18;
      }
    }

    // Footer signatures
    page.drawLine({
      start: { x: marginX + 14, y: yBottom + 34 },
      end: { x: marginX + cardWidth - 14, y: yBottom + 34 },
      thickness: 0.6,
      color: PDF_COLORS.border,
    });
    page.drawText("Student Signature", {
      x: marginX + 20,
      y: yBottom + 16,
      size: 8,
      font: regular,
      color: PDF_COLORS.muted,
    });
    page.drawText("Controller of Examinations", {
      x: marginX + 215,
      y: yBottom + 16,
      size: 8,
      font: regular,
      color: PDF_COLORS.muted,
    });
    page.drawText("Principal Signature", {
      x: marginX + 415,
      y: yBottom + 16,
      size: 8,
      font: regular,
      color: PDF_COLORS.muted,
    });
  });

  const bytes = await pdf.save();
  const single = students.length === 1;
  const filename = safePdfFilename(
    single
      ? `admit-card-${students[0]!.admissionNumber}-${exam.title}`
      : `admit-cards-${exam.title}`,
  );

  return {
    buffer: Buffer.from(bytes),
    pageCount: pdf.getPageCount(),
    filename,
    documentType: "REPORT_CARD",
    auditEntityType: "ExamAdmitCards",
    auditEntityId: exam.id,
    auditDetails: { examId: exam.id, studentCount: students.length },
  };
}
