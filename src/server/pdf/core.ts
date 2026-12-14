import "server-only";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import { authRepository } from "@/server/auth/auth-repository";
import type {
  PdfDisposition,
  PdfDocumentType,
  PdfFontPreference,
  PdfOrientation,
  PdfPaperSize,
  PdfSchoolBrand,
} from "./types";

// ============================================================================
// ScholoNix Brand Color Palette
// ============================================================================
export const PDF_COLORS = {
  primary: rgb(0.31, 0.16, 0.88), // #4F29E0
  primaryDark: rgb(0.22, 0.11, 0.72),
  accent: rgb(0.06, 0.62, 0.85),
  soft: rgb(0.95, 0.94, 1.0),
  softAlt: rgb(0.975, 0.98, 1.0),
  border: rgb(0.84, 0.87, 0.94),
  ink: rgb(0.05, 0.07, 0.22),
  muted: rgb(0.32, 0.35, 0.48),
  light: rgb(0.5, 0.53, 0.65),
  white: rgb(1, 1, 1),
  emeraldBg: rgb(0.92, 0.99, 0.95),
  emeraldInk: rgb(0.02, 0.47, 0.32),
  amberBg: rgb(1.0, 0.97, 0.88),
  amberInk: rgb(0.68, 0.38, 0.04),
  roseBg: rgb(1.0, 0.94, 0.94),
  roseInk: rgb(0.75, 0.12, 0.19),
  indigoTint: rgb(0.93, 0.94, 1.0),
  tealTint: rgb(0.92, 0.98, 0.98),
} as const;

export const SUBJECT_CELL_PALETTE: readonly { bg: RGB; border: RGB; title: RGB }[] = [
  { bg: rgb(0.95, 0.94, 1.0), border: rgb(0.76, 0.71, 0.97), title: rgb(0.29, 0.15, 0.78) },
  { bg: rgb(0.92, 0.97, 1.0), border: rgb(0.69, 0.85, 0.98), title: rgb(0.07, 0.38, 0.72) },
  { bg: rgb(0.92, 0.99, 0.96), border: rgb(0.66, 0.91, 0.8), title: rgb(0.03, 0.47, 0.33) },
  { bg: rgb(1.0, 0.97, 0.91), border: rgb(0.96, 0.84, 0.62), title: rgb(0.66, 0.36, 0.04) },
  { bg: rgb(0.99, 0.94, 0.98), border: rgb(0.94, 0.74, 0.88), title: rgb(0.66, 0.14, 0.48) },
  { bg: rgb(0.93, 0.98, 0.99), border: rgb(0.67, 0.89, 0.93), title: rgb(0.05, 0.44, 0.55) },
];

// ============================================================================
// Text Sanitization & Formatting Utilities (WinAnsi safe for StandardFonts)
// ============================================================================
export function sanitizePdfText(raw: string | number | null | undefined, fallback = ""): string {
  if (raw === null || raw === undefined) return fallback;
  const normalized = String(raw)
    .replace(/\u20B9/g, "Rs. ") // ₹
    .replace(/[\u2013\u2014]/g, "-") // en/em dash
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2022\u00B7]/g, "-")
    .replace(/\u00B0/g, " deg") // °
    .replace(/\u00D7/g, "x") // ×
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return fallback;

  let safe = "";
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
      safe += normalized[i]!;
    } else {
      safe += " ";
    }
  }
  return safe.replace(/\s+/g, " ").trim() || fallback;
}

