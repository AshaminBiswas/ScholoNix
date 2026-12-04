import "server-only";
import type { IssuedCertificateRecord } from "@/modules/documents/types";
import {
  PDF_COLORS,
  UnifiedPdfComposer,
  resolveSchoolBrand,
  sanitizePdfText,
  wrapTextToLines,
} from "@/server/pdf/core";
import type { PdfSchoolBrand } from "@/server/pdf/types";

export async function buildCertificatePdfBytes(params: {
  schoolId?: string;
  schoolSlug?: string;
  schoolName: string;
  schoolAddress?: string;
  schoolBrand?: PdfSchoolBrand;
  certificate: IssuedCertificateRecord;
}): Promise<Uint8Array> {
  const { certificate } = params;
  const school: PdfSchoolBrand =
    params.schoolBrand ??
    (params.schoolId
      ? await resolveSchoolBrand({
          schoolId: params.schoolId,
          fallbackName: params.schoolName,
          fallbackSlug: params.schoolSlug ?? "school",
        })
      : {
          id: "certificate-school",
          name: params.schoolName,
          slug: "school",
          city: params.schoolAddress ?? null,
        });

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: certificate.title.toUpperCase(),
    documentSubtitle: certificate.headerLine,
    documentBadge: certificate.status === "REVOKED" ? "REVOKED" : certificate.certificateNumber,
    rightMetaLines: [
      `Cert No: ${certificate.certificateNumber}`,
      `Issue Date: ${certificate.issueDate}`,
    ],
    paperSize: "A4",
    orientation: "PORTRAIT",
    watermarkText: certificate.status === "REVOKED" ? "REVOKED CERTIFICATE" : school.name,
  });

  // Formal outer border around certificate page
  composer.page.drawRectangle({
    x: 20,
    y: 20,
    width: composer.pageWidth - 40,
    height: composer.pageHeight - 40,
    borderColor: PDF_COLORS.primary,
    borderWidth: 1.5,
  });

  composer.drawSectionTitle("Student Particulars & Certification Details");
  composer.drawKeyValueGrid(
    [
      { label: "Student Name", value: certificate.studentName },
      { label: "Admission No.", value: certificate.admissionNumber },
      { label: "Class & Section", value: `${certificate.className} - ${certificate.sectionName}` },
      { label: "Academic Year", value: certificate.academicYear },
      { label: "Parent / Guardian", value: certificate.guardianName },
      { label: "Issue Date", value: certificate.issueDate },
    ],
    2,
  );

  composer.y -= 10;
  composer.drawSectionTitle(certificate.headerLine || "Certification Statement");

  const bodyLines = wrapTextToLines(
    certificate.renderedBody,
    composer.regular,
    11,
    composer.contentWidth - 24,
  );
  const bodyBoxHeight = Math.max(90, bodyLines.length * 19 + 28);
  composer.ensureSpace(bodyBoxHeight + 16);

  composer.page.drawRectangle({
    x: composer.marginX,
    y: composer.y - bodyBoxHeight,
    width: composer.contentWidth,
    height: bodyBoxHeight,
    color: PDF_COLORS.softAlt,
    borderColor: PDF_COLORS.border,
    borderWidth: 0.7,
  });

  let cursorY = composer.y - 24;
  for (const line of bodyLines) {
    composer.page.drawText(sanitizePdfText(line), {
      x: composer.marginX + 14,
      y: cursorY,
      size: 11,
      font: composer.regular,
      color: PDF_COLORS.ink,
    });
    cursorY -= 19;
  }

  composer.y -= bodyBoxHeight + 24;

  composer.drawSignatureBlocks([
    { title: "Official School Seal", subtitle: `Issued On: ${certificate.issueDate}` },
    { title: certificate.signatoryName, subtitle: certificate.signatoryTitle },
  ]);

  const finalized = await composer.finalize(
    `${school.name}  |  Certificate ${certificate.certificateNumber}`,
    certificate.academicYear,
  );
  return finalized.buffer;
}
