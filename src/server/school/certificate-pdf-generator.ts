import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { IssuedCertificateRecord } from "@/modules/documents/types";

function sanitizePdfText(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapLines(text: string, maxCharsPerLine: number): string[] {
  const words = sanitizePdfText(text).split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!w) continue;
    if ((current + " " + w).trim().length > maxCharsPerLine) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = (current + " " + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildCertificatePdfBytes(params: {
  schoolName: string;
  schoolAddress?: string;
  certificate: IssuedCertificateRecord;
}): Promise<Uint8Array> {
  const { certificate } = params;
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  const pageWidth = 595.28; // A4 portrait
  const pageHeight = 841.89;
  const marginX = 44;
  const page = pdf.addPage([pageWidth, pageHeight]);

  // Decorative outer border
  page.drawRectangle({
    x: 24,
    y: 24,
    width: pageWidth - 48,
    height: pageHeight - 48,
    borderColor: rgb(0.35, 0.21, 0.85),
    borderWidth: 2,
  });

  // Top School Header Band
  page.drawRectangle({
    x: marginX,
    y: pageHeight - 118,
    width: pageWidth - marginX * 2,
    height: 74,
    color: rgb(0.35, 0.21, 0.85),
  });

  page.drawText(sanitizePdfText(params.schoolName).slice(0, 48), {
    x: marginX + 18,
    y: pageHeight - 72,
    size: 16,
    font: bold,
    color: rgb(1, 1, 1),
  });

  if (params.schoolAddress) {
    page.drawText(sanitizePdfText(params.schoolAddress).slice(0, 68), {
      x: marginX + 18,
      y: pageHeight - 92,
      size: 9.5,
      font: regular,
      color: rgb(0.9, 0.92, 1),
    });
  }

  page.drawText(`Cert No: ${sanitizePdfText(certificate.certificateNumber)}`, {
    x: pageWidth - marginX - 155,
    y: pageHeight - 72,
    size: 10,
    font: bold,
    color: rgb(1, 1, 1),
  });

  // Certificate Title
  page.drawText(sanitizePdfText(certificate.title).toUpperCase(), {
    x: marginX,
    y: pageHeight - 165,
    size: 15,
    font: bold,
    color: rgb(0.06, 0.07, 0.25),
  });

  page.drawText(sanitizePdfText(certificate.headerLine), {
    x: marginX,
    y: pageHeight - 186,
    size: 10,
    font: bold,
    color: rgb(0.35, 0.21, 0.85),
  });

  if (certificate.status === "REVOKED") {
    page.drawText("STATUS: REVOKED", {
      x: pageWidth - marginX - 130,
      y: pageHeight - 165,
      size: 11,
      font: bold,
      color: rgb(0.8, 0.12, 0.18),
    });
  }

  // Particulars summary box
  const boxY = pageHeight - 285;
  page.drawRectangle({
    x: marginX,
    y: boxY,
    width: pageWidth - marginX * 2,
    height: 80,
    color: rgb(0.97, 0.98, 1),
    borderColor: rgb(0.84, 0.86, 0.95),
    borderWidth: 1,
  });

  const rows: Array<[string, string, string, string]> = [
    ["Student Name:", certificate.studentName, "Admission No.:", certificate.admissionNumber],
    [
      "Class & Section:",
      `${certificate.className} - ${certificate.sectionName}`,
      "Academic Year:",
      certificate.academicYear,
    ],
    ["Parent / Guardian:", certificate.guardianName, "Issue Date:", certificate.issueDate],
  ];

  rows.forEach((row, idx) => {
    const y = boxY + 58 - idx * 20;
    page.drawText(row[0], { x: marginX + 12, y, size: 9, font: bold, color: rgb(0.28, 0.3, 0.45) });
    page.drawText(sanitizePdfText(row[1]).slice(0, 28), {
      x: marginX + 102,
      y,
      size: 9.5,
      font: regular,
      color: rgb(0.06, 0.07, 0.25),
    });
    page.drawText(row[2], { x: marginX + 275, y, size: 9, font: bold, color: rgb(0.28, 0.3, 0.45) });
    page.drawText(sanitizePdfText(row[3]).slice(0, 26), {
      x: marginX + 360,
      y,
      size: 9.5,
      font: regular,
      color: rgb(0.06, 0.07, 0.25),
    });
  });

  // Main Rendered Body Paragraph
  const bodyLines = wrapLines(certificate.renderedBody, 78);
  let cursorY = pageHeight - 335;
  for (const line of bodyLines) {
    page.drawText(line, {
      x: marginX,
      y: cursorY,
      size: 11,
      font: regular,
      color: rgb(0.08, 0.09, 0.25),
    });
    cursorY -= 19;
  }

  // Signatory Footer
  const footerY = 125;
  page.drawText(`Issued On: ${sanitizePdfText(certificate.issueDate)}`, {
    x: marginX,
    y: footerY + 12,
    size: 10,
    font: regular,
    color: rgb(0.28, 0.3, 0.45),
  });
  page.drawText("Official School Seal", {
    x: marginX,
    y: footerY - 8,
    size: 9,
    font: bold,
    color: rgb(0.45, 0.48, 0.62),
  });

  page.drawText(sanitizePdfText(certificate.signatoryName), {
    x: pageWidth - marginX - 150,
    y: footerY + 12,
    size: 11,
    font: bold,
    color: rgb(0.06, 0.07, 0.25),
  });
  page.drawText(sanitizePdfText(certificate.signatoryTitle), {
    x: pageWidth - marginX - 150,
    y: footerY - 6,
    size: 9.5,
    font: regular,
    color: rgb(0.28, 0.3, 0.45),
  });

  return pdf.save();
}
