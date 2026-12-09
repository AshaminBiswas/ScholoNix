import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ExamRecord, CalculatedStudentExamResult, GradingScaleConfig } from "@/modules/exams/types";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";
import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";
import { resolveStudentIdCardTemplate } from "@/modules/students/id-card-templates";
import {
  PDF_COLORS,
  UnifiedPdfComposer,
  formatInrPdf,
  resolveSchoolBrand,
  safePdfFilename,
  sanitizePdfText,
} from "../core";
import type { PdfGenerationResult, PdfSchoolBrand } from "../types";

// ============================================================================
// 1. Official Exam Report Card PDF
// ============================================================================
export async function buildReportCardPdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  schoolBrand?: PdfSchoolBrand;
  exam: ExamRecord;
  result: CalculatedStudentExamResult;
  gradingScale: GradingScaleConfig;
}): Promise<PdfGenerationResult> {
  const { exam, result, gradingScale } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: params.schoolId,
      fallbackName: params.schoolName,
      fallbackSlug: params.schoolSlug ?? "school",
    }));

  const isPublished = exam.status === "PUBLISHED";
  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: `Official Academic Report Card - ${exam.title} (${exam.term})`,
    documentSubtitle: `Academic Year ${exam.academicYear}  |  Term Assessment Marksheet`,
    documentBadge: isPublished ? "OFFICIAL PUBLISHED" : "DRAFT PREVIEW",
    rightMetaLines: [
      `Academic Year: ${exam.academicYear}`,
      `Admission No: ${result.admissionNumber}`,
    ],
    paperSize: "A4",
    orientation: "PORTRAIT",
    watermarkText: isPublished ? null : "DRAFT PREVIEW",
  });

  const statusTone =
    result.overallStatus === "PASS"
      ? "emerald"
      : result.overallStatus === "FAIL"
        ? "rose"
        : "amber";

  composer.drawKpiStrip([
    { label: "Result Status", value: result.overallStatus, tone: statusTone },
    { label: "Overall Score", value: `${result.totalObtainedMarks} / ${result.totalMaxMarks}` },
    { label: "Percentage", value: `${result.percentage}%`, tone: statusTone },
    { label: "Overall Grade", value: result.grade },
    { label: "Class Rank", value: result.classRank ? `#${result.classRank}` : "N/A" },
  ]);

  composer.drawSectionTitle("Candidate Profile");
  composer.drawKeyValueGrid(
    [
      { label: "Student Name", value: result.studentName },
      { label: "Admission No.", value: result.admissionNumber },
      { label: "Class & Section", value: `${result.className} - ${result.sectionName}` },
      { label: "Examination", value: `${exam.title} (${exam.term})` },
    ],
    2,
  );

  composer.drawSectionTitle("Subject-wise Marks & Grade Breakdown");
  const cw = composer.contentWidth;
  const rows = result.subjects.map((subj) => [
    subj.subjectName,
    String(subj.maxMarks),
    String(subj.passingMarks),
    subj.isAbsent ? "AB" : subj.marksObtained !== null ? String(subj.marksObtained) : "-",
    subj.percentage !== null ? `${subj.percentage}%` : "-",
    subj.grade,
    subj.status,
  ]);
  rows.push([
    "TOTAL / OVERALL SUMMARY",
    String(result.totalMaxMarks),
    "-",
    String(result.totalObtainedMarks),
    `${result.percentage}%`,
    result.grade,
    result.overallStatus,
  ]);

  composer.drawDataTable({
    headers: ["Subject", "Max", "Pass", "Obtained", "%", "Grade", "Status"],
    colWidths: [cw * 0.34, cw * 0.1, cw * 0.1, cw * 0.12, cw * 0.1, cw * 0.1, cw * 0.14],
    rows,
  });

  const scaleLegend = gradingScale.bands
    .map((b) => `${b.grade}: ${b.minPercentage}-${b.maxPercentage}%`)
    .join("  |  ");
  composer.drawKeyValueGrid(
    [
      {
        label: `Grading Scale`,
        value: `Minimum Pass: ${gradingScale.overallPassPercentage}%  |  ${scaleLegend}`,
      },
    ],
    1,
  );

  composer.drawSignatureBlocks([
    { title: "Class Teacher Signature", subtitle: `${result.className} - ${result.sectionName}` },
    { title: "Controller of Examinations", subtitle: exam.title },
    { title: "Principal Signature", subtitle: school.name },
  ]);

  const finalized = await composer.finalize(
    `${school.name}  |  Report Card: ${result.admissionNumber}`,
    exam.academicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`report-card-${result.admissionNumber || result.studentName}-${exam.term}`),
    documentType: "REPORT_CARD",
    auditEntityType: "ExamReportCard",
    auditEntityId: result.studentId,
    auditDetails: { examId: exam.id, percentage: result.percentage, status: result.overallStatus },
  };
}

