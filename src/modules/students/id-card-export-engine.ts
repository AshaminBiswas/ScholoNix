"use client";

import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";
import {
  CR80_PORTRAIT_SPEC,
  resolveIdCardCanvasFont,
  type StudentIdCardCustomization,
} from "@/modules/students/id-card-templates";
import { buildUniqueStudentQrMatrix } from "@/modules/students/id-card-codes";

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCropMarks(
  ctx: CanvasRenderingContext2D,
  trimX: number,
  trimY: number,
  trimW: number,
  trimH: number,
  markLen = 18,
) {
  ctx.save();
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1.5;
  const gap = 6;
  const corners = [
    [trimX, trimY, -1, -1],
    [trimX + trimW, trimY, 1, -1],
    [trimX, trimY + trimH, -1, 1],
    [trimX + trimW, trimY + trimH, 1, 1],
  ] as const;

  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * gap, cy);
    ctx.lineTo(cx + dx * (gap + markLen), cy);
    ctx.moveTo(cx, cy + dy * gap);
    ctx.lineTo(cx, cy + dy * (gap + markLen));
    ctx.stroke();
  }
  ctx.restore();
}

function drawQrBlock(
  ctx: CanvasRenderingContext2D,
  payload: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  const qrMatrix = buildUniqueStudentQrMatrix(payload);
  const cell = size / qrMatrix.length;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(x - 6, y - 6, size + 12, size + 12);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 6, y - 6, size + 12, size + 12);
  ctx.fillStyle = color;
  qrMatrix.forEach((row, rIdx) => {
    row.forEach((isDark, cIdx) => {
      if (isDark) {
        ctx.fillRect(x + cIdx * cell, y + rIdx * cell, Math.ceil(cell), Math.ceil(cell));
      }
    });
  });
}

function drawVectorIconBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  primaryColor: string,
  kind: "class" | "dob" | "blood" | "phone" | "guardian" | "emergency" | "house" | "pin",
) {
  drawRoundedRectPath(ctx, x, y, size, size, 5);
  ctx.fillStyle = primaryColor;
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = "#FFFFFF";
  ctx.fillStyle = "#FFFFFF";
  ctx.lineWidth = 1.8;
  const cx = x + size / 2;
  const cy = y + size / 2;

  if (kind === "class") {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx + 6, cy - 1);
    ctx.lineTo(cx, cy + 3);
    ctx.lineTo(cx - 6, cy - 1);
    ctx.closePath();
    ctx.fill();
  } else if (kind === "dob") {
    ctx.strokeRect(cx - 5, cy - 4, 10, 9);
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 1);
    ctx.lineTo(cx + 5, cy - 1);
    ctx.stroke();
  } else if (kind === "blood") {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.quadraticCurveTo(cx + 5, cy + 1, cx, cy + 6);
    ctx.quadraticCurveTo(cx - 5, cy + 1, cx, cy - 6);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeaderAndFooterWaves(params: {
  ctx: CanvasRenderingContext2D;
  trimW: number;
  trimH: number;
  bleed: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  showLanyardSlot: boolean;
  footerLabel: string;
  fontFamily: string;
}) {
  const {
    ctx,
    trimW,
    trimH,
    bleed,
    primaryColor,
    secondaryColor,
    accentColor,
    showLanyardSlot,
    footerLabel,
    fontFamily,
  } = params;

  // Top Wave
  ctx.fillStyle = secondaryColor;
  ctx.beginPath();
  ctx.moveTo(-bleed, -bleed);
  ctx.lineTo(trimW + bleed, -bleed);
  ctx.lineTo(trimW + bleed, 86);
  ctx.quadraticCurveTo(trimW * 0.5, 160, -bleed, 128);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = primaryColor;
  ctx.beginPath();
  ctx.moveTo(-bleed, -bleed);
  ctx.lineTo(trimW + bleed, -bleed);
  ctx.lineTo(trimW + bleed, 58);
  ctx.quadraticCurveTo(trimW * 0.5, 130, -bleed, 98);
  ctx.closePath();
  ctx.fill();

  if (showLanyardSlot) {
    const slotW = 165;
    const slotH = 36;
    drawRoundedRectPath(ctx, (trimW - slotW) / 2, 22, slotW, slotH, slotH / 2);
    ctx.fillStyle = "#F1F5F9";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.stroke();
  }

  // Bottom Wave
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(-bleed, trimH + bleed);
  ctx.lineTo(-bleed, trimH - 64);
  ctx.quadraticCurveTo(trimW * 0.65, trimH - 10, trimW + bleed, trimH - 110);
  ctx.lineTo(trimW + bleed, trimH + bleed);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = secondaryColor;
  ctx.beginPath();
  ctx.moveTo(-bleed, trimH + bleed);
  ctx.lineTo(-bleed, trimH - 80);
  ctx.quadraticCurveTo(trimW * 0.55, trimH - 22, trimW + bleed, trimH - 84);
  ctx.lineTo(trimW + bleed, trimH + bleed);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = primaryColor;
  ctx.beginPath();
  ctx.moveTo(-bleed, trimH + bleed);
  ctx.lineTo(-bleed, trimH - 68);
  ctx.quadraticCurveTo(trimW * 0.5, trimH - 16, trimW + bleed, trimH - 66);
  ctx.lineTo(trimW + bleed, trimH + bleed);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 21px ${fontFamily}`;
  ctx.fillText(footerLabel, trimW / 2, trimH - 20, trimW - 72);
}

/**
 * Production 300 DPI (638 x 1016 px) Canvas Renderer for Front & Back of 54 x 86 mm CR80 ID cards.
 */
export async function renderStudentIdCardSideTo300DpiPngBlob(params: {
  side: "front" | "back";
  student: StudentRecord;
  schoolName: string;
  settings: StudentSettingRecord;
  customization: StudentIdCardCustomization;
}): Promise<Blob> {
  const { side, student, schoolName, settings, customization } = params;
  const {
    primaryColor,
    secondaryColor,
    accentColor,
    fontId,
    showLanyardSlot,
    includeBleedMarks,
  } = customization;

  const trimW = CR80_PORTRAIT_SPEC.widthPx; // 638
  const trimH = CR80_PORTRAIT_SPEC.heightPx; // 1016
  const bleed = includeBleedMarks ? CR80_PORTRAIT_SPEC.bleedPx : 0; // 35

  const canvas = document.createElement("canvas");
  canvas.width = trimW + bleed * 2;
  canvas.height = trimH + bleed * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable in this browser.");
  }

  const fontFamily = resolveIdCardCanvasFont(fontId);
  const qrPayload = `${student.schoolId}:${student.id}:${student.admissionNumber}`;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(bleed, bleed);

  drawHeaderAndFooterWaves({
    ctx,
    trimW,
    trimH,
    bleed,
    primaryColor,
    secondaryColor,
    accentColor,
    showLanyardSlot,
    footerLabel:
      side === "front"
        ? `Academic Year: ${student.currentAcademicYear}`
        : settings.idCardConfig.motto || `Valid for AY ${student.currentAcademicYear}`,
    fontFamily,
  });

  // Centered School Logo Crest + Name
  ctx.textAlign = "center";
  ctx.fillStyle = primaryColor;
  ctx.font = `900 26px ${fontFamily}`;
  ctx.fillText(schoolName.slice(0, 30), trimW / 2, 166, trimW - 64);

  ctx.fillStyle = "#475569";
  ctx.font = `600 17px ${fontFamily}`;
  const subtitle = settings.idCardConfig.motto || "Official Student Identity Card";
  ctx.fillText(subtitle.slice(0, 42), trimW / 2, 194, trimW - 64);

  // Pill Badge
  const pillW = 360;
  const pillH = 42;
  const pillX = (trimW - pillW) / 2;
  const pillY = 216;
  drawRoundedRectPath(ctx, pillX - 10, pillY, pillW + 20, pillH, pillH / 2);
  ctx.fillStyle = secondaryColor;
  ctx.fill();
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = primaryColor;
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 21px ${fontFamily}`;
  ctx.fillText(
    side === "front" ? "STUDENT ID CARD" : "IMPORTANT INFORMATION",
    trimW / 2,
    pillY + 28,
  );

  if (side === "front") {
    // Centered Photo Frame
    const photoW = 180;
    const photoH = 196;
    const photoX = (trimW - photoW) / 2;
    const photoY = 282;
    drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, 24);
    ctx.fillStyle = "#F1F5F9";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = primaryColor;
    ctx.stroke();

    const initials = student.studentName.slice(0, 2).toUpperCase();
    ctx.fillStyle = primaryColor;
    ctx.font = `900 52px ${fontFamily}`;
    ctx.fillText(initials, trimW / 2, photoY + 116);

    // Student Name & Gold-bordered ID Pill
    ctx.fillStyle = primaryColor;
    ctx.font = `900 32px ${fontFamily}`;
    ctx.fillText(student.studentName.slice(0, 26), trimW / 2, 520, trimW - 56);

    const idPillW = 360;
    const idPillH = 38;
    const idPillX = (trimW - idPillW) / 2;
    const idPillY = 536;
    drawRoundedRectPath(ctx, idPillX, idPillY, idPillW, idPillH, idPillH / 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = secondaryColor;
    ctx.stroke();

    ctx.fillStyle = primaryColor;
    ctx.font = `800 20px ${fontFamily}`;
    ctx.fillText(`Student ID: ${student.admissionNumber}`, trimW / 2, idPillY + 26, idPillW - 24);

    // Centered & Vertically-Aligned Detail Rows with Mandatory Icons
    const rows: Array<{ kind: "class" | "dob" | "blood" | "phone"; label: string; value: string }> = [
      { kind: "class", label: "Class / Sec", value: `${student.currentGrade} - ${student.currentSection}` },
    ];
    if (student.dateOfBirth) rows.push({ kind: "dob", label: "Date of Birth", value: student.dateOfBirth });
    if (settings.idCardConfig.showBloodGroup) {
      rows.push({ kind: "blood", label: "Blood Group", value: student.bloodGroup || "—" });
    }
    if (settings.idCardConfig.showGuardianPhone) {
      rows.push({ kind: "phone", label: "Parent", value: student.guardianPhone });
    }

    const blockX = (trimW - 460) / 2; // 89 px
    let rowY = 612;
    for (const row of rows) {
      drawVectorIconBadge(ctx, blockX, rowY - 17, 22, primaryColor, row.kind);
      ctx.textAlign = "left";
      ctx.fillStyle = "#475569";
      ctx.font = `600 19px ${fontFamily}`;
      ctx.fillText(row.label, blockX + 34, rowY);
      ctx.fillText(":", blockX + 178, rowY);

      ctx.fillStyle = "#0F172A";
      ctx.font = `700 19px ${fontFamily}`;
      ctx.fillText(row.value, blockX + 194, rowY, 260);
      rowY += 35;
    }

    // Footer Divider + QR Only + Principal Signature
    const footerTop = 768;
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(44, footerTop);
    ctx.lineTo(trimW - 44, footerTop);
    ctx.stroke();

    drawQrBlock(ctx, qrPayload, 130, footerTop + 18, 96, primaryColor);
    ctx.textAlign = "center";
    ctx.fillStyle = "#475569";
    ctx.font = `700 16px ${fontFamily}`;
    ctx.fillText(student.admissionNumber, 178, footerTop + 138);

    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(319, footerTop + 18);
    ctx.lineTo(319, footerTop + 126);
    ctx.stroke();

    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(395, footerTop + 68);
    ctx.bezierCurveTo(420, footerTop + 38, 445, footerTop + 78, 465, footerTop + 52);
    ctx.bezierCurveTo(480, footerTop + 36, 505, footerTop + 64, 525, footerTop + 56);
    ctx.stroke();

    ctx.strokeStyle = secondaryColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(382, footerTop + 88);
    ctx.lineTo(540, footerTop + 88);
    ctx.stroke();

    ctx.fillStyle = primaryColor;
    ctx.font = `700 20px ${fontFamily}`;
    ctx.fillText("Principal", 461, footerTop + 114);
  } else {
    // BACK SIDE
    const backRows: Array<{ kind: "guardian" | "emergency" | "house" | "pin"; label: string; value: string }> = [];
    if (settings.idCardConfig.showGuardianPhone) {
      backRows.push({ kind: "guardian", label: "Guardian", value: student.guardianName });
    }
    if (settings.idCardConfig.showEmergencyContact) {
      backRows.push({
        kind: "emergency",
        label: "Emergency",
        value: student.emergencyContactPhone || student.guardianPhone,
      });
    }
    if (student.houseName) {
      backRows.push({ kind: "house", label: "House", value: student.houseName });
    }
    const addr = [student.address?.addressLine1, student.address?.city].filter(Boolean).join(", ");
    if (addr) {
      backRows.push({ kind: "pin", label: "Address", value: addr });
    }

    const backBlockX = (trimW - 460) / 2;
    let rowY = 326;
    for (const row of backRows) {
      drawVectorIconBadge(ctx, backBlockX, rowY - 16, 20, primaryColor, row.kind);
      ctx.textAlign = "left";
      ctx.fillStyle = "#475569";
      ctx.font = `600 18px ${fontFamily}`;
      ctx.fillText(row.label, backBlockX + 32, rowY);
      ctx.fillText(":", backBlockX + 158, rowY);

      ctx.fillStyle = "#0F172A";
      ctx.font = `700 18px ${fontFamily}`;
      ctx.fillText(row.value, backBlockX + 174, rowY, 280);
      rowY += 38;
    }

    // Terms & Instructions Box
    const boxY = Math.max(rowY + 14, 495);
    drawRoundedRectPath(ctx, 48, boxY, trimW - 96, 175, 16);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = primaryColor;
    ctx.font = `800 20px ${fontFamily}`;
    ctx.fillText("Terms & Instructions", trimW / 2, boxY + 36);

    ctx.fillStyle = "#334155";
    ctx.font = `600 16px ${fontFamily}`;
    ctx.fillText("1. Non-transferable and property of the school.", trimW / 2, boxY + 72);
    ctx.fillText("2. Students must wear this ID card inside campus.", trimW / 2, boxY + 104);
    ctx.fillText("3. If found, please return to the school office.", trimW / 2, boxY + 136);

    // Centered QR Verification
    drawQrBlock(ctx, qrPayload, (trimW - 116) / 2, 718, 116, primaryColor);
    ctx.fillStyle = "#475569";
    ctx.font = `700 16px ${fontFamily}`;
    ctx.fillText(`Scan to Verify · ${student.admissionNumber}`, trimW / 2, 864);
  }

  ctx.restore();

  if (includeBleedMarks) {
    drawCropMarks(ctx, bleed, bleed, trimW, trimH);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to encode 300 DPI PNG image."));
          return;
        }
        resolve(blob);
      },
      "image/png",
      1,
    );
  });
}
