import "server-only";
import type { ReportTableSection } from "@/modules/reports/types";
import { UnifiedPdfComposer, safePdfFilename, sanitizePdfText } from "@/server/pdf/core";
import type { PdfSchoolBrand } from "@/server/pdf/types";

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
    '<Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#4666E5" ss:Pattern="Solid"/></Style>',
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
  schoolBrand?: PdfSchoolBrand;
  generatedAtIso: string;
  section: ReportTableSection;
}): Promise<Uint8Array> {
  const { section } = params;
  const school: PdfSchoolBrand = params.schoolBrand ?? {
    id: "report-school",
    name: params.schoolName,
    slug: safePdfFilename(params.schoolName).replace(/\.pdf$/, ""),
  };

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: section.title,
    documentSubtitle: `${section.domain} Operational Report  |  Generated ${params.generatedAtIso.slice(0, 10)}`,
    documentBadge: section.domain,
    rightMetaLines: [
      `Generated: ${params.generatedAtIso.slice(0, 10)}`,
      `Rows: ${Math.min(section.rows.length, 250)}`,
    ],
    paperSize: "A4_LANDSCAPE",
    orientation: "LANDSCAPE",
  });

  if (section.kpis.length > 0) {
    composer.drawKpiStrip(
      section.kpis.slice(0, 5).map((k) => ({ label: k.label, value: String(k.value) })),
    );
  }

  composer.drawSectionTitle(`${section.domain} Analytics Table`);
  const colCount = Math.max(1, section.columns.length);
  const colW = composer.contentWidth / colCount;
  composer.drawDataTable({
    headers: section.columns.map((c) => sanitizePdfText(c)),
    colWidths: section.columns.map(() => colW),
    rows: section.rows.slice(0, 250).map((r) => r.map((cell) => sanitizePdfText(cell))),
    fontSize: 7.8,
    emptyText: "No records available for the selected filters.",
  });

  const finalized = await composer.finalize(
    `${school.name}  |  ${section.title}`,
    section.domain,
  );
  return finalized.buffer;
}