// ============================================================================
// 2. Student 360 Profile Dossier PDF
// ============================================================================
export async function buildStudentDossierPdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  schoolBrand?: PdfSchoolBrand;
  dossier: StudentDossier360Data;
}): Promise<PdfGenerationResult> {
  const { dossier } = params;
  const s = dossier.student;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: params.schoolId,
      fallbackName: params.schoolName,
      fallbackSlug: params.schoolSlug ?? "school",
    }));

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: "Student 360 Profile Dossier",
    documentSubtitle: `${s.studentName} (${s.admissionNumber})  |  Comprehensive Institutional Record`,
    documentBadge: s.status,
    rightMetaLines: [
      `Class: ${s.currentGrade} - ${s.currentSection}`,
      `AY: ${s.currentAcademicYear}`,
    ],
    paperSize: "A4",
    orientation: "PORTRAIT",
  });

  composer.drawKpiStrip([
    { label: "Student Status", value: s.status, tone: s.status === "ACTIVE" ? "emerald" : "amber" },
    { label: "Class & Roll", value: `${s.currentGrade}-${s.currentSection} (#${s.currentRollNumber || "-"})` },
    { label: "Total Fee Billed", value: formatInrPdf(dossier.feeSummary.totalFeePaise) },
    {
      label: "Outstanding Dues",
      value: formatInrPdf(dossier.feeSummary.outstandingPaise),
      tone: dossier.feeSummary.outstandingPaise > 0 ? "amber" : "emerald",
    },
  ]);

  composer.drawSectionTitle("Personal & Academic Identity");
  composer.drawKeyValueGrid(
    [
      { label: "Student Name", value: s.studentName },
      { label: "Admission No.", value: s.admissionNumber },
      { label: "Date of Birth", value: s.dateOfBirth || "Not Provided" },
      { label: "Gender / Blood", value: `${s.gender || "-"} / ${s.bloodGroup || "-"}` },
      { label: "Admission Date", value: s.admissionDate.slice(0, 10) },
      { label: "House / Route", value: `${s.houseName || "None"} / ${dossier.extendedProfile.transportRoute || "Self"}` },
      { label: "Class Teacher", value: dossier.classTeacherName || "Assigned Faculty" },
      { label: "Address", value: [s.address?.addressLine1, s.address?.city, s.address?.state].filter(Boolean).join(", ") || "On File" },
    ],
    2,
  );

  composer.drawSectionTitle("Primary Guardian & Household Contacts");
  composer.drawKeyValueGrid(
    [
      { label: "Guardian Name", value: `${s.guardianName} (${s.guardianRelation})` },
      { label: "Phone Number", value: s.guardianPhone },
      { label: "Email Address", value: s.guardianEmail || "Not Provided" },
      { label: "Emergency Contact", value: s.emergencyContactPhone || s.guardianPhone || "On File" },
    ],
    2,
  );

  const cw = composer.contentWidth;
  composer.drawSectionTitle("Academic Enrollment History");
  composer.drawDataTable({
    headers: ["Academic Year", "Class / Grade", "Section", "Roll Number", "Status"],
    colWidths: [cw * 0.22, cw * 0.26, cw * 0.16, cw * 0.16, cw * 0.2],
    emptyText: "No enrollment history entries found.",
    rows: s.enrollments.map((e) => [
      e.academicYear,
      e.grade,
      e.section,
      e.rollNumber || "-",
      e.status,
    ]),
  });

  if (dossier.examResults.length > 0) {
    composer.drawSectionTitle("Recent Examination Performance");
    composer.drawDataTable({
      headers: ["Term", "Subject", "Marks", "Grade", "Class Rank"],
      colWidths: [cw * 0.22, cw * 0.34, cw * 0.18, cw * 0.12, cw * 0.14],
      rows: dossier.examResults.slice(0, 8).map((r) => [
        r.term,
        r.subject,
        `${r.marksObtained} / ${r.maxMarks}`,
        r.grade,
        r.classRank ? `#${r.classRank}` : "-",
      ]),
    });
  }

  composer.drawSignatureBlocks([
    { title: "Class Teacher / Mentor", subtitle: dossier.classTeacherName || school.name },
    { title: "Registrar / Principal", subtitle: school.name },
  ]);

  const finalized = await composer.finalize(
    `${school.name}  |  Student 360 Dossier (${s.admissionNumber})`,
    s.currentAcademicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`${s.admissionNumber}-profile-360`),
    documentType: "STUDENT_DOSSIER",
    auditEntityType: "StudentDossier",
    auditEntityId: s.id,
    auditDetails: { admissionNumber: s.admissionNumber },
  };
}

