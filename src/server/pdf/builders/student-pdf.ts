import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ExamRecord, CalculatedStudentExamResult, GradingScaleConfig } from "@/modules/exams/types";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";
import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";
import {
  CR80_PORTRAIT_SPEC,
  hexToPdfRgb,
} from "@/modules/students/id-card-templates";
import { buildUniqueStudentQrMatrix } from "@/modules/students/id-card-codes";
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
// 3. Production-Ready 54 x 86 mm (Front & Back, QR-Only, Vector Icons) ID Cards PDF
// ============================================================================
export async function buildStudentIdCardsPdf(params: {
  schoolName: string;
  schoolLogoUrl?: string | null;
  students: StudentRecord[];
  settings: StudentSettingRecord;
  templateId?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  fontId?: string;
  layoutMode?: "cr80" | "a4";
  showLanyardSlot?: boolean;
  includeBleedMarks?: boolean;
}): Promise<PdfGenerationResult> {
  const {
    schoolName,
    students,
    settings,
    primaryColor,
    secondaryColor,
    accentColor,
    fontId,
    layoutMode = "cr80",
    showLanyardSlot = true,
    includeBleedMarks = false,
  } = params;
  const primaryTuple = hexToPdfRgb(primaryColor, [0.04, 0.14, 0.28]); // #0B2347 Navy
  const secondaryTuple = hexToPdfRgb(secondaryColor, [0.9, 0.66, 0.13]); // #E5A922 Gold
  const accentTuple = hexToPdfRgb(accentColor, [0.01, 0.52, 0.78]); // #0284C7 Sky Blue
  const toRgb = ([r, g, b]: [number, number, number]) => rgb(r, g, b);

  const primary = toRgb(primaryTuple);
  const secondary = toRgb(secondaryTuple);
  const accent = toRgb(accentTuple);

  const pdf = await PDFDocument.create();
  const [boldFontName, regularFontName] =
    fontId === "serif"
      ? [StandardFonts.TimesRomanBold, StandardFonts.TimesRoman]
      : fontId === "mono"
        ? [StandardFonts.CourierBold, StandardFonts.Courier]
        : [StandardFonts.HelveticaBold, StandardFonts.Helvetica];
  const bold = await pdf.embedFont(boldFontName);
  const regular = await pdf.embedFont(regularFontName);

  const cardW = CR80_PORTRAIT_SPEC.widthPt; // 153.07 pt (54 mm)
  const cardH = CR80_PORTRAIT_SPEC.heightPt; // 243.78 pt (86 mm)
  const bleedPt = includeBleedMarks ? CR80_PORTRAIT_SPEC.bleedPt : 0; // 8.50 pt (3 mm)

  const drawCropMarksOnPage = (
    page: ReturnType<typeof pdf.addPage>,
    x: number,
    y: number,
  ) => {
    const gap = 2;
    const len = 5.5;
    const corners = [
      [x, y, -1, -1],
      [x + cardW, y, 1, -1],
      [x, y + cardH, -1, 1],
      [x + cardW, y + cardH, 1, 1],
    ] as const;
    for (const [cx, cy, dx, dy] of corners) {
      page.drawLine({
        start: { x: cx + dx * gap, y: cy },
        end: { x: cx + dx * (gap + len), y: cy },
        thickness: 0.45,
        color: PDF_COLORS.muted,
      });
      page.drawLine({
        start: { x: cx, y: cy + dy * gap },
        end: { x: cx, y: cy + dy * (gap + len) },
        thickness: 0.45,
        color: PDF_COLORS.muted,
      });
    }
  };

  const drawRoundedRect = (
    page: ReturnType<typeof pdf.addPage>,
    opts: {
      x: number;
      y: number;
      width: number;
      height: number;
      radius: number;
      color?: ReturnType<typeof rgb>;
      borderColor?: ReturnType<typeof rgb>;
      borderWidth?: number;
    },
  ) => {
    const { x, y, width: w, height: h, radius, color, borderColor, borderWidth } = opts;
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    const path = `M ${r} 0 L ${w - r} 0 Q ${w} 0 ${w} ${r} L ${w} ${h - r} Q ${w} ${h} ${w - r} ${h} L ${r} ${h} Q 0 ${h} 0 ${h - r} L 0 ${r} Q 0 0 ${r} 0 Z`;
    page.drawSvgPath(path, {
      x,
      y: y + h,
      color,
      borderColor,
      borderWidth,
    });
  };

  const drawVectorIconBadge = (
    page: ReturnType<typeof pdf.addPage>,
    x: number,
    y: number,
    kind: "class" | "dob" | "blood" | "phone" | "guardian" | "emergency" | "house" | "pin",
  ) => {
    const sz = 6.6;
    const topY = y - 1.2 + sz;
    drawRoundedRect(page, {
      x,
      y: y - 1.2,
      width: sz,
      height: sz,
      radius: 1.5,
      color: primary,
    });

    // Draw crisp white vector SVG icon inside the 6.6 x 6.6 badge
    if (kind === "class") {
      // Graduation cap
      page.drawSvgPath("M 3.3 1.4 L 5.6 2.6 L 3.3 3.8 L 1.0 2.6 Z", {
        x,
        y: topY,
        color: PDF_COLORS.white,
      });
      page.drawSvgPath("M 1.9 3.3 L 1.9 4.7 Q 3.3 5.4 4.7 4.7 L 4.7 3.3", {
        x,
        y: topY,
        borderColor: PDF_COLORS.white,
        borderWidth: 0.55,
      });
    } else if (kind === "dob") {
      // Calendar
      page.drawSvgPath("M 1.4 1.8 L 5.2 1.8 L 5.2 5.2 L 1.4 5.2 Z", {
        x,
        y: topY,
        borderColor: PDF_COLORS.white,
        borderWidth: 0.55,
      });
      page.drawSvgPath("M 1.4 2.8 L 5.2 2.8 M 2.4 1.2 L 2.4 2.0 M 4.2 1.2 L 4.2 2.0", {
        x,
        y: topY,
        borderColor: PDF_COLORS.white,
        borderWidth: 0.55,
      });
    } else if (kind === "blood") {
      // Droplet
      page.drawSvgPath("M 3.3 1.2 Q 5.1 3.5 3.3 5.3 Q 1.5 3.5 3.3 1.2 Z", {
        x,
        y: topY,
        color: PDF_COLORS.white,
      });
    } else if (kind === "phone") {
      // Phone handset
      page.drawSvgPath("M 2.0 1.5 L 2.8 1.5 L 3.0 2.5 L 2.4 2.9 Q 2.9 3.8 3.7 4.2 L 4.1 3.6 L 5.1 3.8 L 5.1 4.8 Q 3.1 5.2 2.0 3.0 Z", {
        x,
        y: topY,
        color: PDF_COLORS.white,
      });
    } else if (kind === "guardian") {
      // Person
      page.drawCircle({ x: x + 3.3, y: topY - 2.1, size: 1.0, color: PDF_COLORS.white });
      page.drawSvgPath("M 1.6 5.2 Q 3.3 3.4 5.0 5.2 Z", {
        x,
        y: topY,
        color: PDF_COLORS.white,
      });
    } else if (kind === "emergency") {
      // Alert triangle
      page.drawSvgPath("M 3.3 1.3 L 5.4 5.1 L 1.2 5.1 Z", {
        x,
        y: topY,
        borderColor: PDF_COLORS.white,
        borderWidth: 0.6,
      });
    } else if (kind === "house") {
      // Home
      page.drawSvgPath("M 3.3 1.3 L 5.4 3.1 L 4.8 3.1 L 4.8 5.1 L 1.8 5.1 L 1.8 3.1 L 1.2 3.1 Z", {
        x,
        y: topY,
        color: PDF_COLORS.white,
      });
    } else {
      // Map pin
      page.drawSvgPath("M 3.3 1.3 Q 4.9 2.3 3.3 5.2 Q 1.7 2.3 3.3 1.3 Z", {
        x,
        y: topY,
        color: PDF_COLORS.white,
      });
    }
  };

  const drawQrMatrix = (
    page: ReturnType<typeof pdf.addPage>,
    payload: string,
    qrX: number,
    qrY: number,
    qrBoxSize: number,
  ) => {
    const qrMatrix = buildUniqueStudentQrMatrix(payload);
    const qrCell = qrBoxSize / qrMatrix.length;
    drawRoundedRect(page, {
      x: qrX - 1.5,
      y: qrY - 1.5,
      width: qrBoxSize + 3,
      height: qrBoxSize + 3,
      radius: 2,
      color: PDF_COLORS.white,
      borderColor: PDF_COLORS.border,
      borderWidth: 0.45,
    });
    qrMatrix.forEach((row, rIdx) => {
      row.forEach((isDark, cIdx) => {
        if (!isDark) return;
        page.drawRectangle({
          x: qrX + cIdx * qrCell,
          y: qrY + (qrMatrix.length - 1 - rIdx) * qrCell,
          width: qrCell,
          height: qrCell,
          color: primary,
        });
      });
    });
  };

  const drawCardChrome = (
    page: ReturnType<typeof pdf.addPage>,
    ox: number,
    oy: number,
    footerText: string,
  ) => {
    const topY = oy + cardH;
    const centerX = ox + cardW / 2;

    drawRoundedRect(page, {
      x: ox,
      y: oy,
      width: cardW,
      height: cardH,
      radius: layoutMode === "a4" || includeBleedMarks ? 6 : 0,
      color: PDF_COLORS.white,
      borderColor: layoutMode === "a4" && !includeBleedMarks ? PDF_COLORS.border : undefined,
      borderWidth: layoutMode === "a4" && !includeBleedMarks ? 0.5 : 0,
    });

    // Top wave
    page.drawSvgPath(`M 0 0 L ${cardW} 0 L ${cardW} 16 Q ${cardW / 2} 30 0 24 Z`, {
      x: ox,
      y: topY,
      color: secondary,
    });
    page.drawSvgPath(`M 0 0 L ${cardW} 0 L ${cardW} 11 Q ${cardW / 2} 24 0 18 Z`, {
      x: ox,
      y: topY,
      color: primary,
    });

    if (showLanyardSlot) {
      const slotW = 39.7;
      const slotH = 7.5;
      drawRoundedRect(page, {
        x: centerX - slotW / 2,
        y: topY - 12.2,
        width: slotW,
        height: slotH,
        radius: slotH / 2,
        color: rgb(0.95, 0.96, 0.98),
        borderColor: rgb(0.75, 0.8, 0.88),
        borderWidth: 0.6,
      });
    }

    // Bottom wave
    page.drawRectangle({ x: ox, y: oy + 17.5, width: cardW, height: 2, color: accent });
    page.drawRectangle({ x: ox, y: oy + 15.5, width: cardW, height: 2, color: secondary });
    page.drawRectangle({ x: ox, y: oy, width: cardW, height: 15.5, color: primary });

    const fClean = sanitizePdfText(footerText).slice(0, 36);
    const fW = bold.widthOfTextAtSize(fClean, 5.2);
    const iconW = 7.5;
    const totalFooterW = iconW + fW;
    const fStartX = Math.max(ox + 8, centerX - totalFooterW / 2);

    // White Calendar icon in bottom footer bar
    page.drawSvgPath("M 0.5 1.2 L 5.2 1.2 L 5.2 5.2 L 0.5 5.2 Z M 0.5 2.4 L 5.2 2.4", {
      x: fStartX,
      y: oy + 10.2,
      borderColor: PDF_COLORS.white,
      borderWidth: 0.55,
    });
    page.drawText(fClean, {
      x: fStartX + iconW,
      y: oy + 5.5,
      size: 5.2,
      font: bold,
      color: PDF_COLORS.white,
    });
  };

  const drawCardSide = (
    page: ReturnType<typeof pdf.addPage>,
    student: StudentRecord,
    side: "front" | "back",
    ox: number,
    oy: number,
  ) => {
    const topY = oy + cardH;
    const centerX = ox + cardW / 2;
    const qrPayload = `${student.schoolId}:${student.id}:${student.admissionNumber}`;

    const drawCentered = (
      text: string,
      y: number,
      size: number,
      font: typeof bold,
      color: ReturnType<typeof rgb>,
    ) => {
      const clean = sanitizePdfText(text);
      const width = font.widthOfTextAtSize(clean, size);
      page.drawText(clean, {
        x: Math.max(ox + 8, centerX - width / 2),
        y,
        size,
        font,
        color,
      });
    };

    const drawCenteredIconRow = (
      y: number,
      kind: "class" | "dob" | "blood" | "phone" | "guardian" | "emergency" | "house" | "pin",
      label: string,
      value: string,
    ) => {
      const blockW = 116;
      const startX = centerX - blockW / 2;
      drawVectorIconBadge(page, startX, y, kind);
      page.drawText(label, {
        x: startX + 9,
        y,
        size: 5.1,
        font: regular,
        color: PDF_COLORS.muted,
      });
      page.drawText(":", {
        x: startX + 49,
        y,
        size: 5.1,
        font: regular,
        color: PDF_COLORS.muted,
      });
      page.drawText(sanitizePdfText(value).slice(0, 20), {
        x: startX + 54,
        y,
        size: 5.1,
        font: bold,
        color: PDF_COLORS.ink,
      });
    };

    drawCardChrome(
      page,
      ox,
      oy,
      side === "front"
        ? `Academic Year: ${student.currentAcademicYear}`
        : settings.idCardConfig.motto || `Valid for AY ${student.currentAcademicYear}`,
    );

    // School Logo Crest Badge (Rounded) + Name
    const crestSize = 11.5;
    drawRoundedRect(page, {
      x: ox + 13,
      y: topY - 39.5,
      width: crestSize,
      height: crestSize,
      radius: 2.5,
      color: PDF_COLORS.white,
      borderColor: secondary,
      borderWidth: 0.9,
    });
    // Shield crest icon inside badge
    page.drawSvgPath("M 5.75 1.8 L 9.4 3.1 L 9.4 5.8 Q 9.4 8.5 5.75 9.8 Q 2.1 8.5 2.1 5.8 L 2.1 3.1 Z", {
      x: ox + 13,
      y: topY - 39.5 + crestSize,
      borderColor: primary,
      borderWidth: 0.7,
    });

    drawCentered(sanitizePdfText(schoolName).slice(0, 24), topY - 33, 7.2, bold, primary);
    drawCentered(
      sanitizePdfText(settings.idCardConfig.motto || "Official Student Identity Card").slice(0, 34),
      topY - 40.5,
      4.5,
      regular,
      PDF_COLORS.muted,
    );

    // Rounded Pill Badge with Gold Side Caps
    const pillW = 86;
    const pillH = 12;
    drawRoundedRect(page, {
      x: centerX - pillW / 2 - 3,
      y: topY - 56,
      width: pillW + 6,
      height: pillH,
      radius: pillH / 2,
      color: secondary,
    });
    drawRoundedRect(page, {
      x: centerX - pillW / 2,
      y: topY - 56,
      width: pillW,
      height: pillH,
      radius: pillH / 2,
      color: primary,
    });
    drawCentered(
      side === "front" ? "STUDENT ID CARD" : "IMPORTANT INFORMATION",
      topY - 52.3,
      5.5,
      bold,
      PDF_COLORS.white,
    );

    if (side === "front") {
      // Centered Rounded Photo / Initials Box
      const photoW = 42;
      const photoH = 46;
      const photoY = topY - 107;
      drawRoundedRect(page, {
        x: centerX - photoW / 2,
        y: photoY,
        width: photoW,
        height: photoH,
        radius: 6,
        color: rgb(0.95, 0.97, 1),
        borderColor: primary,
        borderWidth: 1,
      });
      const initials = sanitizePdfText(student.studentName, "ST").slice(0, 2).toUpperCase();
      drawCentered(initials, photoY + 18.5, 12.5, bold, primary);

      // Student Name + Rounded Gold-bordered ID pill
      drawCentered(
        sanitizePdfText(student.studentName).slice(0, 24),
        photoY - 11,
        8.2,
        bold,
        primary,
      );

      const idPillW = 88;
      const idPillH = 10;
      const idPillY = photoY - 23.5;
      drawRoundedRect(page, {
        x: centerX - idPillW / 2,
        y: idPillY,
        width: idPillW,
        height: idPillH,
        radius: idPillH / 2,
        color: PDF_COLORS.white,
        borderColor: secondary,
        borderWidth: 0.8,
      });
      drawCentered(
        `Student ID: ${sanitizePdfText(student.admissionNumber).slice(0, 16)}`,
        idPillY + 3,
        5,
        bold,
        primary,
      );

      // Centered & Vertically-Aligned Detail Rows with Vector Icons
      let rowY = idPillY - 11.5;
      drawCenteredIconRow(rowY, "class", "Class / Sec", `${student.currentGrade} - ${student.currentSection}`);
      rowY -= 8.8;
      if (student.dateOfBirth) {
        drawCenteredIconRow(rowY, "dob", "Date of Birth", student.dateOfBirth);
        rowY -= 8.8;
      }
      if (settings.idCardConfig.showBloodGroup) {
        drawCenteredIconRow(rowY, "blood", "Blood Group", student.bloodGroup || "N/A");
        rowY -= 8.8;
      }
      if (settings.idCardConfig.showGuardianPhone) {
        drawCenteredIconRow(rowY, "phone", "Parent", student.guardianPhone);
      }

      // Footer Divider + QR Code Only + Principal Signature
      const footerTopY = oy + 54;
      page.drawLine({
        start: { x: ox + 12, y: footerTopY },
        end: { x: ox + cardW - 12, y: footerTopY },
        thickness: 0.5,
        color: PDF_COLORS.border,
      });

      drawQrMatrix(page, qrPayload, ox + 26, oy + 28, 22);
      const admClean = sanitizePdfText(student.admissionNumber).slice(0, 16);
      const admW = bold.widthOfTextAtSize(admClean, 4.4);
      page.drawText(admClean, {
        x: ox + 26 + Math.max(0, (22 - admW) / 2),
        y: oy + 21.5,
        size: 4.4,
        font: bold,
        color: PDF_COLORS.muted,
      });

      page.drawLine({
        start: { x: centerX, y: oy + 24 },
        end: { x: centerX, y: oy + 50 },
        thickness: 0.5,
        color: PDF_COLORS.border,
      });

      // Principal Signature Flourish + Underline
      page.drawSvgPath("M 2 9 C 8 2 14 11 19 5 C 23 1 26 9 31 6 C 35 4 39 7 44 5", {
        x: centerX + 14,
        y: oy + 46,
        borderColor: primary,
        borderWidth: 0.75,
      });
      page.drawLine({
        start: { x: centerX + 14, y: oy + 34 },
        end: { x: ox + cardW - 16, y: oy + 34 },
        thickness: 0.8,
        color: secondary,
      });
      const sigW = bold.widthOfTextAtSize("Principal", 5.2);
      page.drawText("Principal", {
        x: centerX + 14 + (cardW - 30 - centerX + ox - sigW) / 2,
        y: oy + 26,
        size: 5.2,
        font: bold,
        color: primary,
      });
    } else {
      // BACK SIDE
      let rowY = topY - 74;
      if (settings.idCardConfig.showGuardianPhone) {
        drawCenteredIconRow(rowY, "guardian", "Guardian", student.guardianName);
        rowY -= 10;
      }
      if (settings.idCardConfig.showEmergencyContact) {
        drawCenteredIconRow(
          rowY,
          "emergency",
          "Emergency",
          student.emergencyContactPhone || student.guardianPhone,
        );
        rowY -= 10;
      }
      if (student.houseName) {
        drawCenteredIconRow(rowY, "house", "House", student.houseName);
        rowY -= 10;
      }
      const addr = [student.address?.addressLine1, student.address?.city]
        .filter(Boolean)
        .join(", ");
      if (addr) {
        drawCenteredIconRow(rowY, "pin", "Address", addr);
      }

      // Rounded Terms Box
      const boxY = oy + 62;
      drawRoundedRect(page, {
        x: ox + 12,
        y: boxY,
        width: cardW - 24,
        height: 44,
        radius: 5,
        color: rgb(0.97, 0.98, 0.99),
        borderColor: PDF_COLORS.border,
        borderWidth: 0.5,
      });
      drawCentered("Terms & Instructions", boxY + 34, 5.4, bold, primary);
      drawCentered("1. Property of the school & non-transferable.", boxY + 24, 4.4, regular, PDF_COLORS.ink);
      drawCentered("2. Must be worn inside campus at all times.", boxY + 15.5, 4.4, regular, PDF_COLORS.ink);
      drawCentered("3. If found, please return to school office.", boxY + 7, 4.4, regular, PDF_COLORS.ink);

      // Centered QR Verification
      drawQrMatrix(page, qrPayload, centerX - 13, oy + 29, 26);
      drawCentered(
        `Scan to Verify - ${student.admissionNumber}`,
        oy + 21.5,
        4.4,
        bold,
        PDF_COLORS.muted,
      );
    }

    if (includeBleedMarks) {
      drawCropMarksOnPage(page, ox, oy);
    }
  };

  if (layoutMode === "a4") {
    const a4W = 595.28;
    const a4H = 841.89;
    const cols = 3;
    const rows = 2;
    const gapX = 24;
    const gapY = 36;
    const startX = (a4W - (cols * cardW + (cols - 1) * gapX)) / 2;
    const startYTop = a4H - 72;

    const cardItems: Array<{ student: StudentRecord; side: "front" | "back" }> = [];
    for (const st of students) {
      cardItems.push({ student: st, side: "front" });
      cardItems.push({ student: st, side: "back" });
    }

    let page = pdf.addPage([a4W, a4H]);
    const drawSheetHeader = (p: ReturnType<typeof pdf.addPage>) => {
      p.drawText(`${sanitizePdfText(schoolName)} - Print Sheet (54 x 86 mm Front & Back, 300 DPI)`, {
        x: startX,
        y: a4H - 36,
        size: 9.5,
        font: bold,
        color: primary,
      });
    };
    drawSheetHeader(page);

    cardItems.forEach((item, idx) => {
      const slot = idx % (cols * rows);
      if (idx > 0 && slot === 0) {
        page = pdf.addPage([a4W, a4H]);
        drawSheetHeader(page);
      }
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const ox = startX + col * (cardW + gapX);
      const oy = startYTop - (row + 1) * cardH - row * gapY;
      drawCardSide(page, item.student, item.side, ox, oy);
    });
  } else {
    const pageW = cardW + bleedPt * 2;
    const pageH = cardH + bleedPt * 2;
    for (const student of students) {
      const frontPage = pdf.addPage([pageW, pageH]);
      drawCardSide(frontPage, student, "front", bleedPt, bleedPt);

      const backPage = pdf.addPage([pageW, pageH]);
      drawCardSide(backPage, student, "back", bleedPt, bleedPt);
    }
  }

  const bytes = await pdf.save();
  const single = students.length === 1;
  const suffix = layoutMode === "a4" ? "a4-sheet" : "54x86mm";
  const filename = single
    ? safePdfFilename(`${students[0]!.admissionNumber}-id-card-${suffix}`)
    : `student-id-cards-${suffix}.pdf`;

  return {
    buffer: Buffer.from(bytes),
    pageCount: pdf.getPageCount(),
    filename,
    documentType: "STUDENT_ID_CARD",
    auditEntityType: "StudentIdCards",
    auditEntityId: single ? students[0]!.id : "batch",
    auditDetails: {
      count: students.length,
      sides: "front+back",
      fontId: fontId ?? "sans",
      layoutMode,
      dimensionsMm: `${CR80_PORTRAIT_SPEC.widthMm}x${CR80_PORTRAIT_SPEC.heightMm}`,
      dpi: CR80_PORTRAIT_SPEC.dpi,
      showLanyardSlot,
      includeBleedMarks,
    },
  };
}
