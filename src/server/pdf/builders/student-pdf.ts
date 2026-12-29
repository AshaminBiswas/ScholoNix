import "server-only";
import { PDFDocument, PageSizes, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import type { ExamRecord, CalculatedStudentExamResult, GradingScaleConfig } from "@/modules/exams/types";
import {
  DEMO_REPORT_CARD_SAMPLE,
  resolveEffectiveReportCardTheme,
  type ReportCardCustomizationConfig,
} from "@/modules/exams/report-card-themes";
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
  getSchoolInitials,
  resolveSchoolBrand,
  safePdfFilename,
  sanitizePdfText,
  tryEmbedSchoolLogo,
  wrapTextToLines,
} from "../core";
import type { PdfGenerationResult, PdfSchoolBrand } from "../types";

// ============================================================================
// 1. Official 12-Theme Customizable Report Card PDF Engine (Single, Demo & Bulk)
// ============================================================================
function rgbFromHex(hex: string, fallback: [number, number, number]): RGB {
  const [r, g, b] = hexToPdfRgb(hex, fallback);
  return rgb(r, g, b);
}

function mixWithWhite(hex: string, whiteRatio: number, fallback: [number, number, number]): RGB {
  const [r, g, b] = hexToPdfRgb(hex, fallback);
  const w = Math.max(0, Math.min(1, whiteRatio));
  return rgb(r + (1 - r) * w, g + (1 - g) * w, b + (1 - b) * w);
}

function drawFrameBorder(
  page: PDFPage,
  pageW: number,
  pageH: number,
  theme: ReportCardCustomizationConfig,
  primary: RGB,
  secondary: RGB,
  accent: RGB,
): void {
  const pad = 16;
  if (theme.borderStyle === "none") return;

  if (theme.borderStyle === "double-frame") {
    page.drawRectangle({ x: pad, y: pad, width: pageW - pad * 2, height: pageH - pad * 2, borderColor: primary, borderWidth: 1.6 });
    page.drawRectangle({ x: pad + 5, y: pad + 5, width: pageW - (pad + 5) * 2, height: pageH - (pad + 5) * 2, borderColor: secondary, borderWidth: 0.9 });
    return;
  }

  if (theme.borderStyle === "bold-frame") {
    page.drawRectangle({ x: pad, y: pad, width: pageW - pad * 2, height: pageH - pad * 2, borderColor: primary, borderWidth: 3.2 });
    page.drawRectangle({ x: pad + 7, y: pad + 7, width: pageW - (pad + 7) * 2, height: pageH - (pad + 7) * 2, borderColor: secondary, borderWidth: 0.8 });
    return;
  }

  if (theme.borderStyle === "ornate") {
    page.drawRectangle({ x: pad, y: pad, width: pageW - pad * 2, height: pageH - pad * 2, borderColor: primary, borderWidth: 1.8 });
    page.drawRectangle({ x: pad + 6, y: pad + 6, width: pageW - (pad + 6) * 2, height: pageH - (pad + 6) * 2, borderColor: secondary, borderWidth: 1 });
    const corner = 18;
    const corners: Array<[number, number]> = [
      [pad - 1, pageH - pad - corner + 1],
      [pageW - pad - corner + 1, pageH - pad - corner + 1],
      [pad - 1, pad - 1],
      [pageW - pad - corner + 1, pad - 1],
    ];
    for (const [cx, cy] of corners) {
      page.drawRectangle({ x: cx, y: cy, width: corner, height: corner, borderColor: secondary, borderWidth: 1.6 });
      page.drawRectangle({ x: cx + 4, y: cy + 4, width: corner - 8, height: corner - 8, color: secondary });
    }
    return;
  }

  if (theme.borderStyle === "corner-accent") {
    page.drawRectangle({ x: pad + 2, y: pad + 2, width: pageW - (pad + 2) * 2, height: pageH - (pad + 2) * 2, borderColor: rgb(0.84, 0.87, 0.92), borderWidth: 0.7 });
    const arm = 34;
    const thick = 3;
    // TL
    page.drawRectangle({ x: pad, y: pageH - pad - thick, width: arm, height: thick, color: primary });
    page.drawRectangle({ x: pad, y: pageH - pad - arm, width: thick, height: arm, color: primary });
    // TR
    page.drawRectangle({ x: pageW - pad - arm, y: pageH - pad - thick, width: arm, height: thick, color: secondary });
    page.drawRectangle({ x: pageW - pad - thick, y: pageH - pad - arm, width: thick, height: arm, color: secondary });
    // BL
    page.drawRectangle({ x: pad, y: pad, width: arm, height: thick, color: secondary });
    page.drawRectangle({ x: pad, y: pad, width: thick, height: arm, color: secondary });
    // BR
    page.drawRectangle({ x: pageW - pad - arm, y: pad, width: arm, height: thick, color: primary });
    page.drawRectangle({ x: pageW - pad - thick, y: pad, width: thick, height: arm, color: primary });
    return;
  }

  if (theme.borderStyle === "left-stripe") {
    page.drawRectangle({ x: 0, y: 0, width: 10, height: pageH, color: primary });
    page.drawRectangle({ x: 10, y: 0, width: 3.5, height: pageH, color: secondary });
    page.drawRectangle({ x: pad + 10, y: pad, width: pageW - pad * 2 - 10, height: pageH - pad * 2, borderColor: rgb(0.88, 0.9, 0.95), borderWidth: 0.7 });
    return;
  }

  if (theme.borderStyle === "hairline") {
    page.drawRectangle({ x: pad + 4, y: pad + 4, width: pageW - (pad + 4) * 2, height: pageH - (pad + 4) * 2, borderColor: rgb(0.75, 0.78, 0.84), borderWidth: 0.8 });
    return;
  }

  // minimal
  page.drawRectangle({ x: pad + 2, y: pad + 2, width: pageW - (pad + 2) * 2, height: pageH - (pad + 2) * 2, borderColor: mixWithWhite(theme.accentHex, 0.65, [0.3, 0.35, 0.8]), borderWidth: 0.9 });
  page.drawRectangle({ x: pad + 2, y: pageH - pad - 5, width: pageW - (pad + 2) * 2, height: 3, color: accent });
}

