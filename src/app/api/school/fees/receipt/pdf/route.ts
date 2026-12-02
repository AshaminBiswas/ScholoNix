import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { feesService } from "@/server/school/fees-service";

export const dynamic = "force-dynamic";

function sanitizePdfText(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatInrPdf(paise: number): string {
  const rupees = paise / 100;
  const hasFraction = paise % 100 !== 0;
  return `INR ${rupees.toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "feeLedgers",
      requiredPermission: "fees:read",
      allowedPortals: ["admin", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const receiptNumber = url.searchParams.get("receiptNumber")?.trim() || null;
    const paymentId = url.searchParams.get("paymentId")?.trim() || null;
    if (!receiptNumber && !paymentId) {
      throw new ValidationError("receiptNumber or paymentId query parameter is required.");
    }

    const { schoolName, payment, ledger } = await feesService.getReceiptForPdf({
      actor: resolved.ctx,
      receiptNumber,
      paymentId,
    });

    const pdf = await PDFDocument.create();
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);

    const pageWidth = 595.28; // A4 portrait
    const pageHeight = 841.89;
    const marginX = 40;
    const page = pdf.addPage([pageWidth, pageHeight]);

    // Header banner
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
    page.drawText(`OFFICIAL FEE RECEIPT  |  ${sanitizePdfText(payment.academicYear)}`, {
      x: marginX + 16,
      y: pageHeight - 84,
      size: 9.5,
      font: regular,
      color: rgb(0.92, 0.93, 1),
    });
    page.drawText(sanitizePdfText(payment.receiptNumber), {
      x: pageWidth - marginX - 135,
      y: pageHeight - 64,
      size: 11,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(payment.isReversed ? "REVERSED RECEIPT" : `DATE: ${payment.paymentDate}`, {
      x: pageWidth - marginX - 135,
      y: pageHeight - 84,
      size: 9,
      font: bold,
      color: payment.isReversed ? rgb(1, 0.78, 0.78) : rgb(0.85, 0.98, 0.88),
    });

    // Student & Payment Metadata Box
    const boxTop = pageHeight - 126;
    page.drawRectangle({
      x: marginX,
      y: boxTop - 88,
      width: pageWidth - marginX * 2,
      height: 88,
      color: rgb(0.97, 0.975, 1),
      borderColor: rgb(0.83, 0.85, 0.94),
      borderWidth: 1,
    });

    page.drawText(`Student: ${sanitizePdfText(payment.studentName)}`, {
      x: marginX + 14,
      y: boxTop - 22,
      size: 11,
      font: bold,
      color: rgb(0.05, 0.06, 0.25),
    });
    page.drawText(`Admission No: ${sanitizePdfText(payment.admissionNumber)}`, {
      x: marginX + 14,
      y: boxTop - 42,
      size: 9.5,
      font: regular,
      color: rgb(0.28, 0.3, 0.45),
    });
    page.drawText(
      `Class & Section: ${sanitizePdfText(payment.className)} - ${sanitizePdfText(payment.sectionName)}`,
      {
        x: marginX + 14,
        y: boxTop - 60,
        size: 9.5,
        font: regular,
        color: rgb(0.28, 0.3, 0.45),
      },
    );
    page.drawText(`Collected By: ${sanitizePdfText(payment.recordedByName)}`, {
      x: marginX + 14,
      y: boxTop - 78,
      size: 8.5,
      font: regular,
      color: rgb(0.38, 0.4, 0.55),
    });

    page.drawText(`Payment Mode: ${payment.paymentMode}`, {
      x: pageWidth - marginX - 180,
      y: boxTop - 22,
      size: 10,
      font: bold,
      color: rgb(0.1, 0.14, 0.38),
    });
    page.drawText(`Allocation: ${payment.paymentType} PAYMENT`, {
      x: pageWidth - marginX - 180,
      y: boxTop - 42,
      size: 9.5,
      font: bold,
      color: rgb(0.06, 0.52, 0.32),
    });
    page.drawText(`Ref No: ${sanitizePdfText(payment.referenceNo) || "Counter Cash"}`, {
      x: pageWidth - marginX - 180,
      y: boxTop - 60,
      size: 9.5,
      font: regular,
      color: rgb(0.28, 0.3, 0.45),
    });

    // Receipt Particulars Table
    let y = boxTop - 118;
    const tableW = pageWidth - marginX * 2;
    page.drawRectangle({
      x: marginX,
      y: y - 24,
      width: tableW,
      height: 24,
      color: rgb(0.93, 0.94, 0.99),
    });
    page.drawText("Particulars / Fee Head", {
      x: marginX + 12,
      y: y - 16,
      size: 9.5,
      font: bold,
      color: rgb(0.1, 0.12, 0.32),
    });
    page.drawText("Type", {
      x: marginX + 300,
      y: y - 16,
      size: 9.5,
      font: bold,
      color: rgb(0.1, 0.12, 0.32),
    });
    page.drawText("Amount", {
      x: marginX + 410,
      y: y - 16,
      size: 9.5,
      font: bold,
      color: rgb(0.1, 0.12, 0.32),
    });

    y -= 52;
    page.drawRectangle({
      x: marginX,
      y,
      width: tableW,
      height: 28,
      borderColor: rgb(0.86, 0.88, 0.95),
      borderWidth: 0.8,
    });
    page.drawText(sanitizePdfText(payment.feeHeadLabel).slice(0, 44), {
      x: marginX + 12,
      y: y + 10,
      size: 10,
      font: bold,
      color: rgb(0.08, 0.1, 0.28),
    });
    page.drawText(payment.paymentType, {
      x: marginX + 300,
      y: y + 10,
      size: 9.5,
      font: regular,
      color: rgb(0.28, 0.3, 0.45),
    });
    page.drawText(formatInrPdf(payment.amountPaise), {
      x: marginX + 410,
      y: y + 10,
      size: 10,
      font: bold,
      color: rgb(0.06, 0.52, 0.32),
    });

    // Ledger Summary Section
    y -= 56;
    page.drawRectangle({
      x: marginX,
      y: y - 92,
      width: tableW,
      height: 92,
      color: rgb(0.985, 0.985, 1),
      borderColor: rgb(0.86, 0.88, 0.95),
      borderWidth: 0.8,
    });

    const summaryRows = [
      ["Gross Assigned Fees", formatInrPdf(ledger.grossFeePaise)],
      ["Concessions Applied", formatInrPdf(ledger.concessionPaise)],
      ["Total Paid (Net Posted)", formatInrPdf(ledger.paidPaise)],
      [
        ledger.advanceBalancePaise > 0 ? "Advance Credit Balance" : "Remaining Outstanding Dues",
        ledger.advanceBalancePaise > 0
          ? formatInrPdf(ledger.advanceBalancePaise)
          : formatInrPdf(ledger.outstandingPaise),
      ],
    ];
    summaryRows.forEach(([label, val], i) => {
      const rowY = y - 18 - i * 20;
      page.drawText(String(label), {
        x: marginX + 14,
        y: rowY,
        size: 9.5,
        font: i === 3 ? bold : regular,
        color: rgb(0.25, 0.28, 0.45),
      });
      page.drawText(String(val), {
        x: marginX + 380,
        y: rowY,
        size: 9.5,
        font: bold,
        color: rgb(0.08, 0.1, 0.28),
      });
    });

    if (payment.remarks) {
      page.drawText(`Remarks: ${sanitizePdfText(payment.remarks).slice(0, 88)}`, {
        x: marginX,
        y: y - 118,
        size: 8.5,
        font: regular,
        color: rgb(0.35, 0.38, 0.52),
      });
    }

    // Signatures
    page.drawLine({
      start: { x: marginX, y: 82 },
      end: { x: marginX + 150, y: 82 },
      thickness: 0.8,
      color: rgb(0.55, 0.58, 0.7),
    });
    page.drawText("Accounts / Cashier Signature", {
      x: marginX,
      y: 66,
      size: 8.5,
      font: regular,
      color: rgb(0.35, 0.38, 0.5),
    });

    page.drawLine({
      start: { x: pageWidth - marginX - 150, y: 82 },
      end: { x: pageWidth - marginX, y: 82 },
      thickness: 0.8,
      color: rgb(0.55, 0.58, 0.7),
    });
    page.drawText("Authorized Signatory", {
      x: pageWidth - marginX - 150,
      y: 66,
      size: 8.5,
      font: regular,
      color: rgb(0.35, 0.38, 0.5),
    });

    const bytes = await pdf.save();
    const cleanReceipt = sanitizePdfText(payment.receiptNumber).toLowerCase().replace(/[^a-z0-9-]+/g, "-");

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="fee-receipt-${cleanReceipt || "receipt"}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