export function wrapTextToLines(
  text: string | number | null | undefined,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  fallback = "",
): string[] {
  const clean = sanitizePdfText(text, fallback);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          const next = chunk + ch;
          if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
            chunk = next;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

export function formatInrPdf(paise: number): string {
  const safePaise = Number.isFinite(paise) ? paise : 0;
  const rupees = safePaise / 100;
  const hasFraction = Math.round(safePaise) % 100 !== 0;
  return `INR ${rupees.toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateIst(iso: string | null | undefined, includeTime = false): string {
  if (!iso) return "Not Provided";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return sanitizePdfText(iso, "Not Provided");
  const opts: Intl.DateTimeFormatOptions = includeTime
    ? {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      }
    : {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      };
  return sanitizePdfText(new Intl.DateTimeFormat("en-IN", opts).format(parsed));
}

export function safePdfFilename(base: string): string {
  const clean = sanitizePdfText(base, "document")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
  return clean.toLowerCase().endsWith(".pdf") ? clean : `${clean || "document"}.pdf`;
}

export function getSchoolInitials(name: string): string {
  const parts = sanitizePdfText(name, "SC").split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SC";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

// ============================================================================
// SSRF-Safe School Logo Resolution & Embedding
// ============================================================================
export async function embedImageBuffer(pdfDoc: PDFDocument, buf: Buffer): Promise<PDFImage | null> {
  if (buf.length < 8) return null;
  try {
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      return await pdfDoc.embedPng(buf);
    }
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return await pdfDoc.embedJpg(buf);
    }
  } catch {
    return null;
  }
  return null;
}

function isSafeRemoteLogoUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== "443") return null;

    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "0.0.0.0" ||
      host === "::" ||
      host === "::1" ||
      host.startsWith("::ffff:") ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
    ) {
      return null;
    }
    if (host === "ik.imagekit.io" && !parsed.searchParams.has("tr")) {
      parsed.searchParams.set("tr", "f-png");
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function tryEmbedSchoolLogo(
  pdfDoc: PDFDocument,
  logoUrl?: string | null,
): Promise<PDFImage | null> {
  const raw = logoUrl?.trim();
  if (!raw) return null;

  if (raw.startsWith("data:image/")) {
    const commaIdx = raw.indexOf(",");
    if (commaIdx > 0) {
      const meta = raw.slice(0, commaIdx).toLowerCase();
      const payload = raw.slice(commaIdx + 1);
      if (meta.includes(";base64")) {
        return embedImageBuffer(pdfDoc, Buffer.from(payload, "base64"));
      }
    }
    return null;
  }

  if (raw.startsWith("/") && !raw.startsWith("//")) {
    const publicRoot = path.resolve(process.cwd(), "public");
    const targetPath = path.resolve(publicRoot, raw.replace(/^\/+/, ""));
    if (targetPath.startsWith(`${publicRoot}${path.sep}`) && fs.existsSync(targetPath)) {
      try {
        return await embedImageBuffer(pdfDoc, fs.readFileSync(targetPath));
      } catch {
        return null;
      }
    }
    return null;
  }

  const safeRemote = isSafeRemoteLogoUrl(raw);
  if (safeRemote) {
    try {
      const res = await fetch(safeRemote.toString(), {
        signal: AbortSignal.timeout(2500),
        redirect: "error",
      });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      if (arr.byteLength > 3 * 1024 * 1024) return null;
      return await embedImageBuffer(pdfDoc, Buffer.from(arr));
    } catch {
      return null;
    }
  }
  return null;
}

export async function resolveSchoolBrand(params: {
  schoolId: string;
  fallbackName: string;
  fallbackSlug: string;
}): Promise<PdfSchoolBrand> {
  const school = await authRepository.findSchoolById(params.schoolId).catch(() => null);
  return {
    id: params.schoolId,
    name: school?.name ?? params.fallbackName,
    slug: school?.slug ?? params.fallbackSlug,
    logoUrl: school?.logoUrl ?? null,
    uniqueId: school?.uniqueId ?? null,
    affiliationBoard: school?.affiliationBoard ?? null,
    city: school?.city ?? null,
    state: school?.state ?? null,
    contactEmail: school?.contactEmail ?? null,
    contactPhone: school?.contactPhone ?? null,
  };
}

// ============================================================================
// Page Geometry & Unified Composer
// ============================================================================
function resolvePageTuple(
  paperSize: PdfPaperSize,
  orientation: PdfOrientation,
): [number, number] {
  const base = paperSize === "LETTER" ? PageSizes.Letter : PageSizes.A4;
  const [w, h] = base;
  if (paperSize === "A4_LANDSCAPE" || orientation === "LANDSCAPE") {
    return [Math.max(w, h), Math.min(w, h)];
  }
  return [Math.min(w, h), Math.max(w, h)];
}

export interface UnifiedComposerOptions {
  school: PdfSchoolBrand;
  documentTitle: string;
  documentSubtitle?: string;
  documentBadge?: string;
  rightMetaLines?: string[];
  paperSize?: PdfPaperSize;
  orientation?: PdfOrientation;
  fontPreference?: PdfFontPreference;
  marginX?: number;
  watermarkText?: string | null;
  showLogo?: boolean;
  showSchoolName?: boolean;
}

export class UnifiedPdfComposer {
  public readonly pdfDoc: PDFDocument;
  public readonly regular: PDFFont;
  public readonly bold: PDFFont;
  public readonly pageWidth: number;
  public readonly pageHeight: number;
  public readonly marginX: number;
  public readonly contentWidth: number;
  public readonly bottomSafeY = 48;
  public readonly school: PdfSchoolBrand;
  public readonly documentTitle: string;
  public readonly documentSubtitle: string;
  public page: PDFPage;
  public y: number;
  private watermarkText: string | null;

  private constructor(
    pdfDoc: PDFDocument,
    regular: PDFFont,
    bold: PDFFont,
    pageSize: [number, number],
    marginX: number,
    options: UnifiedComposerOptions,
  ) {
    this.pdfDoc = pdfDoc;
    this.regular = regular;
    this.bold = bold;
    this.pageWidth = pageSize[0];
    this.pageHeight = pageSize[1];
    this.marginX = marginX;
    this.contentWidth = pageSize[0] - marginX * 2;
    this.school = options.school;
    this.documentTitle = options.documentTitle;
    this.documentSubtitle = options.documentSubtitle ?? "";
    this.watermarkText = options.watermarkText ? sanitizePdfText(options.watermarkText) : null;
    this.page = pdfDoc.addPage(pageSize);
    this.y = this.pageHeight - 30;
  }

  public static async create(options: UnifiedComposerOptions): Promise<UnifiedPdfComposer> {
    const pdfDoc = await PDFDocument.create();
    const isSerif = options.fontPreference === "SERIF";
    const regular = await pdfDoc.embedFont(
      isSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica,
    );
    const bold = await pdfDoc.embedFont(
      isSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold,
    );

    const orientation = options.orientation ?? "PORTRAIT";
    const paperSize = options.paperSize ?? (orientation === "LANDSCAPE" ? "A4_LANDSCAPE" : "A4");
    const pageSize = resolvePageTuple(paperSize, orientation);
    const marginX = options.marginX ?? 34;

    const composer = new UnifiedPdfComposer(pdfDoc, regular, bold, pageSize, marginX, options);
    await composer.drawSchoolHeaderBanner(options);
    return composer;
  }

  public drawWatermarkOnPage(page: PDFPage, text: string | null): void {
    if (!text) return;
    const clean = sanitizePdfText(text).toUpperCase().slice(0, 28);
    if (!clean) return;
    const fontSize = Math.min(44, Math.max(26, Math.floor(this.pageWidth / 14)));
    page.drawText(clean, {
      x: this.pageWidth * 0.22,
      y: this.pageHeight * 0.36,
      size: fontSize,
      font: this.bold,
      color: rgb(0.86, 0.88, 0.94),
      opacity: 0.28,
      rotate: degrees(32),
    });
  }

  public async drawSchoolHeaderBanner(options: UnifiedComposerOptions): Promise<void> {
    this.drawWatermarkOnPage(this.page, this.watermarkText);

    const bannerHeight = 70;
    const bannerBottom = this.y - bannerHeight;

    // Header surface
    this.page.drawRectangle({
      x: this.marginX,
      y: bannerBottom,
      width: this.contentWidth,
      height: bannerHeight,
      color: PDF_COLORS.primary,
    });
    this.page.drawRectangle({
      x: this.marginX,
      y: bannerBottom,
      width: this.contentWidth,
      height: 3.5,
      color: PDF_COLORS.accent,
    });

    const showLogo = options.showLogo !== false;
    const logoBoxSize = 44;
    let textStartX = this.marginX + 14;

    if (showLogo) {
      const logoImg = await tryEmbedSchoolLogo(this.pdfDoc, this.school.logoUrl);
      const logoX = this.marginX + 12;
      const logoY = bannerBottom + (bannerHeight - logoBoxSize) / 2 + 2;
      this.page.drawRectangle({
        x: logoX,
        y: logoY,
        width: logoBoxSize,
        height: logoBoxSize,
        color: PDF_COLORS.white,
      });
      if (logoImg) {
        const scale = Math.min(
          (logoBoxSize - 6) / logoImg.width,
          (logoBoxSize - 6) / logoImg.height,
        );
        const w = logoImg.width * scale;
        const h = logoImg.height * scale;
        this.page.drawImage(logoImg, {
          x: logoX + (logoBoxSize - w) / 2,
          y: logoY + (logoBoxSize - h) / 2,
          width: w,
          height: h,
        });
      } else {
        const initials = getSchoolInitials(this.school.name);
        const iw = this.bold.widthOfTextAtSize(initials, 14);
        this.page.drawText(initials, {
          x: logoX + (logoBoxSize - iw) / 2,
          y: logoY + 16,
          size: 14,
          font: this.bold,
          color: PDF_COLORS.primary,
        });
      }
      textStartX = logoX + logoBoxSize + 12;
    }

    // Left School Title + Location / Affiliation
    const titleY = this.y - 22;
    if (options.showSchoolName !== false) {
      this.page.drawText(sanitizePdfText(this.school.name).slice(0, 52), {
        x: textStartX,
        y: titleY,
        size: 14,
        font: this.bold,
        color: PDF_COLORS.white,
      });
    }

    const locParts = [
      this.school.affiliationBoard ? `${this.school.affiliationBoard} Affiliated` : null,
      [this.school.city, this.school.state].filter(Boolean).join(", ") || null,
      this.school.contactPhone || this.school.contactEmail || null,
    ].filter(Boolean);

    const subHeaderText =
      locParts.length > 0
        ? sanitizePdfText(locParts.join("  |  ")).slice(0, 82)
        : sanitizePdfText(this.documentSubtitle || "Official Institutional Document").slice(0, 82);

    this.page.drawText(subHeaderText, {
      x: textStartX,
      y: titleY - 15,
      size: 8.5,
      font: this.regular,
      color: rgb(0.9, 0.92, 1),
    });

    // Document Title pill line inside bottom of header
    this.page.drawText(sanitizePdfText(this.documentTitle).slice(0, 74), {
      x: textStartX,
      y: bannerBottom + 11,
      size: 10.5,
      font: this.bold,
      color: rgb(0.82, 0.96, 1),
    });

    // Right metadata block
    const rightLines = [
      options.documentBadge ? options.documentBadge.toUpperCase() : null,
      ...(options.rightMetaLines ?? []),
    ].filter((v): v is string => Boolean(v && v.trim()));

    rightLines.slice(0, 3).forEach((line, idx) => {
      const clean = sanitizePdfText(line).slice(0, 34);
      const isBadge = idx === 0 && Boolean(options.documentBadge);
      const size = isBadge ? 9.5 : 8;
      const font = isBadge ? this.bold : this.regular;
      const w = font.widthOfTextAtSize(clean, size);
      this.page.drawText(clean, {
        x: this.marginX + this.contentWidth - 12 - w,
        y: this.y - 21 - idx * 14,
        size,
        font,
        color: isBadge ? PDF_COLORS.white : rgb(0.88, 0.91, 1),
      });
    });

    this.y = bannerBottom - 14;
  }

  public addContinuationPage(rightMeta?: string): void {
    const sizeTuple: [number, number] = [this.pageWidth, this.pageHeight];
    this.page = this.pdfDoc.addPage(sizeTuple);
    this.drawWatermarkOnPage(this.page, this.watermarkText);

    const barY = this.pageHeight - 40;
    this.page.drawRectangle({
      x: this.marginX,
      y: barY,
      width: this.contentWidth,
      height: 20,
      color: PDF_COLORS.soft,
      borderColor: PDF_COLORS.border,
      borderWidth: 0.7,
    });
    this.page.drawText(
      sanitizePdfText(`${this.school.name}  |  ${this.documentTitle}`).slice(0, 72),
      {
        x: this.marginX + 8,
        y: barY + 6.5,
        size: 8,
        font: this.bold,
        color: PDF_COLORS.primary,
      },
    );
    if (rightMeta) {
      const clean = sanitizePdfText(rightMeta).slice(0, 42);
      const rw = this.bold.widthOfTextAtSize(clean, 7.5);
      this.page.drawText(clean, {
        x: this.marginX + this.contentWidth - 8 - rw,
        y: barY + 6.5,
        size: 7.5,
        font: this.bold,
        color: PDF_COLORS.muted,
      });
    }
    this.y = barY - 12;
  }

  public ensureSpace(neededHeight: number, rightMeta?: string): void {
    if (this.y - neededHeight >= this.bottomSafeY) return;
    this.addContinuationPage(rightMeta);
  }

  public drawSectionTitle(title: string, rightNote?: string): void {
    this.ensureSpace(34);
    this.page.drawRectangle({
      x: this.marginX,
      y: this.y - 20,
      width: this.contentWidth,
      height: 20,
      color: PDF_COLORS.soft,
      borderColor: PDF_COLORS.border,
      borderWidth: 0.6,
    });
    this.page.drawRectangle({
      x: this.marginX,
      y: this.y - 20,
      width: 3.5,
      height: 20,
      color: PDF_COLORS.primary,
    });
    this.page.drawText(sanitizePdfText(title), {
      x: this.marginX + 10,
      y: this.y - 13.5,
      size: 9.5,
      font: this.bold,
      color: PDF_COLORS.ink,
    });
    if (rightNote) {
      const clean = sanitizePdfText(rightNote);
      const rw = this.regular.widthOfTextAtSize(clean, 8);
      this.page.drawText(clean, {
        x: this.marginX + this.contentWidth - 10 - rw,
        y: this.y - 13.5,
        size: 8,
        font: this.regular,
        color: PDF_COLORS.muted,
      });
    }
    this.y -= 26;
  }

  public drawKpiStrip(
    items: Array<{ label: string; value: string; tone?: "default" | "emerald" | "amber" | "rose" }>,
  ): void {
    if (items.length === 0) return;
    const height = 38;
    this.ensureSpace(height + 8);
    const gap = 8;
    const cardWidth = (this.contentWidth - gap * (items.length - 1)) / items.length;

    items.forEach((item, idx) => {
      const x = this.marginX + idx * (cardWidth + gap);
      const fill =
        item.tone === "emerald"
          ? PDF_COLORS.emeraldBg
          : item.tone === "amber"
            ? PDF_COLORS.amberBg
            : item.tone === "rose"
              ? PDF_COLORS.roseBg
              : PDF_COLORS.softAlt;
      const valColor =
        item.tone === "emerald"
          ? PDF_COLORS.emeraldInk
          : item.tone === "amber"
            ? PDF_COLORS.amberInk
            : item.tone === "rose"
              ? PDF_COLORS.roseInk
              : PDF_COLORS.ink;

      this.page.drawRectangle({
        x,
        y: this.y - height,
        width: cardWidth,
        height,
        color: fill,
        borderColor: PDF_COLORS.border,
        borderWidth: 0.6,
      });
      this.page.drawText(sanitizePdfText(item.label).slice(0, 32), {
        x: x + 8,
        y: this.y - 13,
        size: 7.5,
        font: this.bold,
        color: PDF_COLORS.muted,
      });
      this.page.drawText(sanitizePdfText(item.value).slice(0, 30), {
        x: x + 8,
        y: this.y - 29,
        size: 10.5,
        font: this.bold,
        color: valColor,
      });
    });

    this.y -= height + 10;
  }

  public drawKeyValueGrid(
    pairs: Array<{ label: string; value: string }>,
    columns: 1 | 2 | 3 = 2,
  ): void {
    const colGap = 10;
    const colWidth = (this.contentWidth - colGap * (columns - 1)) / columns;
    const labelWidth = columns === 3 ? 72 : 98;
    const valueMaxWidth = Math.max(40, colWidth - labelWidth - 14);

    for (let i = 0; i < pairs.length; i += columns) {
      const slice = pairs.slice(i, i + columns);
      const wrapped = slice.map((p) => wrapTextToLines(p.value, this.regular, 8.5, valueMaxWidth));
      const maxLines = Math.max(1, ...wrapped.map((w) => w.length));
      const rowHeight = maxLines * 11 + 8;

      this.ensureSpace(rowHeight + 4);

      slice.forEach((pair, colIdx) => {
        const x = this.marginX + colIdx * (colWidth + colGap);
        const lines = wrapped[colIdx]!;
        this.page.drawRectangle({
          x,
          y: this.y - rowHeight,
          width: colWidth,
          height: rowHeight,
          color: PDF_COLORS.softAlt,
          borderColor: PDF_COLORS.border,
          borderWidth: 0.5,
        });
        this.page.drawText(sanitizePdfText(pair.label).slice(0, 20), {
          x: x + 7,
          y: this.y - 12.5,
          size: 7.8,
          font: this.bold,
          color: PDF_COLORS.muted,
        });
        lines.forEach((line, lIdx) => {
          this.page.drawText(line, {
            x: x + labelWidth + 6,
            y: this.y - 12.5 - lIdx * 11,
            size: 8.3,
            font: this.regular,
            color: PDF_COLORS.ink,
          });
        });
      });

      this.y -= rowHeight + 4;
    }
    this.y -= 4;
  }

  public drawDataTable(params: {
    headers: string[];
    colWidths: number[];
    rows: string[][];
    fontSize?: number;
    emptyText?: string;
  }): void {
    const { headers, colWidths, rows, fontSize = 8, emptyText = "No records found." } = params;
    const drawHeaderRow = () => {
      this.ensureSpace(22);
      this.page.drawRectangle({
        x: this.marginX,
        y: this.y - 20,
        width: this.contentWidth,
        height: 20,
        color: PDF_COLORS.primary,
      });
      let cx = this.marginX;
      headers.forEach((h, idx) => {
        this.page.drawText(sanitizePdfText(h), {
          x: cx + 6,
          y: this.y - 13,
          size: fontSize,
          font: this.bold,
          color: PDF_COLORS.white,
        });
        cx += colWidths[idx] ?? 60;
      });
      this.y -= 20;
    };

    drawHeaderRow();

    if (rows.length === 0) {
      this.ensureSpace(24);
      this.page.drawRectangle({
        x: this.marginX,
        y: this.y - 22,
        width: this.contentWidth,
        height: 22,
        color: PDF_COLORS.softAlt,
        borderColor: PDF_COLORS.border,
        borderWidth: 0.5,
      });
      this.page.drawText(sanitizePdfText(emptyText), {
        x: this.marginX + 10,
        y: this.y - 14,
        size: fontSize,
        font: this.regular,
        color: PDF_COLORS.muted,
      });
      this.y -= 28;
      return;
    }

    rows.forEach((row, rIdx) => {
      const cellLines = row.map((cell, cIdx) =>
        wrapTextToLines(cell, this.regular, fontSize, Math.max(24, (colWidths[cIdx] ?? 60) - 10)),
      );
      const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
      const rowHeight = maxLines * (fontSize + 2.5) + 7;

      if (this.y - rowHeight < this.bottomSafeY) {
        this.addContinuationPage();
        drawHeaderRow();
      }

      this.page.drawRectangle({
        x: this.marginX,
        y: this.y - rowHeight,
        width: this.contentWidth,
        height: rowHeight,
        color: rIdx % 2 === 0 ? PDF_COLORS.white : PDF_COLORS.softAlt,
        borderColor: PDF_COLORS.border,
        borderWidth: 0.5,
      });

      let cx = this.marginX;
      cellLines.forEach((lines, cIdx) => {
        if (cIdx > 0) {
          this.page.drawLine({
            start: { x: cx, y: this.y },
            end: { x: cx, y: this.y - rowHeight },
            thickness: 0.4,
            color: PDF_COLORS.border,
          });
        }
        lines.forEach((line, lIdx) => {
          this.page.drawText(line, {
            x: cx + 6,
            y: this.y - 11.5 - lIdx * (fontSize + 2.5),
            size: fontSize,
            font: this.regular,
            color: PDF_COLORS.ink,
          });
        });
        cx += colWidths[cIdx] ?? 60;
      });

      this.y -= rowHeight;
    });

    this.y -= 10;
  }

  public drawSignatureBlocks(
    signatories: Array<{ title: string; subtitle?: string }>,
  ): void {
    if (signatories.length === 0) return;
    const height = 56;
    this.ensureSpace(height + 10);
    const gap = 14;
    const boxW = (this.contentWidth - gap * (signatories.length - 1)) / signatories.length;

    signatories.forEach((sig, idx) => {
      const x = this.marginX + idx * (boxW + gap);
      this.page.drawRectangle({
        x,
        y: this.y - height,
        width: boxW,
        height,
        color: PDF_COLORS.softAlt,
        borderColor: PDF_COLORS.border,
        borderWidth: 0.6,
      });
      this.page.drawLine({
        start: { x: x + 12, y: this.y - 31 },
        end: { x: x + boxW - 12, y: this.y - 31 },
        thickness: 0.6,
        color: PDF_COLORS.muted,
      });
      this.page.drawText(sanitizePdfText(sig.title).slice(0, 38), {
        x: x + 12,
        y: this.y - 43,
        size: 8,
        font: this.bold,
        color: PDF_COLORS.ink,
      });
      if (sig.subtitle) {
        this.page.drawText(sanitizePdfText(sig.subtitle).slice(0, 42), {
          x: x + 12,
          y: this.y - 52.5,
          size: 7,
          font: this.regular,
          color: PDF_COLORS.light,
        });
      }
    });

    this.y -= height + 8;
  }

  public stampAllFooters(leftText?: string, rightPrefix?: string): void {
    const pages = this.pdfDoc.getPages();
    const total = pages.length;
    const generatedAt = formatDateIst(new Date().toISOString(), true);

    pages.forEach((p, idx) => {
      const w = p.getWidth();
      p.drawLine({
        start: { x: this.marginX, y: 34 },
        end: { x: w - this.marginX, y: 34 },
        thickness: 0.6,
        color: PDF_COLORS.border,
      });
      const left = sanitizePdfText(
        leftText || `${this.school.name}  |  Official Computer Generated Document`,
      ).slice(0, 74);
      p.drawText(left, {
        x: this.marginX,
        y: 21,
        size: 7.5,
        font: this.regular,
        color: PDF_COLORS.light,
      });
      const right = sanitizePdfText(
        `${rightPrefix ? `${rightPrefix}  |  ` : ""}Page ${idx + 1} of ${total}  |  Generated ${generatedAt}`,
      );
      const rw = this.bold.widthOfTextAtSize(right, 7.5);
      p.drawText(right, {
        x: w - this.marginX - rw,
        y: 21,
        size: 7.5,
        font: this.bold,
        color: PDF_COLORS.muted,
      });
    });
  }

  public async finalize(leftFooter?: string, rightFooterPrefix?: string): Promise<{
    buffer: Buffer;
    pageCount: number;
  }> {
    this.stampAllFooters(leftFooter, rightFooterPrefix);
    const bytes = await this.pdfDoc.save();
    return {
      buffer: Buffer.from(bytes),
      pageCount: this.pdfDoc.getPageCount(),
    };
  }
}

export function buildPdfHttpResponse(params: {
  buffer: Buffer;
  filename: string;
  pageCount: number;
  documentType: PdfDocumentType;
  disposition?: PdfDisposition;
}): NextResponse {
  const safeName = safePdfFilename(params.filename).replace(/["\r\n]/g, "_");
  const mode = params.disposition === "inline" ? "inline" : "attachment";
  return new NextResponse(new Uint8Array(params.buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${mode}; filename="${safeName}"`,
      "Content-Length": String(params.buffer.length),
      "X-Content-Type-Options": "nosniff",
      "X-PDF-Pages": String(params.pageCount),
      "X-PDF-Document-Type": params.documentType,
      "Cache-Control": "private, no-store",
    },
  });
}