function drawQrCode(
  page: PDFPage,
  payload: string,
  x: number,
  y: number,
  size: number,
  darkColor: RGB,
): void {
  const matrix = buildUniqueStudentQrMatrix(payload);
  const n = matrix.length;
  const cell = size / n;
  page.drawRectangle({ x: x - 2, y: y - 2, width: size + 4, height: size + 4, color: rgb(1, 1, 1), borderColor: rgb(0.82, 0.85, 0.9), borderWidth: 0.6 });
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r]?.[c]) {
        page.drawRectangle({
          x: x + c * cell,
          y: y + (n - 1 - r) * cell,
          width: cell + 0.12,
          height: cell + 0.12,
          color: darkColor,
        });
      }
    }
  }
}

function drawSchoolLogoOrCrest(
  page: PDFPage,
  school: PdfSchoolBrand,
  logoImage: PDFImage | null,
  x: number,
  y: number,
  boxSize: number,
  primary: RGB,
  secondary: RGB,
  bold: PDFFont,
  invert = false,
): void {
  page.drawRectangle({
    x,
    y,
    width: boxSize,
    height: boxSize,
    color: invert ? rgb(1, 1, 1) : mixWithWhite("#FFFFFF", 0, [1, 1, 1]),
    borderColor: invert ? secondary : primary,
    borderWidth: 1.2,
  });
  if (logoImage) {
    const scale = Math.min((boxSize - 6) / logoImage.width, (boxSize - 6) / logoImage.height);
    const drawW = logoImage.width * scale;
    const drawH = logoImage.height * scale;
    page.drawImage(logoImage, {
      x: x + (boxSize - drawW) / 2,
      y: y + (boxSize - drawH) / 2,
      width: drawW,
      height: drawH,
    });
    return;
  }
  const initials = getSchoolInitials(school.name);
  const fSize = boxSize * 0.36;
  const tw = bold.widthOfTextAtSize(initials, fSize);
  page.drawText(initials, {
    x: x + (boxSize - tw) / 2,
    y: y + (boxSize - fSize) / 2 + 2,
    size: fSize,
    font: bold,
    color: primary,
  });
}