// ============================================================================
// 3. Printable A4 Batch Student ID Cards PDF (2x3 CR80 Grid)
// ============================================================================
export async function buildStudentIdCardsPdf(params: {
  schoolName: string;
  students: StudentRecord[];
  settings: StudentSettingRecord;
  templateId?: string;
}): Promise<PdfGenerationResult> {
  const { schoolName, students, settings, templateId } = params;
  const template = resolveStudentIdCardTemplate(templateId);
  const theme = template.pdf;
  const toRgb = ([r, g, b]: [number, number, number]) => rgb(r, g, b);
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 36;
  const marginTop = 44;
  const colGap = 20;
  const rowGap = 24;
  const cardWidth = (pageWidth - marginX * 2 - colGap) / 2;
  const cardHeight = 220;

  let page = pdf.addPage([pageWidth, pageHeight]);

  const drawHeaderOnPage = (p: ReturnType<typeof pdf.addPage>) => {
    p.drawText(`${sanitizePdfText(schoolName)} - Official Student ID Cards (${template.name})`, {
      x: marginX,
      y: pageHeight - 28,
      size: 10,
      font: bold,
      color: toRgb(theme.primary),
    });
  };
  drawHeaderOnPage(page);

  students.forEach((student, idx) => {
    const slot = idx % 6;
    if (idx > 0 && slot === 0) {
      page = pdf.addPage([pageWidth, pageHeight]);
      drawHeaderOnPage(page);
    }

    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const x = marginX + col * (cardWidth + colGap);
    const yTop = pageHeight - marginTop - row * (cardHeight + rowGap);
    const yBottom = yTop - cardHeight;

    page.drawRectangle({
      x,
      y: yBottom,
      width: cardWidth,
      height: cardHeight,
      color: toRgb(theme.cardBg),
      borderColor: toRgb(theme.border),
      borderWidth: 1.2,
    });

    page.drawRectangle({
      x,
      y: yTop - 36,
      width: cardWidth,
      height: 36,
      color: toRgb(theme.headerBg),
    });

    if (theme.accentBar) {
      page.drawRectangle({
        x,
        y: yTop - 38,
        width: cardWidth,
        height: 2,
        color: toRgb(theme.accentBar),
      });
    }

    page.drawText(sanitizePdfText(schoolName).slice(0, 32), {
      x: x + 10,
      y: yTop - 16,
      size: 9.5,
      font: bold,
      color: toRgb(theme.headerText),
    });
    page.drawText(`AY ${sanitizePdfText(student.currentAcademicYear)}`, {
      x: x + 10,
      y: yTop - 28,
      size: 7.5,
      font: regular,
      color: toRgb(theme.headerSubtext),
    });

    page.drawRectangle({
      x: x + 10,
      y: yTop - 86,
      width: 38,
      height: 38,
      color: toRgb(theme.avatarBg),
      borderColor: toRgb(theme.avatarBorder),
      borderWidth: 0.8,
    });
    const initials = sanitizePdfText(student.studentName, "ST").slice(0, 2).toUpperCase();
    page.drawText(initials, {
      x: x + 21,
      y: yTop - 71,
      size: 12,
      font: bold,
      color: toRgb(theme.primary),
    });

    page.drawText(sanitizePdfText(student.studentName).slice(0, 26), {
      x: x + 56,
      y: yTop - 57,
      size: 10.5,
      font: bold,
      color: PDF_COLORS.ink,
    });
    page.drawText(`Adm No: ${sanitizePdfText(student.admissionNumber)}`, {
      x: x + 56,
      y: yTop - 70,
      size: 8.5,
      font: bold,
      color: toRgb(theme.primary),
    });
    page.drawText(
      sanitizePdfText(
        `${student.currentGrade} - Sec ${student.currentSection}${
          student.currentRollNumber ? ` | Roll ${student.currentRollNumber}` : ""
        }`,
      ).slice(0, 34),
      {
        x: x + 56,
        y: yTop - 83,
        size: 8,
        font: regular,
        color: PDF_COLORS.muted,
      },
    );

    let lineY = yTop - 104;
    const drawDetail = (label: string, val: string) => {
      page.drawText(`${label}:`, {
        x: x + 10,
        y: lineY,
        size: 7.5,
        font: bold,
        color: PDF_COLORS.muted,
      });
      page.drawText(sanitizePdfText(val).slice(0, 32), {
        x: x + 78,
        y: lineY,
        size: 7.5,
        font: regular,
        color: PDF_COLORS.ink,
      });
      lineY -= 13;
    };

    if (student.houseName) drawDetail("House", student.houseName);
    if (settings.idCardConfig.showBloodGroup) drawDetail("Blood Group", student.bloodGroup || "N/A");
    if (settings.idCardConfig.showGuardianPhone) {
      drawDetail("Guardian", `${student.guardianName} (${student.guardianPhone})`);
    }
    if (settings.idCardConfig.showEmergencyContact) {
      const emerg = student.emergencyContactPhone || student.guardianPhone || "On File";
      drawDetail(
        "Emergency",
        student.emergencyContactName ? `${student.emergencyContactName} (${emerg})` : emerg,
      );
    }
    if (student.address?.city || student.address?.addressLine1) {
      drawDetail(
        "Address",
        [student.address.addressLine1, student.address.city].filter(Boolean).join(", "),
      );
    }

    page.drawLine({
      start: { x: x + 10, y: yBottom + 24 },
      end: { x: x + cardWidth - 10, y: yBottom + 24 },
      thickness: 0.6,
      color: PDF_COLORS.border,
    });
    page.drawText(
      sanitizePdfText(settings.idCardConfig.motto || "Authorized Student Identity Card").slice(0, 44),
      {
        x: x + 10,
        y: yBottom + 11,
        size: 7,
        font: regular,
        color: PDF_COLORS.light,
      },
    );
  });

  const bytes = await pdf.save();
  const single = students.length === 1;
  const filename = single
    ? safePdfFilename(`${students[0]!.admissionNumber}-id-card`)
    : "student-id-cards.pdf";

  return {
    buffer: Buffer.from(bytes),
    pageCount: pdf.getPageCount(),
    filename,
    documentType: "STUDENT_ID_CARD",
    auditEntityType: "StudentIdCards",
    auditEntityId: single ? students[0]!.id : "batch",
    auditDetails: { count: students.length, templateId: template.id },
  };
}
