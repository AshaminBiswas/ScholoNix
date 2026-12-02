import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ReportTableSection } from "@/modules/reports/types";

function sanitizePdfCell(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeSpreadsheetCell(val: string | number | null | undefined): string {
  const str = String(val ?? "").replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildReportCsv(section: ReportTableSection): string {
  const escapeCsv = (raw: string) => {
    const safe = sanitizeSpreadsheetCell(raw);
    if (safe.includes(",") || safe.includes('"')) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const lines = [
    section.columns.map(escapeCsv).join(","),
    ...section.rows.map((r) => r.map(escapeCsv).join(",")),
  ];
  return lines.join("\r\n");
}

export function buildReportExcelXml(params: {
  schoolName: string;
  generatedAtIso: string;
  section: ReportTableSection;
}): string {
  const { section } = params;
  const sheetName = escapeXml(section.domain.slice(0, 28));

  const rowXml = (cells: string[], styleId?: string) =>
    `<Row>${cells
      .map((c) => {
        const clean = escapeXml(sanitizeSpreadsheetCell(c));
        const styleAttr = styleId ? ` ss:StyleID="${styleId}"` : "";
        return `<Cell${styleAttr}><Data ss:Type="String">${clean}</Data></Cell>`;
      })
      .join("")}</Row>`;

  const kpiLine = section.kpis.map((k) => `${k.label}: ${k.value}`).join(" | ");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"',
    ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    "<Styles>",
    '<Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#4F27E8" ss:Pattern="Solid"/></Style>',
    '<Style ss:ID="Title"><Font ss:Bold="1" ss:Size="13"/></Style>',
    "</Styles>",
    `<Worksheet ss:Name="${sheetName}">`,
    "<Table>",
    rowXml([`${params.schoolName} - ${section.title}`], "Title"),
    rowXml([`Generated: ${params.generatedAtIso.slice(0, 10)}`, kpiLine]),
    rowXml(section.columns, "Header"),
    ...section.rows.map((r) => rowXml(r)),
    "</Table>",
    "</Worksheet>",
    "</Workbook>",
  ].join("");
}

export async function buildReportPdfBytes(params: {
  schoolName: string;
  generatedAtIso: string;
  section: ReportTableSection;
}): Promise<Uint8Array> {
  const { section } = params;
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  const pageWidth = 841.89; // A4 landscape for readable multi-column tables
  const pageHeight = 595.28;
  const marginX = 36;
  const usableWidth = pageWidth - marginX * 2;
  const colCount = Math.max(1, section.columns.length);
  const colWidth = usableWidth / colCount;

  let page = pdf.addPage([pageWidth, pageHeight]);

  const drawHeader = () => {
    page.drawRectangle({
      x: marginX,
      y: pageHeight - 78,
      width: usableWidth,
      height: 46,
      color: rgb(0.31, 0.16, 0.85),
    });
    page.drawText(sanitizePdfCell(params.schoolName).slice(0, 56), {
      x: marginX + 12,
      y: pageHeight - 50,
      size: 13,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(sanitizePdfCell(`${section.title} · ${params.generatedAtIso.slice(0, 10)}`), {
      x: marginX + 12,
      y: pageHeight - 67,
      size: 9,
      font: regular,
      color: rgb(0.9, 0.92, 1),
    });
  };

  drawHeader();

  // KPI strip
  const kpiText = section.kpis.map((k) => `${k.label}: ${k.value}`).join("   |   ");
  page.drawText(sanitizePdfCell(kpiText).slice(0, 130), {
    x: marginX,
    y: pageHeight - 98,
    size: 9,
    font: bold,
    color: rgb(0.08, 0.09, 0.25),
  });

  const drawTableHeader = (yPos: number) => {
    page.drawRectangle({
      x: marginX,
      y: yPos - 6,
      width: usableWidth,
      height: 20,
      color: rgb(0.94, 0.95, 0.99),
    });
    section.columns.forEach((col, idx) => {
      page.drawText(sanitizePdfCell(col).slice(0, Math.floor(colWidth / 5.2)), {
        x: marginX + idx * colWidth + 4,
        y: yPos,
        size: 8.5,
        font: bold,
        color: rgb(0.1, 0.12, 0.35),
      });
    });
  };

  let cursorY = pageHeight - 124;
  drawTableHeader(cursorY);
  cursorY -= 22;

  const maxChars = Math.max(8, Math.floor(colWidth / 5.2));
  const boundedRows = section.rows.slice(0, 250);

  if (boundedRows.length === 0) {
    page.drawText("No records available for the selected filters.", {
      x: marginX + 4,
      y: cursorY,
      size: 9,
      font: regular,
      color: rgb(0.35, 0.38, 0.55),
    });
  } else {
    for (const row of boundedRows) {
      if (cursorY < 48) {
        page = pdf.addPage([pageWidth, pageHeight]);
        drawHeader();
        cursorY = pageHeight - 102;
        drawTableHeader(cursorY);
        cursorY -= 22;
      }
      row.forEach((cell, idx) => {
        page.drawText(sanitizePdfCell(cell).slice(0, maxChars), {
          x: marginX + idx * colWidth + 4,
          y: cursorY,
          size: 8,
          font: regular,
          color: rgb(0.12, 0.14, 0.3),
        });
      });
      cursorY -= 16;
    }
  }

  return pdf.save();
}