function renderReportCardPage(
  pdfDoc: PDFDocument,
  params: {
    school: PdfSchoolBrand;
    exam: ExamRecord;
    result: CalculatedStudentExamResult;
    gradingScale: GradingScaleConfig;
    theme: ReportCardCustomizationConfig;
    regular: PDFFont;
    bold: PDFFont;
    logoImage: PDFImage | null;
    classAveragePct?: number | null;
    attendancePct?: number | null;
    isDemo?: boolean;
  },
): void {
  const { school, exam, result, gradingScale, theme, regular, bold, logoImage } = params;
  const [pageW, pageH] = PageSizes.A4;
  const page = pdfDoc.addPage([pageW, pageH]);

  const primary = rgbFromHex(theme.primaryHex, [0.12, 0.23, 0.54]);
  const secondary = rgbFromHex(theme.secondaryHex, [0.85, 0.47, 0.02]);
  const accent = rgbFromHex(theme.accentHex, [0.23, 0.51, 0.96]);
  const softPrimary = mixWithWhite(theme.primaryHex, 0.92, [0.94, 0.95, 1]);
  const softSecondary = mixWithWhite(theme.secondaryHex, 0.9, [1, 0.96, 0.88]);
  const ink = rgb(0.06, 0.09, 0.16);
  const muted = rgb(0.32, 0.36, 0.46);
  const hairline = rgb(0.84, 0.87, 0.92);

  const marginX = theme.borderStyle === "left-stripe" ? 40 : 34;
  const contentW = pageW - marginX * 2 - (theme.borderStyle === "left-stripe" ? 4 : 0);
  const isPublished = exam.status === "PUBLISHED" || Boolean(params.isDemo);

  // Outer Frame Border
  drawFrameBorder(page, pageW, pageH, theme, primary, secondary, accent);

  // Diagonal Watermark
  const watermarkLabel = !isPublished
    ? "DRAFT PREVIEW"
    : params.isDemo
      ? theme.watermarkText || "DEMO PREVIEW"
      : theme.watermarkText || "";
  if (watermarkLabel.trim()) {
    const cleanWm = sanitizePdfText(watermarkLabel).toUpperCase().slice(0, 26);
    const wmSize = Math.min(44, Math.max(26, Math.floor(pageW / 14)));
    page.drawText(cleanWm, {
      x: pageW * 0.2,
      y: pageH * 0.38,
      size: wmSize,
      font: bold,
      color: primary,
      opacity: 0.08,
      rotate: degrees(32),
    });
  }

  let y = pageH - 34;
  const schoolName = sanitizePdfText(school.name, "ScholoNix Academy").toUpperCase();
  const schoolAddress = [school.city, school.state].filter(Boolean).join(", ");
  const affiliationParts = [
    school.affiliationBoard ? `Affiliated to ${sanitizePdfText(school.affiliationBoard)}` : "",
    school.uniqueId ? `School Code: ${sanitizePdfText(school.uniqueId)}` : "",
  ].filter(Boolean);
  const contactParts = [
    school.contactPhone ? `Tel: ${sanitizePdfText(school.contactPhone)}` : "",
    school.contactEmail ? sanitizePdfText(school.contactEmail) : "",
  ].filter(Boolean);
  const badgeLabel = params.isDemo
    ? "DEMO CARD"
    : isPublished
      ? "OFFICIAL PUBLISHED"
      : "DRAFT PREVIEW";

  // ── Header Variants (6 distinct masthead architectures across 12 themes) ──
  if (theme.headerStyle === "centered-crest" || theme.headerStyle === "certificate") {
    const isCert = theme.headerStyle === "certificate";
    if (isCert) {
      page.drawRectangle({ x: marginX, y: y - 4, width: contentW, height: 3, color: secondary });
      y -= 10;
    }
    if (theme.showSchoolLogo) {
      drawSchoolLogoOrCrest(page, school, logoImage, pageW / 2 - 23, y - 46, 46, primary, secondary, bold);
      y -= 54;
    } else {
      y -= 6;
    }
    const nameSize = schoolName.length > 34 ? 14 : 17;
    const nw = bold.widthOfTextAtSize(schoolName, nameSize);
    page.drawText(schoolName, { x: Math.max(marginX, (pageW - nw) / 2), y: y - nameSize + 2, size: nameSize, font: bold, color: primary });
    y -= nameSize + 4;

    if (theme.showSchoolAddress && (schoolAddress || affiliationParts.length > 0)) {
      const addrLine = sanitizePdfText([schoolAddress, ...affiliationParts].filter(Boolean).join("  |  "));
      const aw = regular.widthOfTextAtSize(addrLine, 7.6);
      page.drawText(addrLine, { x: Math.max(marginX, (pageW - aw) / 2), y: y - 6, size: 7.6, font: regular, color: muted });
      y -= 11;
    }
    if (theme.showSchoolContact && contactParts.length > 0) {
      const cLine = contactParts.join("  |  ");
      const cw = regular.widthOfTextAtSize(cLine, 7.2);
      page.drawText(cLine, { x: Math.max(marginX, (pageW - cw) / 2), y: y - 5, size: 7.2, font: regular, color: muted });
      y -= 10;
    }
    if (theme.motto) {
      const mottoTxt = `"${sanitizePdfText(theme.motto)}"`;
      const mw = regular.widthOfTextAtSize(mottoTxt, 7.8);
      page.drawText(mottoTxt, { x: Math.max(marginX, (pageW - mw) / 2), y: y - 6, size: 7.8, font: regular, color: secondary });
      y -= 12;
    }
    y -= 4;
    const titleStrip = isCert ? "CERTIFICATE OF ACADEMIC PERFORMANCE" : "ACADEMIC REPORT CARD";
    const stripW = Math.min(contentW - 40, Math.max(220, bold.widthOfTextAtSize(titleStrip, 9.5) + 40));
    page.drawRectangle({ x: (pageW - stripW) / 2, y: y - 20, width: stripW, height: 20, color: primary });
    const tsw = bold.widthOfTextAtSize(titleStrip, 9.5);
    page.drawText(titleStrip, { x: (pageW - tsw) / 2, y: y - 13.5, size: 9.5, font: bold, color: rgb(1, 1, 1) });
    y -= 24;
    const subExam = sanitizePdfText(`${exam.title}  |  ${exam.term}  |  Academic Year ${exam.academicYear}`);
    const sew = bold.widthOfTextAtSize(subExam, 8.3);
    page.drawText(subExam, { x: Math.max(marginX, (pageW - sew) / 2), y: y - 8, size: 8.3, font: bold, color: ink });
    y -= 16;
  } else if (theme.headerStyle === "ribbon") {
    page.drawRectangle({ x: marginX, y: y - 6, width: contentW, height: 6, color: primary });
    page.drawRectangle({ x: marginX, y: y - 9, width: contentW, height: 2.5, color: secondary });
    y -= 16;
    const textStartX = theme.showSchoolLogo ? marginX + 56 : marginX;
    if (theme.showSchoolLogo) {
      drawSchoolLogoOrCrest(page, school, logoImage, marginX, y - 46, 46, primary, secondary, bold);
    }
    const nameSize = schoolName.length > 32 ? 14 : 16.5;
    page.drawText(schoolName, { x: textStartX, y: y - 13, size: nameSize, font: bold, color: primary });
    let lineY = y - 25;
    if (theme.showSchoolAddress && (schoolAddress || affiliationParts.length > 0)) {
      page.drawText(sanitizePdfText([schoolAddress, ...affiliationParts].filter(Boolean).join(" | ")), { x: textStartX, y: lineY, size: 7.5, font: regular, color: muted });
      lineY -= 10;
    }
    if (theme.showSchoolContact && contactParts.length > 0) {
      page.drawText(contactParts.join(" | "), { x: textStartX, y: lineY, size: 7.2, font: regular, color: muted });
      lineY -= 10;
    }
    if (theme.motto) {
      page.drawText(sanitizePdfText(theme.motto), { x: textStartX, y: lineY, size: 7.3, font: regular, color: secondary });
    }
    // Right badge
    const bw = bold.widthOfTextAtSize(badgeLabel, 7) + 16;
    page.drawRectangle({ x: marginX + contentW - bw, y: y - 22, width: bw, height: 18, color: softSecondary, borderColor: secondary, borderWidth: 0.8 });
    page.drawText(badgeLabel, { x: marginX + contentW - bw + 8, y: y - 15.5, size: 7, font: bold, color: secondary });
    y -= 54;
    page.drawRectangle({ x: marginX, y: y - 20, width: contentW, height: 20, color: softPrimary, borderColor: primary, borderWidth: 0.6 });
    page.drawText(sanitizePdfText(`PROGRESS REPORT  |  ${exam.title} (${exam.term})  -  AY ${exam.academicYear}`), { x: marginX + 10, y: y - 13.5, size: 8.5, font: bold, color: primary });
    y -= 28;
  } else if (theme.headerStyle === "split-modern" || theme.headerStyle === "editorial") {
    const isEditorial = theme.headerStyle === "editorial";
    if (isEditorial) {
      page.drawRectangle({ x: marginX, y: y - 58, width: 5, height: 58, color: secondary });
    }
    const leftPad = isEditorial ? 12 : 0;
    const textX = marginX + leftPad + (theme.showSchoolLogo ? 52 : 0);
    if (theme.showSchoolLogo) {
      drawSchoolLogoOrCrest(page, school, logoImage, marginX + leftPad, y - 46, 44, primary, secondary, bold);
    }
    const nameSize = schoolName.length > 30 ? 13 : 15.5;
    page.drawText(schoolName, { x: textX, y: y - 14, size: nameSize, font: bold, color: ink });
    let subY = y - 25;
    if (theme.showSchoolAddress && (schoolAddress || affiliationParts.length > 0)) {
      page.drawText(sanitizePdfText([schoolAddress, ...affiliationParts].filter(Boolean).join(" | ")), { x: textX, y: subY, size: 7.4, font: regular, color: muted });
      subY -= 9.5;
    }
    if (theme.showSchoolContact && contactParts.length > 0) {
      page.drawText(contactParts.join(" | "), { x: textX, y: subY, size: 7, font: regular, color: muted });
      subY -= 9.5;
    }
    if (theme.motto) {
      page.drawText(sanitizePdfText(theme.motto), { x: textX, y: subY, size: 7.2, font: regular, color: primary });
    }
    // Right exam card
    const rightBoxW = 148;
    const rx = marginX + contentW - rightBoxW;
    page.drawRectangle({ x: rx, y: y - 50, width: rightBoxW, height: 48, color: primary });
    page.drawText("REPORT CARD", { x: rx + 10, y: y - 17, size: 9, font: bold, color: rgb(1, 1, 1) });
    page.drawText(sanitizePdfText(exam.term, "Term"), { x: rx + 10, y: y - 29, size: 7.5, font: regular, color: rgb(0.92, 0.94, 1) });
    page.drawText(sanitizePdfText(`AY ${exam.academicYear}`), { x: rx + 10, y: y - 40, size: 7.2, font: bold, color: softSecondary });
    y -= 60;
    page.drawLine({ start: { x: marginX, y }, end: { x: marginX + contentW, y }, thickness: 1.2, color: primary });
    y -= 10;
  } else {
    // Classic full-width solid banner (Modern Indigo default)
    const bannerH = 74;
    page.drawRectangle({ x: marginX, y: y - bannerH, width: contentW, height: bannerH, color: primary });
    page.drawRectangle({ x: marginX, y: y - bannerH, width: contentW, height: 4, color: secondary });
    const textX = theme.showSchoolLogo ? marginX + 60 : marginX + 14;
    if (theme.showSchoolLogo) {
      drawSchoolLogoOrCrest(page, school, logoImage, marginX + 10, y - bannerH + 15, 44, primary, secondary, bold, true);
    }
    const nameSize = schoolName.length > 30 ? 13 : 15.5;
    page.drawText(schoolName, { x: textX, y: y - 20, size: nameSize, font: bold, color: rgb(1, 1, 1) });
    page.drawText(sanitizePdfText(`${exam.title}  |  ${exam.term}`), { x: textX, y: y - 34, size: 8.8, font: bold, color: softSecondary });
    const detailLine = [
      theme.showSchoolAddress ? schoolAddress : "",
      theme.showSchoolAddress ? affiliationParts.join(" | ") : "",
      theme.showSchoolContact ? contactParts.join(" | ") : "",
    ]
      .filter(Boolean)
      .join("  |  ");
    if (detailLine) {
      page.drawText(sanitizePdfText(detailLine).slice(0, 78), { x: textX, y: y - 47, size: 6.8, font: regular, color: rgb(0.9, 0.93, 1) });
    }
    if (theme.motto) {
      page.drawText(sanitizePdfText(theme.motto).slice(0, 72), { x: textX, y: y - 59, size: 6.8, font: regular, color: rgb(0.84, 0.88, 1) });
    }
    const bw = bold.widthOfTextAtSize(badgeLabel, 6.8) + 14;
    page.drawRectangle({ x: marginX + contentW - bw - 10, y: y - 25, width: bw, height: 15, color: rgb(1, 1, 1) });
    page.drawText(badgeLabel, { x: marginX + contentW - bw - 3, y: y - 20, size: 6.8, font: bold, color: primary });
    page.drawText(sanitizePdfText(`AY: ${exam.academicYear}`), { x: marginX + contentW - 110, y: y - 42, size: 7.4, font: bold, color: rgb(1, 1, 1) });
    page.drawText(sanitizePdfText(`Adm: ${result.admissionNumber}`), { x: marginX + contentW - 110, y: y - 54, size: 7.2, font: regular, color: rgb(0.9, 0.93, 1) });
    y -= bannerH + 10;
  }

  // ── KPI Summary Strip ──
  const kpiItems: Array<{ label: string; value: string; accentColor?: RGB; bg?: RGB }> = [
    {
      label: "RESULT",
      value: result.overallStatus,
      accentColor:
        result.overallStatus === "PASS"
          ? rgb(0.02, 0.47, 0.32)
          : result.overallStatus === "FAIL"
            ? rgb(0.75, 0.12, 0.19)
            : rgb(0.68, 0.38, 0.04),
      bg:
        result.overallStatus === "PASS"
          ? rgb(0.92, 0.99, 0.95)
          : result.overallStatus === "FAIL"
            ? rgb(1, 0.94, 0.94)
            : rgb(1, 0.97, 0.88),
    },
    { label: "TOTAL SCORE", value: `${result.totalObtainedMarks} / ${result.totalMaxMarks}` },
    { label: "PERCENTAGE", value: `${result.percentage}%`, accentColor: primary },
    { label: "GRADE", value: result.grade, accentColor: secondary },
  ];
  if (theme.showRank) {
    kpiItems.push({ label: "CLASS RANK", value: result.classRank ? `#${result.classRank}` : "N/A" });
  }
  if (theme.showClassAverage && params.classAveragePct !== null && params.classAveragePct !== undefined) {
    kpiItems.push({ label: "CLASS AVG", value: `${params.classAveragePct}%` });
  }

  const gap = 6;
  const cardW = (contentW - gap * (kpiItems.length - 1)) / kpiItems.length;
  const cardH = 38;
  kpiItems.forEach((item, idx) => {
    const cx = marginX + idx * (cardW + gap);
    page.drawRectangle({
      x: cx,
      y: y - cardH,
      width: cardW,
      height: cardH,
      color: item.bg ?? softPrimary,
      borderColor: hairline,
      borderWidth: 0.7,
    });
    page.drawText(item.label, { x: cx + 7, y: y - 12, size: 6.1, font: bold, color: muted });
    page.drawText(sanitizePdfText(item.value), { x: cx + 7, y: y - 28, size: 11.2, font: bold, color: item.accentColor ?? ink });
  });
  y -= cardH + 11;

  // ── Candidate Profile Grid ──
  page.drawRectangle({ x: marginX, y: y - 15, width: 3.5, height: 12, color: primary });
  page.drawText("CANDIDATE PROFILE", { x: marginX + 8, y: y - 12, size: 8.2, font: bold, color: primary });
  y -= 18;

  const profileRows: Array<[string, string, string, string]> = [
    ["Student Name", result.studentName, "Admission No.", result.admissionNumber],
    ["Class & Section", `${result.className} - ${result.sectionName}`, "Examination", `${exam.title} (${exam.term})`],
    [
      "Academic Year",
      exam.academicYear,
      theme.showAttendance ? "Attendance" : "Subjects",
      theme.showAttendance
        ? params.attendancePct !== null && params.attendancePct !== undefined
          ? `${params.attendancePct}%`
          : "On File"
        : String(result.subjectsCount),
    ],
  ];
  const profH = profileRows.length * 19 + 8;
  page.drawRectangle({ x: marginX, y: y - profH, width: contentW, height: profH, color: rgb(0.985, 0.99, 1), borderColor: hairline, borderWidth: 0.7 });
  profileRows.forEach(([l1, v1, l2, v2], rIdx) => {
    const ry = y - 15 - rIdx * 19;
    page.drawText(l1.toUpperCase(), { x: marginX + 10, y: ry, size: 6.2, font: bold, color: muted });
    page.drawText(sanitizePdfText(v1).slice(0, 32), { x: marginX + 82, y: ry, size: 8.3, font: bold, color: ink });
    page.drawText(l2.toUpperCase(), { x: marginX + contentW * 0.52, y: ry, size: 6.2, font: bold, color: muted });
    page.drawText(sanitizePdfText(v2).slice(0, 32), { x: marginX + contentW * 0.52 + 72, y: ry, size: 8.3, font: bold, color: ink });
    if (rIdx < profileRows.length - 1) {
      page.drawLine({ start: { x: marginX + 8, y: ry - 5 }, end: { x: marginX + contentW - 8, y: ry - 5 }, thickness: 0.4, color: hairline });
    }
  });
  y -= profH + 12;

  // ── Subject-Wise Marks Breakdown Table ──
  page.drawRectangle({ x: marginX, y: y - 15, width: 3.5, height: 12, color: secondary });
  page.drawText("SCHOLASTIC PERFORMANCE — SUBJECT BREAKDOWN", { x: marginX + 8, y: y - 12, size: 8.2, font: bold, color: primary });
  y -= 18;

  const subjectCount = Math.max(1, result.subjects.length);
  const compactRowH =
    theme.compactSinglePage && subjectCount > 10
      ? 16
      : theme.compactSinglePage && subjectCount > 7
        ? 18
        : 21;
  const tblFontSize = compactRowH <= 16 ? 7.2 : 8;
  const colWidths = [
    contentW * 0.06,
    contentW * 0.3,
    contentW * 0.09,
    contentW * 0.09,
    contentW * 0.11,
    contentW * 0.09,
    contentW * 0.09,
    contentW * 0.17,
  ];
  const headers = ["#", "Subject", "Max", "Pass", "Obtained", "%", "Grade", "Status"];

  const headerH = 21;
  page.drawRectangle({ x: marginX, y: y - headerH, width: contentW, height: headerH, color: primary });
  let hx = marginX;
  headers.forEach((h, i) => {
    page.drawText(h, { x: hx + 5, y: y - 13.5, size: 7.4, font: bold, color: rgb(1, 1, 1) });
    hx += colWidths[i]!;
  });
  y -= headerH;

  result.subjects.forEach((subj, idx) => {
    if (idx % 2 === 1) {
      page.drawRectangle({ x: marginX, y: y - compactRowH, width: contentW, height: compactRowH, color: softPrimary });
    }
    const vals = [
      String(idx + 1),
      sanitizePdfText(subj.subjectName).slice(0, 30),
      String(subj.maxMarks),
      String(subj.passingMarks),
      subj.isAbsent ? "AB" : subj.marksObtained !== null ? String(subj.marksObtained) : "-",
      subj.percentage !== null ? `${subj.percentage}%` : "-",
      subj.grade,
      subj.status,
    ];
    let rx = marginX;
    vals.forEach((val, ci) => {
      const colColor =
        ci === 7
          ? subj.status === "PASS"
            ? rgb(0.02, 0.47, 0.32)
            : subj.status === "FAIL" || subj.status === "ABSENT"
              ? rgb(0.75, 0.12, 0.19)
              : muted
          : ci === 6
            ? primary
            : ink;
      page.drawText(val, {
        x: rx + 5,
        y: y - compactRowH + (compactRowH - tblFontSize) / 2 + 1,
        size: tblFontSize,
        font: ci === 1 || ci === 4 || ci === 6 || ci === 7 ? bold : regular,
        color: colColor,
      });
      rx += colWidths[ci]!;
    });
    page.drawLine({ start: { x: marginX, y: y - compactRowH }, end: { x: marginX + contentW, y: y - compactRowH }, thickness: 0.4, color: hairline });
    y -= compactRowH;
  });

  // Total Summary Row
  const totalH = 22;
  page.drawRectangle({ x: marginX, y: y - totalH, width: contentW, height: totalH, color: softSecondary, borderColor: secondary, borderWidth: 0.8 });
  const totalVals = [
    "",
    "OVERALL TOTAL / SUMMARY",
    String(result.totalMaxMarks),
    "-",
    String(result.totalObtainedMarks),
    `${result.percentage}%`,
    result.grade,
    result.overallStatus,
  ];
  let tx = marginX;
  totalVals.forEach((val, ci) => {
    page.drawText(val, { x: tx + 5, y: y - 14.5, size: 7.9, font: bold, color: ink });
    tx += colWidths[ci]!;
  });
  y -= totalH + 10;

  // ── Remarks + Grading Scale + Optional QR Verification ──
  const qrReserveW = theme.showQrVerification ? 78 : 0;
  const infoW = contentW - (qrReserveW ? qrReserveW + 10 : 0);

  if (theme.showRemarks) {
    const remarkText =
      result.overallStatus === "PASS"
        ? result.percentage >= 85
          ? "Outstanding academic performance. Keep striving for excellence!"
          : "Commendable effort and steady progress. Keep up the good work."
        : result.overallStatus === "FAIL"
          ? "Needs focused revision and consistent practice in weak subjects."
          : "Evaluation in progress — provisional marksheet pending completion.";
    const rLines = wrapTextToLines(remarkText, regular, 7.6, infoW - 16);
    const boxH = Math.max(30, rLines.length * 10 + 18);
    page.drawRectangle({ x: marginX, y: y - boxH, width: infoW, height: boxH, color: rgb(0.985, 0.99, 1), borderColor: hairline, borderWidth: 0.7 });
    page.drawText("TEACHER / PRINCIPAL REMARKS", { x: marginX + 8, y: y - 10, size: 6.2, font: bold, color: primary });
    rLines.forEach((ln, li) => {
      page.drawText(ln, { x: marginX + 8, y: y - 21 - li * 10, size: 7.6, font: regular, color: ink });
    });
    if (theme.showQrVerification) {
      const qrPayload = `${school.slug}|${exam.id}|${result.admissionNumber}|${result.percentage}|${result.grade}|${exam.status}`;
      drawQrCode(page, qrPayload, marginX + infoW + 14, y - 62, 60, primary);
      const vTxt = "Scan / Ref Verify";
      const vw = regular.widthOfTextAtSize(vTxt, 6);
      page.drawText(vTxt, { x: marginX + infoW + 14 + (60 - vw) / 2, y: y - 71, size: 6, font: regular, color: muted });
    }
    y -= boxH + 8;
  } else if (theme.showQrVerification) {
    const qrPayload = `${school.slug}|${exam.id}|${result.admissionNumber}|${result.percentage}|${result.grade}|${exam.status}`;
    drawQrCode(page, qrPayload, marginX + contentW - 64, y - 60, 58, primary);
    y -= 66;
  }

  if (theme.showGradeScale) {
    const scaleStr = gradingScale.bands
      .map((b) => `${b.grade} (${b.minPercentage}-${b.maxPercentage}%)`)
      .join("  |  ");
    const sLines = wrapTextToLines(`Pass Min: ${gradingScale.overallPassPercentage}%  |  ${scaleStr}`, regular, 6.8, infoW - 14);
    const sBoxH = Math.max(24, sLines.length * 9 + 14);
    page.drawRectangle({ x: marginX, y: y - sBoxH, width: infoW, height: sBoxH, color: softPrimary, borderColor: hairline, borderWidth: 0.6 });
    page.drawText("GRADING SCALE LEGEND", { x: marginX + 8, y: y - 9.5, size: 6, font: bold, color: primary });
    sLines.forEach((ln, li) => {
      page.drawText(ln, { x: marginX + 8, y: y - 19 - li * 9, size: 6.8, font: regular, color: ink });
    });
    y -= sBoxH + 10;
  }

  // ── Signature Blocks (anchored neatly above footer) ──
  const footerY = 30;
  if (theme.showSignatures) {
    const sigY = Math.max(footerY + 46, Math.min(y - 26, 128));
    const sigCols = [
      { title: sanitizePdfText(theme.signatureLeftLabel, "Class Teacher"), sub: `${result.className} - ${result.sectionName}` },
      { title: sanitizePdfText(theme.signatureCenterLabel, "Controller of Exams"), sub: exam.title },
      { title: sanitizePdfText(theme.signatureRightLabel, "Principal"), sub: school.name },
    ];
    const sigW = contentW / 3;
    sigCols.forEach((sc, si) => {
      const sx = marginX + si * sigW;
      const lineStart = sx + 12;
      const lineEnd = sx + sigW - 12;
      page.drawLine({ start: { x: lineStart, y: sigY }, end: { x: lineEnd, y: sigY }, thickness: 0.8, color: muted });
      const tw = bold.widthOfTextAtSize(sc.title, 7.6);
      page.drawText(sc.title, { x: sx + (sigW - tw) / 2, y: sigY - 11, size: 7.6, font: bold, color: ink });
      const subClean = sanitizePdfText(sc.sub).slice(0, 26);
      const sw = regular.widthOfTextAtSize(subClean, 6.4);
      page.drawText(subClean, { x: sx + (sigW - sw) / 2, y: sigY - 20, size: 6.4, font: regular, color: muted });
    });
  }

  // ── Footer Note ──
  page.drawLine({ start: { x: marginX, y: footerY + 11 }, end: { x: marginX + contentW, y: footerY + 11 }, thickness: 0.5, color: hairline });
  const footLeft = sanitizePdfText(theme.footerNote, "Official academic report card.").slice(0, 80);
  page.drawText(footLeft, { x: marginX, y: footerY + 2, size: 6.2, font: regular, color: muted });
  const footRight = sanitizePdfText(`Theme: ${theme.themeId}  |  Adm: ${result.admissionNumber}  |  ${exam.endDate}`);
  const frw = regular.widthOfTextAtSize(footRight, 6.2);
  page.drawText(footRight, { x: marginX + contentW - frw, y: footerY + 2, size: 6.2, font: regular, color: muted });
}

