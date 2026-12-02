import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { NotFoundError, ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { studentService } from "@/server/school/student-service";
import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";

export const dynamic = "force-dynamic";

function sanitizePdfText(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function generateStudentIdCardsPdf(params: {
  schoolName: string;
  students: StudentRecord[];
  settings: StudentSettingRecord;
}): Promise<Uint8Array> {
  const { schoolName, students, settings } = params;
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  // A4 portrait grid: 2 columns x 3 rows (CR80 landscape-inspired proportions)
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 36;
  const marginTop = 44;
  const colGap = 20;
  const rowGap = 24;
  const cardWidth = (pageWidth - marginX * 2 - colGap) / 2; // ~251pt
  const cardHeight = 220;

  let page = pdf.addPage([pageWidth, pageHeight]);

  const drawHeaderOnPage = (p: ReturnType<typeof pdf.addPage>) => {
    p.drawText(`${sanitizePdfText(schoolName)} - Official Student ID Cards`, {
      x: marginX,
      y: pageHeight - 28,
      size: 10,
      font: bold,
      color: rgb(0.24, 0.2, 0.56),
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

    // Outer card shell
    page.drawRectangle({
      x,
      y: yBottom,
      width: cardWidth,
      height: cardHeight,
      color: rgb(0.98, 0.985, 1),
      borderColor: rgb(0.4, 0.235, 0.96),
      borderWidth: 1.2,
    });

    // Top school header band
    page.drawRectangle({
      x,
      y: yTop - 36,
      width: cardWidth,
      height: 36,
      color: rgb(0.4, 0.235, 0.96),
    });

    page.drawText(sanitizePdfText(schoolName).slice(0, 32), {
      x: x + 10,
      y: yTop - 16,
      size: 9.5,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(`AY ${sanitizePdfText(student.currentAcademicYear)}`, {
      x: x + 10,
      y: yTop - 28,
      size: 7.5,
      font: regular,
      color: rgb(0.88, 0.85, 1),
    });

    // Avatar badge + identity
    page.drawRectangle({
      x: x + 10,
      y: yTop - 86,
      width: 38,
      height: 38,
      color: rgb(0.92, 0.89, 1),
      borderColor: rgb(0.62, 0.5, 0.98),
      borderWidth: 0.8,
    });
    const initials = sanitizePdfText(student.studentName).slice(0, 2).toUpperCase() || "ST";
    page.drawText(initials, {
      x: x + 21,
      y: yTop - 71,
      size: 12,
      font: bold,
      color: rgb(0.31, 0.15, 0.91),
    });

    page.drawText(sanitizePdfText(student.studentName).slice(0, 26), {
      x: x + 56,
      y: yTop - 57,
      size: 10.5,
      font: bold,
      color: rgb(0.03, 0.04, 0.23),
    });
    page.drawText(`Adm No: ${sanitizePdfText(student.admissionNumber)}`, {
      x: x + 56,
      y: yTop - 70,
      size: 8.5,
      font: bold,
      color: rgb(0.4, 0.235, 0.96),
    });
    page.drawText(
      `${sanitizePdfText(student.currentGrade)} - Sec ${sanitizePdfText(student.currentSection)}${
        student.currentRollNumber ? ` | Roll ${sanitizePdfText(student.currentRollNumber)}` : ""
      }`.slice(0, 34),
      {
        x: x + 56,
        y: yTop - 83,
        size: 8,
        font: regular,
        color: rgb(0.3, 0.31, 0.45),
      },
    );

    // Metadata rows
    let lineY = yTop - 104;
    const drawDetail = (label: string, val: string) => {
      page.drawText(`${label}:`, {
        x: x + 10,
        y: lineY,
        size: 7.5,
        font: bold,
        color: rgb(0.3, 0.31, 0.45),
      });
      page.drawText(sanitizePdfText(val).slice(0, 32), {
        x: x + 78,
        y: lineY,
        size: 7.5,
        font: regular,
        color: rgb(0.05, 0.06, 0.22),
      });
      lineY -= 13;
    };

    if (student.houseName) {
      drawDetail("House", student.houseName);
    }
    if (settings.idCardConfig.showBloodGroup) {
      drawDetail("Blood Group", student.bloodGroup || "N/A");
    }
    if (settings.idCardConfig.showGuardianPhone) {
      drawDetail(
        "Guardian",
        `${student.guardianName} (${student.guardianPhone})`,
      );
    }
    if (settings.idCardConfig.showEmergencyContact) {
      const emerg =
        student.emergencyContactPhone || student.guardianPhone || "On File";
      drawDetail(
        "Emergency",
        student.emergencyContactName
          ? `${student.emergencyContactName} (${emerg})`
          : emerg,
      );
    }
    if (student.address?.city || student.address?.addressLine1) {
      const addr = [student.address.addressLine1, student.address.city]
        .filter(Boolean)
        .join(", ");
      drawDetail("Address", addr);
    }

    // Footer motto & validity strip
    page.drawLine({
      start: { x: x + 10, y: yBottom + 24 },
      end: { x: x + cardWidth - 10, y: yBottom + 24 },
      thickness: 0.6,
      color: rgb(0.84, 0.86, 0.94),
    });
    page.drawText(
      sanitizePdfText(
        settings.idCardConfig.motto || "Authorized Student Identity Card",
      ).slice(0, 44),
      {
        x: x + 10,
        y: yBottom + 11,
        size: 7,
        font: regular,
        color: rgb(0.42, 0.44, 0.58),
      },
    );
  });

  return pdf.save();
}

async function handleIdCardPdfRequest(req: NextRequest, requestedIds: string[]) {
  const resolved = await resolveApiTenantActor(req, {
    requiredModule: "students",
    requiredPermission: "students:read",
    allowedPortals: ["admin", "teacher"],
  });
  if ("response" in resolved) return resolved.response;

  const data = await studentService.getDashboardData(resolved.ctx);
  const targetIds = requestedIds.filter(Boolean);
  const selected =
    targetIds.length > 0
      ? data.snapshot.students.filter(
          (s) =>
            targetIds.includes(s.id) ||
            targetIds.includes(s.admissionNumber),
        )
      : data.snapshot.students.slice(0, 30);

  if (targetIds.length > 0 && selected.length === 0) {
    throw new NotFoundError("Student");
  }
  if (selected.length === 0) {
    throw new ValidationError("No students available to generate ID cards.");
  }

  const bytes = await generateStudentIdCardsPdf({
    schoolName: resolved.ctx.schoolName,
    students: selected.slice(0, 60),
    settings: data.snapshot.settings,
  });

  const filename =
    selected.length === 1
      ? `${sanitizePdfText(selected[0]!.admissionNumber)}-id-card.pdf`
      : "student-id-cards.pdf";

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const single = url.searchParams.get("studentId")?.trim();
    const batch =
      url.searchParams
        .get("studentIds")
        ?.split(",")
        .map((id) => id.trim())
        .filter(Boolean) ?? [];
    const ids = single ? [single, ...batch] : batch;
    return await handleIdCardPdfRequest(req, ids);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { studentIds?: string[] };
    const ids = Array.isArray(body.studentIds) ? body.studentIds.map(String) : [];
    return await handleIdCardPdfRequest(req, ids);
  } catch (error) {
    return toErrorResponse(error);
  }
}