export async function buildReportCardPdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  schoolBrand?: PdfSchoolBrand;
  exam: ExamRecord;
  result: CalculatedStudentExamResult;
  gradingScale: GradingScaleConfig;
  themeConfig?: Partial<ReportCardCustomizationConfig> | null;
  classAveragePct?: number | null;
  attendancePct?: number | null;
  isDemo?: boolean;
}): Promise<PdfGenerationResult> {
  const { exam, result, gradingScale } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: params.schoolId,
      fallbackName: params.schoolName,
      fallbackSlug: params.schoolSlug ?? "school",
    }));

  const theme = resolveEffectiveReportCardTheme(params.themeConfig);
  const pdfDoc = await PDFDocument.create();
  const isSerif = theme.fontStyle === "serif";
  const [regular, bold, logoImage] = await Promise.all([
    pdfDoc.embedFont(isSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica),
    pdfDoc.embedFont(isSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold),
    theme.showSchoolLogo ? tryEmbedSchoolLogo(pdfDoc, school.logoUrl) : Promise.resolve(null),
  ]);

  renderReportCardPage(pdfDoc, {
    school,
    exam,
    result,
    gradingScale,
    theme,
    regular,
    bold,
    logoImage,
    classAveragePct: params.classAveragePct ?? null,
    attendancePct: params.attendancePct ?? null,
    isDemo: params.isDemo,
  });

  const bytes = await pdfDoc.save();
  return {
    buffer: Buffer.from(bytes),
    pageCount: pdfDoc.getPageCount(),
    filename: safePdfFilename(
      params.isDemo
        ? `demo-report-card-${theme.themeId}`
        : `report-card-${result.admissionNumber || result.studentName}-${exam.term}`,
    ),
    documentType: "REPORT_CARD",
    auditEntityType: "ExamReportCard",
    auditEntityId: result.studentId,
    auditDetails: {
      examId: exam.id,
      themeId: theme.themeId,
      percentage: result.percentage,
      status: result.overallStatus,
      isDemo: Boolean(params.isDemo),
    },
  };
}

export async function buildDemoReportCardPdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  schoolBrand?: PdfSchoolBrand;
  gradingScale: GradingScaleConfig;
  themeConfig?: Partial<ReportCardCustomizationConfig> | null;
}): Promise<PdfGenerationResult> {
  return buildReportCardPdf({
    schoolId: params.schoolId,
    schoolName: params.schoolName,
    schoolSlug: params.schoolSlug,
    schoolBrand: params.schoolBrand,
    exam: { ...DEMO_REPORT_CARD_SAMPLE.exam, schoolId: params.schoolId },
    result: DEMO_REPORT_CARD_SAMPLE.result,
    gradingScale: params.gradingScale,
    themeConfig: params.themeConfig,
    classAveragePct: DEMO_REPORT_CARD_SAMPLE.classAveragePct,
    attendancePct: DEMO_REPORT_CARD_SAMPLE.attendancePct,
    isDemo: true,
  });
}

export async function buildBulkClassReportCardsPdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  schoolBrand?: PdfSchoolBrand;
  exam: ExamRecord;
  className: string;
  sectionName: string;
  results: CalculatedStudentExamResult[];
  gradingScale: GradingScaleConfig;
  themeConfig?: Partial<ReportCardCustomizationConfig> | null;
  classAveragePct?: number | null;
}): Promise<PdfGenerationResult> {
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: params.schoolId,
      fallbackName: params.schoolName,
      fallbackSlug: params.schoolSlug ?? "school",
    }));

  const theme = resolveEffectiveReportCardTheme(params.themeConfig);
  const pdfDoc = await PDFDocument.create();
  const isSerif = theme.fontStyle === "serif";
  const [regular, bold, logoImage] = await Promise.all([
    pdfDoc.embedFont(isSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica),
    pdfDoc.embedFont(isSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold),
    theme.showSchoolLogo ? tryEmbedSchoolLogo(pdfDoc, school.logoUrl) : Promise.resolve(null),
  ]);

  // Sort predictably by admission number / roll so teachers can hand out sheets easily
  const sorted = [...params.results].sort((a, b) =>
    a.admissionNumber.localeCompare(b.admissionNumber),
  );

  for (const studentResult of sorted) {
    renderReportCardPage(pdfDoc, {
      school,
      exam: params.exam,
      result: studentResult,
      gradingScale: params.gradingScale,
      theme,
      regular,
      bold,
      logoImage,
      classAveragePct: params.classAveragePct ?? null,
    });
  }

  const bytes = await pdfDoc.save();
  const sectionLabel = params.sectionName && params.sectionName !== "ALL" ? `-${params.sectionName}` : "-all";
  return {
    buffer: Buffer.from(bytes),
    pageCount: pdfDoc.getPageCount(),
    filename: safePdfFilename(
      `bulk-report-cards-${params.className}${sectionLabel}-${params.exam.term}`,
    ),
    documentType: "REPORT_CARD",
    auditEntityType: "ExamReportCardBulk",
    auditEntityId: `${params.exam.id}:${params.className}${sectionLabel}`,
    auditDetails: {
      examId: params.exam.id,
      className: params.className,
      sectionName: params.sectionName,
      studentCount: sorted.length,
      themeId: theme.themeId,
    },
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
